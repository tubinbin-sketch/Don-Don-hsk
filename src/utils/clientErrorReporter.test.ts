import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientErrorReport,
  reportClientError,
  resetClientErrorReporterStateForTest,
  scrubClientErrorText,
  shouldSendClientErrorReport,
} from './clientErrorReporter';
import { validateAndSanitizeClientErrorReport } from '../../server';

describe('Client Browser Error Reporting & Cloud Logging Sanitization', () => {
  beforeEach(() => {
    resetClientErrorReporterStateForTest();
  });

  it('scrubs Bearer tokens, API keys, emails, and Vietnamese phone numbers from error text', () => {
    const raw =
      'Request failed for teacher@hanu.edu.vn (0987654321) with header Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.abc.def and key AIzaSyB0oRwKZjC0oeIp0aB3uupj7Hu6h3-7VvM';
    const cleaned = scrubClientErrorText(raw);
    assert.equal(cleaned.includes('teacher@hanu.edu.vn'), false);
    assert.equal(cleaned.includes('0987654321'), false);
    assert.equal(cleaned.includes('AIzaSyB0oRwKZjC0oeIp0aB3uupj7Hu6h3-7VvM'), false);
    assert.equal(cleaned.includes('[REDACTED_EMAIL]'), true);
    assert.equal(cleaned.includes('[REDACTED_PHONE]'), true);
    assert.equal(cleaned.includes('Bearer [REDACTED]'), true);
  });

  it('deduplicates identical browser errors within a 60-second window', () => {
    const report = buildClientErrorReport(new TypeError('Cannot read properties of undefined'), {
      source: 'react-error-boundary',
      route: '/flashcard',
    });

    const first = shouldSendClientErrorReport(report, 1_000_000);
    const duplicate = shouldSendClientErrorReport(report, 1_015_000);
    const afterWindow = shouldSendClientErrorReport(report, 1_065_000);

    assert.equal(first, true);
    assert.equal(duplicate, false);
    assert.equal(afterWindow, true);
  });

  it('validates and sanitizes server-side POST /api/client-errors payloads', () => {
    const invalid = validateAndSanitizeClientErrorReport({ message: '   ' });
    assert.equal(invalid.ok, false);

    const valid = validateAndSanitizeClientErrorReport({
      name: 'ReferenceError',
      message: 'Failed for student@example.com on /bai-tap',
      stack: 'ReferenceError: x is not defined\n    at Arena (/src/Arena.tsx:42:5)',
      route: '/bai-tap',
      source: 'window.onerror',
    });

    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.data.name, 'ReferenceError');
      assert.equal(valid.data.source, 'window.onerror');
      assert.equal(valid.data.message.includes('student@example.com'), false);
      assert.equal(valid.data.route, '/bai-tap');
    }
  });

  it('stops posting after the host answers 404 (static deploy) and never needs a Sentry DSN', async () => {
    const calls: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      calls.push(String(url));
      return { status: 404 } as Response;
    }) as typeof fetch;
    try {
      assert.equal(reportClientError(new Error('first failure A')), true);
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(reportClientError(new Error('second failure B')), true);
      await new Promise((r) => setTimeout(r, 0));
      // Only the first report reached the network; no Sentry request without a DSN.
      assert.deepEqual(calls, ['/api/client-errors']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
