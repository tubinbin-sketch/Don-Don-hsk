import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import express from 'express';
import {
  app,
  resolveVercelRequestPath,
  setDeepHealthOverridesForTest,
  setServerStoreAdapterForTest,
  createInMemoryServerStoreAdapter,
} from '../../server';

interface ExtractedExpressRoute {
  method: string;
  path: string;
  layer: { match: (pathname: string) => boolean; route?: { methods?: Record<string, boolean> } };
}

function extractExpressRoutes(expressApp: express.Express): ExtractedExpressRoute[] {
  const stack = ((expressApp as unknown as { _router?: { stack?: any[] } })._router?.stack ||
    []) as any[];
  const routes: ExtractedExpressRoute[] = [];

  for (const layer of stack) {
    if (layer?.route?.path) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const methods = Object.keys(layer.route.methods || {}).filter(
        (m) => layer.route.methods[m]
      );
      for (const routePath of paths) {
        if (typeof routePath !== 'string') continue;
        for (const method of methods) {
          routes.push({
            method: method.toUpperCase(),
            path: routePath,
            layer,
          });
        }
      }
    }
  }
  return routes;
}

function materializeRoutePath(pattern: string): string {
  return pattern.replace(/:([A-Za-z0-9_]+)/g, (_full, paramName: string) => {
    if (paramName === 'char') return encodeURIComponent('暖');
    if (paramName === 'provider') return 'gemini';
    return `sample-${paramName}`;
  });
}

function createVercelSimulatedServer(baseApp: express.Express): {
  server: http.Server;
  start: () => Promise<string>;
  stop: () => Promise<void>;
} {
  // Mirror api/[...path].js (which also serves the /healthz rewrite) + 404 fallback without mutating the exported app stack.
  const wrapper = express();
  wrapper.use((req, res, next) => {
    const rawUrl = req.url || '/';
    if (rawUrl === '/healthz' || rawUrl.startsWith('/healthz?')) {
      const qIdx = rawUrl.indexOf('?');
      req.url = `/api/healthz${qIdx >= 0 ? rawUrl.slice(qIdx) : ''}`;
    } else {
      req.url = resolveVercelRequestPath(rawUrl);
    }
    baseApp(req, res, next);
  });
  wrapper.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  const server = http.createServer(wrapper);
  return {
    server,
    start: () =>
      new Promise<string>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          if (!addr || typeof addr === 'string') {
            reject(new Error('Unable to resolve ephemeral port'));
            return;
          }
          resolve(`http://127.0.0.1:${addr.port}`);
        });
      }),
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

test('vercel.json keeps the required /api/:path* -> /api/[...path]?path=:path* rewrite', () => {
  const vercelJsonPath = path.resolve(process.cwd(), 'vercel.json');
  const parsed = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf-8')) as {
    rewrites?: Array<{ source?: string; destination?: string }>;
  };

  assert.ok(Array.isArray(parsed.rewrites), 'vercel.json must define a rewrites array');

  const apiRewriteIndex = parsed.rewrites.findIndex(
    (r) => r.source === '/api/:path*' && r.destination === '/api/[...path]?path=:path*'
  );
  assert.ok(
    apiRewriteIndex >= 0,
    'Missing required Vercel rewrite "/api/:path*" -> "/api/[...path]?path=:path*" (2-level API routes would 404 on Vercel)'
  );

  const spaFallbackIndex = parsed.rewrites.findIndex((r) => r.destination === '/index.html');
  if (spaFallbackIndex >= 0) {
    assert.ok(
      apiRewriteIndex < spaFallbackIndex,
      'API rewrite must be listed before the SPA /index.html fallback'
    );
  }
});

test('every Express /api/* route resolves accurately through Vercel rewrite + resolveVercelRequestPath', () => {
  const vercelJsonPath = path.resolve(process.cwd(), 'vercel.json');
  const parsed = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf-8')) as {
    rewrites?: Array<{ source?: string; destination?: string }>;
  };
  const apiRewrite = (parsed.rewrites || []).find((r) => r.source === '/api/:path*');
  assert.ok(
    apiRewrite && apiRewrite.destination === '/api/[...path]?path=:path*',
    'Cannot simulate Vercel routing without the /api/:path* rewrite in vercel.json'
  );

  const allRoutes = extractExpressRoutes(app);
  const apiRoutes = allRoutes.filter((r) => r.path.startsWith('/api/'));

  assert.ok(
    apiRoutes.length >= 25,
    `Expected at least 25 registered Express /api/* routes, found ${apiRoutes.length}`
  );

  for (const route of apiRoutes) {
    const materialized = materializeRoutePath(route.path);
    const decodedMaterialized = decodeURIComponent(materialized);
    const tail = materialized.replace(/^\/api\//, '');

    // Form A: Vercel rewrite destination `/api/[...path]?path=:path*` (single slash-joined path param)
    const rewrittenSingleParam = apiRewrite.destination.replace(':path*', tail);
    const resolvedSingle = resolveVercelRequestPath(`${rewrittenSingleParam}&probe=1`);
    assert.equal(
      resolvedSingle,
      `${decodedMaterialized}?probe=1`,
      `Route ${route.method} ${route.path} failed single-param Vercel rewrite resolution`
    );

    // Form B: Vercel filesystem catch-all passing repeated `path=` segments
    const repeatedSegments = tail
      .split('/')
      .map((seg) => `path=${seg}`)
      .join('&');
    const resolvedMulti = resolveVercelRequestPath(`/api/[...path]?${repeatedSegments}&probe=1`);
    assert.equal(
      resolvedMulti,
      `${decodedMaterialized}?probe=1`,
      `Route ${route.method} ${route.path} failed multi-segment Vercel rewrite resolution`
    );

    // Confirm Express's own route layer matches the resolved pathname (would fail if mismatch -> 404)
    const pathnameOnly = resolvedSingle.split('?')[0];
    assert.equal(
      route.layer.match(pathnameOnly),
      true,
      `Express layer for ${route.method} ${route.path} did not match resolved Vercel path ${pathnameOnly}`
    );
  }
});

test('simulated Vercel serverless requests reach real Express handlers instead of 404', async () => {
  const memStore = createInMemoryServerStoreAdapter();
  setServerStoreAdapterForTest(memStore);
  const sim = createVercelSimulatedServer(app);
  const baseUrl = await sim.start();

  try {
    // Multi-segment GET & POST routes sent strictly in Vercel rewritten form `/api/[...path]?path=...`
    const samples: Array<{ method: string; vercelUrl: string; allowedStatuses: number[] }> = [
      { method: 'GET', vercelUrl: '/api/[...path]?path=public-config', allowedStatuses: [200] },
      { method: 'GET', vercelUrl: '/api/[...path]?path=ai/capabilities', allowedStatuses: [200] },
      { method: 'GET', vercelUrl: '/api/[...path]?path=healthz', allowedStatuses: [200] },
      { method: 'GET', vercelUrl: '/api/[...path]?path=plans', allowedStatuses: [200] },
      {
        method: 'GET',
        vercelUrl: '/api/[...path]?path=hanzi/char/%E6%9A%96',
        allowedStatuses: [200],
      },
      // Auth-protected multi-level routes must reach auth middleware (401/403), NEVER 404
      {
        method: 'POST',
        vercelUrl: '/api/[...path]?path=hanzi/enrich',
        allowedStatuses: [400, 401, 403],
      },
      {
        method: 'POST',
        vercelUrl: '/api/[...path]?path=classes/class-1/submissions/sub-1/review',
        allowedStatuses: [401, 403],
      },
      {
        method: 'POST',
        vercelUrl: '/api/[...path]?path=admin/ai-providers/gemini/toggle',
        allowedStatuses: [401, 403],
      },
      {
        method: 'POST',
        vercelUrl: '/api/[...path]?path=youtube/ai-speaking-eval',
        allowedStatuses: [401, 403],
      },
      // Unknown route must still return JSON 404
      {
        method: 'GET',
        vercelUrl: '/api/[...path]?path=nonexistent/deep/route',
        allowedStatuses: [404],
      },
    ];

    for (const sample of samples) {
      const res = await fetch(`${baseUrl}${sample.vercelUrl}`, {
        method: sample.method,
        headers: { 'Content-Type': 'application/json' },
        body: sample.method === 'POST' ? '{}' : undefined,
      });
      assert.ok(
        sample.allowedStatuses.includes(res.status),
        `Expected ${sample.method} ${sample.vercelUrl} to return one of [${sample.allowedStatuses.join(', ')}], got ${res.status}`
      );
    }
  } finally {
    await sim.stop();
    setServerStoreAdapterForTest(null);
  }
});

test('/api/healthz?deep=1 returns 200 ok only when all 4 checks pass, and 503 fail without leaking details otherwise', async () => {
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevRecaptchaKey = process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  const prevServerRecaptchaKey = process.env.RECAPTCHA_ENTERPRISE_SITE_KEY;

  const sim = createVercelSimulatedServer(app);
  const baseUrl = await sim.start();

  try {
    // 1. Shallow liveness on both /healthz and /api/healthz
    for (const p of ['/healthz', '/api/healthz']) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.ok, true);
    }

    // 2. Deep health passes when service account + Firestore read + GEMINI_API_KEY + reCAPTCHA key are all healthy
    process.env.GEMINI_API_KEY = 'AIzaSyTestValidDeepHealthKey1234567890';
    process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY = '6LeTestValidRecaptchaEnterpriseKey123456';
    setDeepHealthOverridesForTest({
      serviceAccount: true,
      firestoreProbe: async () => true,
    });

    const okDeepRes = await fetch(`${baseUrl}/api/healthz?deep=1`);
    assert.equal(okDeepRes.status, 200);
    const okDeepBody = (await okDeepRes.json()) as Record<string, unknown>;
    assert.deepEqual(okDeepBody, { ok: true, status: 'ok' });

    // Also works via /healthz?deep=1 (Vercel rewrite path)
    const okRewriteRes = await fetch(`${baseUrl}/healthz?deep=1`);
    assert.equal(okRewriteRes.status, 200);
    assert.deepEqual(await okRewriteRes.json(), { ok: true, status: 'ok' });

    // 3. Fail case A: Firebase Admin NOT initialized via service account (ADC fallback)
    setDeepHealthOverridesForTest({
      serviceAccount: false,
      firestoreProbe: async () => true,
    });
    const noSaRes = await fetch(`${baseUrl}/api/healthz?deep=1`);
    assert.equal(noSaRes.status, 503);
    assert.deepEqual(await noSaRes.json(), { ok: false, status: 'fail' });

    // 4. Fail case B: Firestore read fails/throws
    setDeepHealthOverridesForTest({
      serviceAccount: true,
      firestoreProbe: async () => {
        throw new Error('SECRET_INTERNAL_STACK_SHOULD_NOT_LEAK');
      },
    });
    const dbFailRes = await fetch(`${baseUrl}/api/healthz?deep=1`);
    assert.equal(dbFailRes.status, 503);
    const dbFailText = await dbFailRes.text();
    assert.equal(dbFailText.includes('SECRET_INTERNAL_STACK'), false);
    assert.deepEqual(JSON.parse(dbFailText), { ok: false, status: 'fail' });

    // 5. Fail case C: Missing GEMINI_API_KEY
    setDeepHealthOverridesForTest({
      serviceAccount: true,
      firestoreProbe: async () => true,
    });
    delete process.env.GEMINI_API_KEY;
    const noGeminiRes = await fetch(`${baseUrl}/api/healthz?deep=1`);
    assert.equal(noGeminiRes.status, 503);
    assert.deepEqual(await noGeminiRes.json(), { ok: false, status: 'fail' });

    // 6. Fail case D: Missing reCAPTCHA site key
    process.env.GEMINI_API_KEY = 'AIzaSyTestValidDeepHealthKey1234567890';
    delete process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
    delete process.env.RECAPTCHA_ENTERPRISE_SITE_KEY;
    const noRecaptchaRes = await fetch(`${baseUrl}/api/healthz?deep=1`);
    assert.equal(noRecaptchaRes.status, 503);
    assert.deepEqual(await noRecaptchaRes.json(), { ok: false, status: 'fail' });
  } finally {
    await sim.stop();
    setDeepHealthOverridesForTest(null);
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
    if (prevRecaptchaKey === undefined) delete process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
    else process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY = prevRecaptchaKey;
    if (prevServerRecaptchaKey === undefined) delete process.env.RECAPTCHA_ENTERPRISE_SITE_KEY;
    else process.env.RECAPTCHA_ENTERPRISE_SITE_KEY = prevServerRecaptchaKey;
  }
});

test('prebuild scripts/check-vercel-app-check.mjs enforces fail-closed App Check on Vercel production only', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts', 'check-vercel-app-check.mjs');
  assert.ok(fs.existsSync(scriptPath), 'scripts/check-vercel-app-check.mjs must exist');

  // Local/preview passes even without site key
  execFileSync(process.execPath, [scriptPath], {
    env: { PATH: process.env.PATH || '', VERCEL_ENV: 'preview' },
    stdio: 'pipe',
  });

  // Vercel production fails without site key
  assert.throws(() => {
    execFileSync(process.execPath, [scriptPath], {
      env: { PATH: process.env.PATH || '', VERCEL_ENV: 'production' },
      stdio: 'pipe',
    });
  });

  // Vercel production fails when ENFORCE_APP_CHECK=false even with site key
  assert.throws(() => {
    execFileSync(process.execPath, [scriptPath], {
      env: {
        PATH: process.env.PATH || '',
        VERCEL_ENV: 'production',
        ENFORCE_APP_CHECK: 'false',
        VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: '6LeTestValidRecaptchaEnterpriseKey123456',
      },
      stdio: 'pipe',
    });
  });

  // Vercel production passes with valid site key
  execFileSync(process.execPath, [scriptPath], {
    env: {
      PATH: process.env.PATH || '',
      VERCEL_ENV: 'production',
      VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: '6LeTestValidRecaptchaEnterpriseKey123456',
    },
    stdio: 'pipe',
  });
});
