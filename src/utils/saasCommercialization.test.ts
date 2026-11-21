import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../../server';
import {
  assertTenantIsolation,
  computeRealSaasMetrics,
  createSubscriptionRecord,
  getUserSubscriptionFromStore,
  listPaymentEventsFromStore,
  processVerifiedPaymentWebhook,
  signPaymentWebhookPayload,
  transitionSubscriptionState,
  validatePromotionCode,
  verifyPaymentWebhookSignature,
  type PaymentWebhookPayload,
} from '../../server/services/saasBillingService';
import {
  createInMemoryServerStoreAdapter,
  setServerStoreAdapterForTest,
} from '../../server/services/storeAndGradingService';
import {
  resetAllRateLimitersForTest,
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';

describe('Don Don SaaS & Commercialization Engine (Firestore + Raw HMAC Webhook)', () => {
  let store: ReturnType<typeof createInMemoryServerStoreAdapter>;
  const prevSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  const prevSuperAdmin = process.env.SUPER_ADMIN_EMAIL_ALLOWLIST;

  beforeEach(() => {
    store = createInMemoryServerStoreAdapter();
    setServerStoreAdapterForTest(store);
    resetAllRateLimitersForTest();
    setAppCheckVerifierForTest(null);
    setFirebaseTokenVerifierForTest(null);
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
    else process.env.PAYMENT_WEBHOOK_SECRET = prevSecret;
    if (prevSuperAdmin === undefined) delete process.env.SUPER_ADMIN_EMAIL_ALLOWLIST;
    else process.env.SUPER_ADMIN_EMAIL_ALLOWLIST = prevSuperAdmin;
    setFirebaseTokenVerifierForTest(null);
    setServerStoreAdapterForTest(null);
  });

  it('enforces valid subscription lifecycle transitions (trial -> active -> past_due -> grace_period -> active -> canceled -> expired)', () => {
    const now = Date.UTC(2026, 5, 1);
    const trial = createSubscriptionRecord({ uid: 'u1', planId: 'pro', status: 'trial', nowMs: now });
    assert.equal(trial.status, 'trial');

    const active = transitionSubscriptionState(trial, { type: 'activate', planId: 'pro' }, now);
    assert.equal(active.status, 'active');

    const pastDue = transitionSubscriptionState(active, { type: 'mark_past_due' }, now + 1000);
    assert.equal(pastDue.status, 'past_due');

    const grace = transitionSubscriptionState(pastDue, { type: 'enter_grace', graceDays: 7 }, now + 2000);
    assert.equal(grace.status, 'grace_period');
    assert.ok(grace.graceUntilAt);

    const renewed = transitionSubscriptionState(grace, { type: 'renew', extendDays: 30 }, now + 3000);
    assert.equal(renewed.status, 'active');

    const canceled = transitionSubscriptionState(renewed, { type: 'cancel' }, now + 4000);
    assert.equal(canceled.status, 'canceled');
    assert.ok(canceled.canceledAt);

    const expired = transitionSubscriptionState(canceled, { type: 'expire' }, now + 5000);
    assert.equal(expired.status, 'expired');
    assert.equal(expired.planId, 'free');

    // Không cho nhảy từ canceled sang past_due
    assert.throws(() => transitionSubscriptionState(canceled, { type: 'mark_past_due' }));
  });

  it('verifies HMAC webhook signatures on raw Buffer and blocks tampering and replay attacks outside 5-minute window', () => {
    const secret = 'super-strong-payment-webhook-secret-2026';
    const nowMs = Date.UTC(2026, 5, 1, 10, 0, 0);
    const payload: PaymentWebhookPayload = {
      eventId: 'evt_001',
      eventType: 'payment.succeeded',
      uid: 'u_buyer',
      planId: 'teacher',
      amountVnd: 249_000,
      provider: 'vietqr_payos',
      timestampMs: nowMs,
    };
    const rawBuf = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
    const sig = signPaymentWebhookPayload(rawBuf, secret);

    const valid = verifyPaymentWebhookSignature({
      rawBody: rawBuf,
      signatureHex: sig,
      secret,
      timestampMs: nowMs,
      nowMs: nowMs + 60_000,
    });
    assert.equal(valid.valid, true);

    const tampered = verifyPaymentWebhookSignature({
      rawBody: Buffer.from(rawBuf.toString('utf8').replace('249000', '1000'), 'utf8'),
      signatureHex: sig,
      secret,
      timestampMs: nowMs,
      nowMs: nowMs + 60_000,
    });
    assert.equal(tampered.valid, false);
    assert.equal(tampered.reason, 'INVALID_SIGNATURE');

    const replayed = verifyPaymentWebhookSignature({
      rawBody: rawBuf,
      signatureHex: sig,
      secret,
      timestampMs: nowMs - 10 * 60_000,
      nowMs,
    });
    assert.equal(replayed.valid, false);
    assert.equal(replayed.reason, 'WEBHOOK_TIMESTAMP_OUT_OF_WINDOW');
  });

  it('persists subscriptions and paymentEvents in Firestore with transactional idempotency and real-data SaaS metrics', async () => {
    const nowMs = Date.UTC(2026, 5, 1);

    // Chưa có giao dịch trong Firestore -> chỉ số SaaS = 0 (không bịa doanh thu)
    const emptyMetrics = await computeRealSaasMetrics({
      totalUsers: 10,
      totalAiCostUsd: 0.5,
      store,
    });
    assert.equal(emptyMetrics.mrrVnd, 0);
    assert.equal(emptyMetrics.activeSubscribers, 0);

    const evt1: PaymentWebhookPayload = {
      eventId: 'evt_pay_1',
      eventType: 'payment.succeeded',
      uid: 'u_teacher_1',
      planId: 'teacher',
      amountVnd: 249_000,
      provider: 'vnpay',
      timestampMs: nowMs,
    };
    const first = await processVerifiedPaymentWebhook(evt1, nowMs, store);
    assert.equal(first.duplicate, false);
    assert.equal(first.subscription.planId, 'teacher');
    assert.equal(first.subscription.status, 'active');

    // Xác minh đã ghi thực tế vào Firestore subscriptions/{uid} và paymentEvents/{eventId}
    const persistedSub = await getUserSubscriptionFromStore('u_teacher_1', store);
    assert.equal(persistedSub.planId, 'teacher');
    assert.equal(persistedSub.status, 'active');
    assert.ok(await store.getDoc('paymentEvents/evt_pay_1'));
    assert.ok(await store.getDoc('subscriptions/u_teacher_1'));

    // Gửi trùng eventId -> transaction trả duplicate: true, không tạo thêm giao dịch
    const dup = await processVerifiedPaymentWebhook(evt1, nowMs + 5000, store);
    assert.equal(dup.duplicate, true);
    const eventsAfterDup = await listPaymentEventsFromStore(store);
    assert.equal(eventsAfterDup.length, 1);

    // Thanh toán thất bại -> chuyển past_due
    const fail = await processVerifiedPaymentWebhook(
      {
        eventId: 'evt_fail_1',
        eventType: 'payment.failed',
        uid: 'u_pro_2',
        planId: 'pro',
        amountVnd: 99_000,
        provider: 'momo',
        timestampMs: nowMs + 10_000,
      },
      nowMs + 10_000,
      store
    );
    assert.equal(fail.subscription.status, 'past_due');

    const metrics = await computeRealSaasMetrics({
      totalUsers: 10,
      totalAiCostUsd: 0.25,
      store,
    });
    assert.equal(metrics.activeSubscribers, 1);
    assert.equal(metrics.mrrVnd, 249_000);
    assert.equal(metrics.arrVnd, 249_000 * 12);
    assert.equal(metrics.conversionRatePct, 10);
  });

  it('HTTP /api/payments/webhook verifies HMAC on raw body, returns 401 when 1 byte changes, returns duplicate: true on replay, and syncs /api/subscriptions/me + /api/admin/saas-metrics from Firestore', async () => {
    const secret = 'webhook-raw-hmac-secret-key-2026-prod';
    process.env.PAYMENT_WEBHOOK_SECRET = secret;
    process.env.SUPER_ADMIN_EMAIL_ALLOWLIST = 'root-admin@dondonhsk.vn';

    await store.setDoc('platformUsers/u_buyer_http', {
      uid: 'u_buyer_http',
      email: 'buyer@example.com',
      role: 'student',
    });

    setFirebaseTokenVerifierForTest(async (token) => {
      if (token === 'buyer-token') {
        return {
          uid: 'u_buyer_http',
          email: 'buyer@example.com',
          emailVerified: true,
          role: 'student',
        };
      }
      if (token === 'admin-token') {
        return {
          uid: 'admin_root',
          email: 'root-admin@dondonhsk.vn',
          emailVerified: true,
        };
      }
      throw new Error('Invalid token');
    });

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const nowMs = Date.now();
      // Cố tình dùng chuỗi JSON có khoảng trắng/xuống dòng khác chuẩn JSON.stringify() mặc định
      // để chứng minh server tính HMAC trực tiếp trên raw Buffer chứ không serialize lại req.body.
      const rawBodyStr = `{  "eventId": "evt_http_raw_001",\n  "eventType": "payment.succeeded",\n  "uid": "u_buyer_http",\n  "planId": "pro",\n  "amountVnd": 99000,\n  "provider": "vietqr_payos",\n  "timestampMs": ${nowMs} }`;
      const rawBodyBuf = Buffer.from(rawBodyStr, 'utf8');
      const validSig = signPaymentWebhookPayload(rawBodyBuf, secret);

      // 1. Sửa đúng 1 byte trên raw body với cùng chữ ký -> phải bị từ chối 401
      const mutatedBuf = Buffer.from(rawBodyBuf);
      // Đổi 1 byte khoảng trắng đầu tiên (vị trí index 1 từ ' ' thành '\t') — JSON vẫn hợp lệ nhưng sai 1 byte
      mutatedBuf[1] = 0x09;
      assert.notEqual(mutatedBuf[1], rawBodyBuf[1]);
      const tamperedRes = await fetch(`${baseUrl}/api/payments/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-dondon-signature': validSig,
        },
        body: mutatedBuf,
      });
      assert.equal(tamperedRes.status, 401);
      assert.equal(await store.getDoc('paymentEvents/evt_http_raw_001'), null);

      // 2. Chữ ký đúng trên raw body -> 200, duplicate: false, ghi vào Firestore
      const okRes = await fetch(`${baseUrl}/api/payments/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-dondon-signature': validSig,
        },
        body: rawBodyBuf,
      });
      assert.equal(okRes.status, 200);
      const okJson = await okRes.json();
      assert.equal(okJson.ok, true);
      assert.equal(okJson.duplicate, false);
      assert.equal(okJson.subscription.planId, 'pro');
      assert.equal(okJson.subscription.status, 'active');

      // 3. Gửi lại đúng cùng eventId -> 200, duplicate: true
      const replayRes = await fetch(`${baseUrl}/api/payments/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-dondon-signature': validSig,
        },
        body: rawBodyBuf,
      });
      assert.equal(replayRes.status, 200);
      const replayJson = await replayRes.json();
      assert.equal(replayJson.ok, true);
      assert.equal(replayJson.duplicate, true);
      assert.equal((await store.listCollection('paymentEvents')).length, 1);

      // 4. GET /api/subscriptions/me đọc từ Firestore
      const meRes = await fetch(`${baseUrl}/api/subscriptions/me`, {
        headers: { Authorization: 'Bearer buyer-token' },
      });
      assert.equal(meRes.status, 200);
      const meJson = await meRes.json();
      assert.equal(meJson.subscription.planId, 'pro');
      assert.equal(meJson.entitlements.aiDailyQuota, 120);

      // 5. GET /api/admin/saas-metrics đọc từ Firestore
      const metricsRes = await fetch(`${baseUrl}/api/admin/saas-metrics`, {
        headers: { Authorization: 'Bearer admin-token' },
      });
      assert.equal(metricsRes.status, 200);
      const metricsJson = await metricsRes.json();
      assert.equal(metricsJson.metrics.activeSubscribers, 1);
      assert.equal(metricsJson.metrics.mrrVnd, 99_000);
      assert.equal(metricsJson.metrics.totalSucceededTransactions, 1);
    } finally {
      server.close();
    }
  });

  it('enforces multi-tenant organization isolation and validates promotion codes', () => {
    const sameOrg = assertTenantIsolation({ actorOrgId: 'org_a', resourceOrgId: 'org_a' });
    assert.equal(sameOrg.allowed, true);

    const crossOrg = assertTenantIsolation({ actorOrgId: 'org_a', resourceOrgId: 'org_b' });
    assert.equal(crossOrg.allowed, false);

    const superOverride = assertTenantIsolation({
      actorOrgId: 'org_a',
      resourceOrgId: 'org_b',
      isSuperAdmin: true,
    });
    assert.equal(superOverride.allowed, true);

    const nowMs = Date.UTC(2026, 5, 1);
    const validPromo = validatePromotionCode(
      {
        code: 'HSK20',
        kind: 'coupon',
        discountPct: 20,
        extraTrialDays: 7,
        maxRedemptions: 100,
        usedCount: 5,
        expiresAt: new Date(nowMs + 86_400_000).toISOString(),
        active: true,
      },
      100_000,
      nowMs
    );
    assert.equal(validPromo.valid, true);
    assert.equal(validPromo.finalAmountVnd, 80_000);
    assert.equal(validPromo.extraTrialDays, 7);

    const expiredPromo = validatePromotionCode(
      {
        code: 'OLD',
        kind: 'coupon',
        discountPct: 50,
        extraTrialDays: 0,
        maxRedemptions: 10,
        usedCount: 0,
        expiresAt: new Date(nowMs - 1000).toISOString(),
        active: true,
      },
      100_000,
      nowMs
    );
    assert.equal(expiredPromo.valid, false);
  });
});
