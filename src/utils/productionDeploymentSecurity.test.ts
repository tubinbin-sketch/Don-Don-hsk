import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import {
  AI_RATE_LIMIT_MAX_REQUESTS,
  app,
  buildPrivacySafeRateLimitBucketId,
  createInMemoryServerStoreAdapter,
  getPlanDefinition,
  RATE_LIMIT_MAX_REQUESTS,
  resetAllRateLimitersForTest,
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
  setGeminiCallOverrideForTesting,
  setServerStoreAdapterForTest,
  shouldEnforceAppCheck,
  validateProductionAppCheckBuildConfig,
} from '../../server';

const REPO_ROOT = path.resolve(process.cwd());

async function startEphemeralServer(): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  return await new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((res, rej) => {
            server.close((err) => (err ? rej(err) : res()));
          }),
      });
    });
  });
}

test('Production Deployment & App Check Fail-Closed Regression Suite', async (t) => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevEnforceAppCheck = process.env.ENFORCE_APP_CHECK;
  const prevSiteKey = process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  const prevStrictQuota = process.env.STRICT_FIRESTORE_AI_QUOTA;
  const prevStrictRate = process.env.STRICT_SHARED_RATE_LIMIT;
  const prevAllowedOrigins = process.env.ALLOWED_ORIGINS;
  const prevTeacherAllowlist = process.env.TEACHER_EMAIL_ALLOWLIST;
  const prevAiDailyLimit = process.env.AI_DAILY_LIMIT;

  const store = createInMemoryServerStoreAdapter();
  const { baseUrl, close } = await startEphemeralServer();

  const VALID_SITE_KEY = '6LcProductionValidRecaptchaSiteKey1234567890';
  const VALID_APPCHECK_TOKEN = 'valid-prod-appcheck-token-abc123';
  const TRUSTED_ORIGIN = 'https://don-don-hsk.asia-southeast1.run.app';

  const restoreEnv = () => {
    const restore = (key: string, val: string | undefined) => {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    };
    restore('NODE_ENV', prevNodeEnv);
    restore('ENFORCE_APP_CHECK', prevEnforceAppCheck);
    restore('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY', prevSiteKey);
    restore('STRICT_FIRESTORE_AI_QUOTA', prevStrictQuota);
    restore('STRICT_SHARED_RATE_LIMIT', prevStrictRate);
    restore('ALLOWED_ORIGINS', prevAllowedOrigins);
    restore('TEACHER_EMAIL_ALLOWLIST', prevTeacherAllowlist);
    restore('AI_DAILY_LIMIT', prevAiDailyLimit);
  };

  t.after(async () => {
    restoreEnv();
    setAppCheckVerifierForTest(null);
    setFirebaseTokenVerifierForTest(null);
    setGeminiCallOverrideForTesting(null);
    setServerStoreAdapterForTest(null);
    resetAllRateLimitersForTest();
    await close();
  });

  // Seed store users: authorized enrolled student & unauthorized stranger
  await store.setDoc('users/student-enrolled-prod', {
    uid: 'student-enrolled-prod',
    displayName: 'Nguyễn Minh',
    enrolledClassIds: ['class-hsk3-prod'],
  });
  await store.setDoc('users/stranger-no-class', {
    uid: 'stranger-no-class',
    displayName: 'Người ngoài lớp',
    enrolledClassIds: [],
  });

  setServerStoreAdapterForTest(store);
  setAppCheckVerifierForTest(async (token) => {
    if (token === VALID_APPCHECK_TOKEN) {
      return { appId: '1:588996228545:web:prod' };
    }
    throw new Error('app-check/invalid-token');
  });
  setFirebaseTokenVerifierForTest(async (idToken) => {
    if (idToken === 'token-enrolled-student') {
      return {
        uid: 'student-enrolled-prod',
        email: 'student@example.edu.vn',
        emailVerified: true,
        signInProvider: 'google.com',
      };
    }
    if (idToken === 'token-stranger') {
      return {
        uid: 'stranger-no-class',
        email: 'stranger@example.com',
        emailVerified: true,
        signInProvider: 'google.com',
      };
    }
    throw new Error('auth/argument-error');
  });

  await t.test('1. Missing/invalid reCAPTCHA site key halts production deployment before build & secrets stay in Secret Manager', () => {
    // 1a. Pure validator rejects missing/short/disabled site key and ENFORCE_APP_CHECK=false in production
    assert.equal(
      validateProductionAppCheckBuildConfig({ nodeEnv: 'production', siteKey: '' }).ok,
      false
    );
    assert.equal(
      validateProductionAppCheckBuildConfig({ nodeEnv: 'production', siteKey: 'short-key' }).ok,
      false
    );
    assert.equal(
      validateProductionAppCheckBuildConfig({ nodeEnv: 'production', siteKey: 'disabled' }).ok,
      false
    );
    assert.equal(
      validateProductionAppCheckBuildConfig({
        nodeEnv: 'production',
        siteKey: VALID_SITE_KEY,
        enforceAppCheck: 'false',
      }).ok,
      false
    );
    assert.equal(
      validateProductionAppCheckBuildConfig({
        nodeEnv: 'production',
        siteKey: VALID_SITE_KEY,
        enforceAppCheck: 'true',
      }).ok,
      true
    );
    // Local dev remains exempt from App Check requirement
    assert.equal(
      validateProductionAppCheckBuildConfig({ nodeEnv: 'development', siteKey: '' }).ok,
      true
    );

    // 1b. Static contract audit of CI/CD & Cloud Run files
    const workflow = fs.readFileSync(
      path.join(REPO_ROOT, '.github/workflows/deploy-cloud-run.yml'),
      'utf8'
    );
    const cloudbuild = fs.readFileSync(path.join(REPO_ROOT, 'cloudbuild.yaml'), 'utf8');
    const dockerfile = fs.readFileSync(path.join(REPO_ROOT, 'Dockerfile'), 'utf8');
    const deployScript1 = fs.readFileSync(
      path.join(REPO_ROOT, 'scripts/deploy-cloud-run.sh'),
      'utf8'
    );
    const deployScript2 = fs.readFileSync(
      path.join(REPO_ROOT, 'scripts/deploy-cloudrun.sh'),
      'utf8'
    );

    // Never auto-set ENFORCE_APP_CHECK=false when site key is missing
    for (const [name, content] of [
      ['deploy-cloud-run.yml', workflow],
      ['scripts/deploy-cloud-run.sh', deployScript1],
      ['scripts/deploy-cloudrun.sh', deployScript2],
    ]) {
      assert.ok(
        !content.includes('echo true || echo false'),
        `${name} must never auto-fallback ENFORCE_APP_CHECK to false`
      );
      assert.ok(
        content.includes('ENFORCE_APP_CHECK: "true"'),
        `${name} must explicitly set ENFORCE_APP_CHECK: "true" in Cloud Run env`
      );
      assert.ok(
        content.includes('FIRESTORE_DATABASE_ID:'),
        `${name} must pass named FIRESTORE_DATABASE_ID to Cloud Run`
      );
      assert.ok(
        content.includes('GEMINI_API_KEY=gemini-api-key:latest') &&
          content.includes('RATE_LIMIT_HMAC_SECRET=rate-limit-hmac-secret:latest'),
        `${name} must mount GEMINI_API_KEY and RATE_LIMIT_HMAC_SECRET only via Secret Manager`
      );
      assert.ok(
        !/RATE_LIMIT_HMAC_SECRET=\$\{RATE_LIMIT_HMAC_SECRET\}/.test(content),
        `${name} must never pass RATE_LIMIT_HMAC_SECRET in plain --set-env-vars`
      );
    }

    // Cloud Build & Dockerfile both enforce pre-build site key gate before running build
    assert.ok(
      cloudbuild.includes('validate-app-check-site-key') &&
        cloudbuild.indexOf('validate-app-check-site-key') <
          cloudbuild.indexOf('build-production-image'),
      'cloudbuild.yaml must validate _RECAPTCHA_SITE_KEY before docker build'
    );
    assert.ok(
      dockerfile.includes('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY') &&
        dockerfile.includes('exit 1') &&
        !dockerfile.includes('Leave empty if App Check'),
      'Dockerfile must reject empty/invalid VITE_RECAPTCHA_ENTERPRISE_SITE_KEY before bun run build'
    );
    assert.ok(
      !dockerfile.includes('GEMINI_API_KEY') ||
        dockerfile.includes('NEVER pass runtime secrets (GEMINI_API_KEY'),
      'Dockerfile must never bake GEMINI_API_KEY into the image'
    );

    // 1c. Live execution of scripts/deploy-cloud-run.sh fails fast BEFORE build when site key is missing or ENFORCE_APP_CHECK=false
    let missingKeyFailed = false;
    try {
      execFileSync('bash', [path.join(REPO_ROOT, 'scripts/deploy-cloud-run.sh')], {
        cwd: REPO_ROOT,
        env: {
          PATH: process.env.PATH,
          PROJECT_ID: 'gen-lang-client-0729047629',
          VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: '',
        },
        stdio: 'pipe',
      });
    } catch (err: any) {
      missingKeyFailed = err.status !== 0;
      const stderr = String(err.stderr || '');
      assert.ok(
        stderr.includes('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY'),
        'deploy-cloud-run.sh must report missing VITE_RECAPTCHA_ENTERPRISE_SITE_KEY'
      );
    }
    assert.equal(
      missingKeyFailed,
      true,
      'deploy-cloud-run.sh must exit non-zero before build when VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is missing'
    );

    let enforceFalseFailed = false;
    try {
      execFileSync('bash', [path.join(REPO_ROOT, 'scripts/deploy-cloud-run.sh')], {
        cwd: REPO_ROOT,
        env: {
          PATH: process.env.PATH,
          PROJECT_ID: 'gen-lang-client-0729047629',
          VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: VALID_SITE_KEY,
          ENFORCE_APP_CHECK: 'false',
        },
        stdio: 'pipe',
      });
    } catch (err: any) {
      enforceFalseFailed = err.status !== 0;
      const stderr = String(err.stderr || '');
      assert.ok(
        stderr.includes('ENFORCE_APP_CHECK=false'),
        'deploy-cloud-run.sh must reject ENFORCE_APP_CHECK=false'
      );
    }
    assert.equal(
      enforceFalseFailed,
      true,
      'deploy-cloud-run.sh must exit non-zero before build when ENFORCE_APP_CHECK=false'
    );

    // 1d. Parallel Vercel deployment config remains intact
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'vercel.json')), true);
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'api/[...path].js')), true);
    // One function only: /healthz reaches the catch-all, so each deployment stores one copy of the server.
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'api/healthz.js')), false);
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'vercel.json'), 'utf8'));
    assert.ok(
      vercelConfig.rewrites.some(
        (r: { source: string; destination: string }) =>
          r.source === '/healthz' && r.destination === '/api/[...path]?path=healthz'
      ),
      '/healthz must be rewritten to the catch-all function'
    );
  });

  await t.test('2. ENFORCE_APP_CHECK=false is ignored in production, while local development works without App Check', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'false';
    process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY = VALID_SITE_KEY;

    assert.equal(
      shouldEnforceAppCheck(),
      true,
      'Production must always return true from shouldEnforceAppCheck() even if ENFORCE_APP_CHECK=false'
    );

    const prodCfgRes = await fetch(`${baseUrl}/api/public-config`);
    assert.equal(prodCfgRes.status, 200);
    const prodCfg = (await prodCfgRes.json()) as {
      appCheckEnforced: boolean;
      recaptchaEnterpriseSiteKey: string;
    };
    assert.equal(prodCfg.appCheckEnforced, true);
    assert.equal(prodCfg.recaptchaEnterpriseSiteKey, VALID_SITE_KEY);

    // Local development works without App Check token
    process.env.NODE_ENV = 'development';
    delete process.env.ENFORCE_APP_CHECK;
    delete process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
    assert.equal(shouldEnforceAppCheck(), false);

    const devFeedRes = await fetch(`${baseUrl}/api/youtube/feed?topic=All`);
    assert.equal(
      devFeedRes.status,
      200,
      'Local development must allow API requests without X-Firebase-AppCheck header'
    );
  });

  await t.test('3. Missing or invalid App Check token is rejected with HTTP 401 in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'false'; // Attempted misconfiguration must be ignored!
    process.env.ALLOWED_ORIGINS = TRUSTED_ORIGIN;
    resetAllRateLimitersForTest();

    // Missing App Check header on AI speaking eval
    const missingAppCheckRes = await fetch(`${baseUrl}/api/youtube/ai-speaking-eval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-enrolled-student',
      },
      body: JSON.stringify({ targetText: '你好', spokenText: '你好' }),
    });
    assert.equal(missingAppCheckRes.status, 401);

    // Invalid App Check header on AI route
    const invalidAppCheckRes = await fetch(`${baseUrl}/api/binbin/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-enrolled-student',
        'X-Firebase-AppCheck': 'forged-invalid-appcheck-token',
      },
      body: JSON.stringify({ messages: [{ role: 'user', text: '你好' }] }),
    });
    assert.equal(invalidAppCheckRes.status, 401);
    assert.equal((await invalidAppCheckRes.json()).code, 'APP_CHECK_FAILED');

    // Invalid App Check header on YouTube feed
    const invalidYtAppCheckRes = await fetch(`${baseUrl}/api/youtube/feed?topic=All`, {
      headers: {
        'X-Firebase-AppCheck': 'forged-invalid-appcheck-token',
      },
    });
    assert.equal(invalidYtAppCheckRes.status, 401);
  });

  await t.test('4. Invalid or missing Firebase ID Token is rejected with HTTP 401', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'true';
    process.env.ALLOWED_ORIGINS = TRUSTED_ORIGIN;
    resetAllRateLimitersForTest();

    const invalidTokenRes = await fetch(`${baseUrl}/api/youtube/ai-speaking-eval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer invalid-firebase-id-token',
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ targetText: '你好', spokenText: '你好' }),
    });
    assert.equal(invalidTokenRes.status, 401);

    const missingTokenRes = await fetch(`${baseUrl}/api/binbin/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ messages: [{ role: 'user', text: '你好' }] }),
    });
    assert.equal(missingTokenRes.status, 401);
  });

  await t.test('5. Authenticated but unauthorized user (not enrolled, not teacher) cannot call AI -> HTTP 403', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'true';
    process.env.ALLOWED_ORIGINS = TRUSTED_ORIGIN;
    resetAllRateLimitersForTest();

    const strangerSpeakingRes = await fetch(`${baseUrl}/api/youtube/ai-speaking-eval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-stranger',
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ targetText: '你好', spokenText: '你好' }),
    });
    assert.equal(strangerSpeakingRes.status, 403);

    const strangerChatRes = await fetch(`${baseUrl}/api/binbin/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-stranger',
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ messages: [{ role: 'user', text: '你好' }] }),
    });
    assert.equal(strangerChatRes.status, 403);
    assert.equal((await strangerChatRes.json()).code, 'AI_MEMBERSHIP_REQUIRED');
  });

  await t.test('6. Exhausted AI daily quota & per-minute burst limit return HTTP 429 (without increasing default quota)', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'true';
    process.env.ALLOWED_ORIGINS = TRUSTED_ORIGIN;
    delete process.env.AI_DAILY_LIMIT; // Use default free-plan quota without raising it
    resetAllRateLimitersForTest();

    const freeDailyQuota = getPlanDefinition('free').aiDailyQuota;
    assert.ok(freeDailyQuota > 0 && freeDailyQuota <= 60, 'Default free AI daily quota must stay bounded');

    // Pre-fill student daily usage in Firestore store to exact limit
    const today = new Date().toISOString().slice(0, 10);
    await store.setDoc(`aiUsage/student-enrolled-prod_${today}`, {
      uid: 'student-enrolled-prod',
      date: today,
      count: freeDailyQuota,
      limit: freeDailyQuota,
    });

    const dailyExhaustedRes = await fetch(`${baseUrl}/api/youtube/ai-speaking-eval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-enrolled-student',
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ targetText: '你好', spokenText: '你好' }),
    });
    assert.equal(dailyExhaustedRes.status, 429);
    assert.equal((await dailyExhaustedRes.json()).code, 'AI_DAILY_LIMIT');

    // Also test per-minute ai_minute limit exhaustion -> HTTP 429
    await store.setDoc(`aiUsage/student-enrolled-prod_${today}`, {
      uid: 'student-enrolled-prod',
      date: today,
      count: 0,
      limit: freeDailyQuota,
    });
    const minuteBucketId = buildPrivacySafeRateLimitBucketId('ai_minute', 'student-enrolled-prod');
    for (let i = 0; i < AI_RATE_LIMIT_MAX_REQUESTS; i += 1) {
      await store.incrementRateLimitTransaction(minuteBucketId, AI_RATE_LIMIT_MAX_REQUESTS, 60_000, Date.now());
    }
    const minuteExhaustedRes = await fetch(`${baseUrl}/api/youtube/ai-speaking-eval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-enrolled-student',
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ targetText: '你好', spokenText: '你好' }),
    });
    assert.equal(minuteExhaustedRes.status, 429);
    assert.equal((await minuteExhaustedRes.json()).code, 'AI_MINUTE_LIMIT');
  });

  await t.test('7. Firestore rate limit outage fails closed with HTTP 503 & youtube_api preserves exact scope prefix', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'true';
    process.env.STRICT_SHARED_RATE_LIMIT = 'false'; // Must be ignored in production
    process.env.STRICT_FIRESTORE_AI_QUOTA = 'false'; // Must be ignored in production
    process.env.ALLOWED_ORIGINS = TRUSTED_ORIGIN;
    resetAllRateLimitersForTest();

    // 7a. Healthy store records youtube_api under rateLimits/youtube_api_* (not custom_*)
    const recordedBucketIds: string[] = [];
    const spyingStore = createInMemoryServerStoreAdapter();
    await spyingStore.setDoc('users/student-enrolled-prod', {
      uid: 'student-enrolled-prod',
      displayName: 'Nguyễn Minh',
      enrolledClassIds: ['class-hsk3-prod'],
    });
    const origInc = spyingStore.incrementRateLimitTransaction.bind(spyingStore);
    spyingStore.incrementRateLimitTransaction = async (bucketId, maxRequests, windowMs, nowMs) => {
      recordedBucketIds.push(bucketId);
      return await origInc(bucketId, maxRequests, windowMs, nowMs);
    };
    setServerStoreAdapterForTest(spyingStore);

    const healthyYtRes = await fetch(`${baseUrl}/api/youtube/feed?topic=All`, {
      headers: { 'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN },
    });
    assert.equal(healthyYtRes.status, 200);
    assert.ok(
      recordedBucketIds.some((id) => /^youtube_api_[a-f0-9]{32}$/.test(id)),
      `Expected youtube_api_<32-hex> bucket id, got: ${recordedBucketIds.join(', ')}`
    );
    const persistedRateDoc = await spyingStore.getDoc(`rateLimits/${recordedBucketIds[0]}`);
    assert.equal(
      persistedRateDoc?.scope,
      'youtube_api',
      'Firestore rateLimits document must preserve scope="youtube_api" instead of collapsing to "custom"'
    );

    // 7b. Simulated Firestore outage -> HTTP 503 fail-closed on BOTH youtube_api and ai-speaking-eval
    setServerStoreAdapterForTest({
      ...spyingStore,
      incrementRateLimitTransaction: async () => {
        throw new Error('Simulated Firestore UNAVAILABLE');
      },
      incrementAiUsageTransaction: async () => {
        throw new Error('Simulated Firestore UNAVAILABLE');
      },
    });

    const ytOutageRes = await fetch(`${baseUrl}/api/youtube/feed?topic=All`, {
      headers: { 'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN },
    });
    assert.equal(
      ytOutageRes.status,
      503,
      'youtube_api must fail closed with HTTP 503 when Firestore rate limit store is unavailable in production'
    );

    const aiOutageRes = await fetch(`${baseUrl}/api/youtube/ai-speaking-eval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Authorization: 'Bearer token-enrolled-student',
        'X-Firebase-AppCheck': VALID_APPCHECK_TOKEN,
      },
      body: JSON.stringify({ targetText: '你好', spokenText: '你好' }),
    });
    assert.equal(
      aiOutageRes.status,
      503,
      'ai-speaking-eval must fail closed with HTTP 503 when Firestore quota/rate limit store is unavailable in production'
    );

    setServerStoreAdapterForTest(store);
  });

  await t.test('8. Cloud Run health check (/healthz) succeeds with HTTP 200 without auth/App Check and bypasses api_general rate limit', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENFORCE_APP_CHECK = 'true';
    resetAllRateLimitersForTest();

    // Exhaust api_general RAM limiter on /api/*
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS + 2; i += 1) {
      await fetch(`${baseUrl}/api/hanzi/char/invalid`);
    }

    // /healthz must still return 200 with Cache-Control: no-store and { ok: true, uptimeSeconds }
    const healthRes = await fetch(`${baseUrl}/healthz`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    const body = (await healthRes.json()) as { ok: boolean; uptimeSeconds: number };
    assert.equal(body.ok, true);
    assert.equal(typeof body.uptimeSeconds, 'number');
    assert.ok(body.uptimeSeconds >= 0);
  });
});
