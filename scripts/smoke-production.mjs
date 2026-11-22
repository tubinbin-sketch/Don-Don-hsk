#!/usr/bin/env node
/**
 * Production smoke test for Don Don HSK on Vercel.
 *
 * Probes:
 *   1. GET /healthz                -> HTTP 200 & JSON { ok: true }
 *   2. GET /api/public-config      -> HTTP 200 & appCheckEnforced === true & valid site key
 *   3. GET /api/ai/capabilities    -> HTTP 200 & JSON { ok: true }
 *   4. GET /api/healthz?deep=1     -> HTTP 200 & JSON { ok: true }
 *
 * Override base URL via SMOKE_BASE_URL env var (defaults to https://don-don-hsk.vercel.app).
 */

const baseUrl = String(process.env.SMOKE_BASE_URL || 'https://don-don-hsk.vercel.app')
  .trim()
  .replace(/\/+$/, '');

const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS || 15_000);

async function fetchJson(pathname) {
  const url = `${baseUrl}${pathname}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: response.ok, status: response.status, json, rawSnippet: text.slice(0, 140) };
  } finally {
    clearTimeout(timer);
  }
}

const checks = [
  {
    name: 'GET /healthz',
    path: '/healthz',
    validate(res) {
      if (res.status !== 200) return `HTTP ${res.status}`;
      if (!res.json || res.json.ok !== true) return 'Expected JSON { ok: true }';
      return null;
    },
  },
  {
    name: 'GET /api/public-config (App Check enforced + site key)',
    path: '/api/public-config',
    validate(res) {
      if (res.status !== 200) return `HTTP ${res.status}`;
      if (!res.json) return 'Response is not valid JSON';
      if (res.json.appCheckEnforced !== true) {
        return `Expected appCheckEnforced=true, got ${String(res.json.appCheckEnforced)}`;
      }
      const key = String(res.json.recaptchaEnterpriseSiteKey || '').trim();
      if (key.length < 20) {
        return 'Missing or invalid recaptchaEnterpriseSiteKey';
      }
      return null;
    },
  },
  {
    name: 'GET /api/ai/capabilities',
    path: '/api/ai/capabilities',
    validate(res) {
      if (res.status !== 200) return `HTTP ${res.status}`;
      if (!res.json || res.json.ok !== true) return 'Expected 200 JSON with ok: true';
      return null;
    },
  },
  {
    name: 'GET /api/healthz?deep=1',
    path: '/api/healthz?deep=1',
    validate(res) {
      if (res.status !== 200) return `HTTP ${res.status}`;
      if (!res.json || res.json.ok !== true) return 'Expected JSON { ok: true }';
      return null;
    },
  },
];

let failedCount = 0;

console.log(`[smoke-production] Target: ${baseUrl}`);
for (const check of checks) {
  try {
    const result = await fetchJson(check.path);
    const errorReason = check.validate(result);
    if (errorReason) {
      failedCount += 1;
      console.error(`FAIL  ${check.name} — ${errorReason}`);
    } else {
      console.log(`PASS  ${check.name} (HTTP ${result.status})`);
    }
  } catch (err) {
    failedCount += 1;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`FAIL  ${check.name} — ${message}`);
  }
}

if (failedCount > 0) {
  console.error(`[smoke-production] ${failedCount}/${checks.length} checks FAILED.`);
  process.exit(1);
}

console.log(`[smoke-production] All ${checks.length}/${checks.length} checks PASSED.`);
process.exit(0);
