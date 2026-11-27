import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');

test('VITE_SITE_URL and VITE_SENTRY_DSN reach the frontend build (not only Cloud Run runtime env)', () => {
  const docker = read('Dockerfile');
  const cb = read('cloudbuild.yaml');
  const wf = read('.github/workflows/deploy-cloud-run.yml');
  for (const v of ['VITE_SITE_URL', 'VITE_SENTRY_DSN']) {
    assert.match(docker, new RegExp(`ARG ${v}`));
    const buildIdx = docker.indexOf('bun run build');
    assert.ok(docker.indexOf(`ARG ${v}`) < buildIdx, `${v} must be declared before the build step`);
  }
  assert.match(cb, /VITE_SITE_URL=\$\{_SITE_URL\}/);
  assert.match(cb, /VITE_SENTRY_DSN=\$\{_SENTRY_DSN\}/);
  assert.match(wf, /_SITE_URL=\$\{VITE_SITE_URL\}/);
  assert.match(wf, /_SENTRY_DSN=\$\{VITE_SENTRY_DSN\}/);
});

test('server secrets are never passed as Docker build args', () => {
  const cb = read('cloudbuild.yaml');
  for (const s of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'GROQ_API_KEY', 'RATE_LIMIT_HMAC_SECRET', 'PAYMENT_WEBHOOK_SECRET']) {
    assert.ok(!cb.includes(s), `${s} must not appear in cloudbuild build args`);
  }
});

test('npm test also runs component tests', () => {
  assert.match(read('package.json'), /src\/components\/\*\*\/\*\.test\.ts/);
});
