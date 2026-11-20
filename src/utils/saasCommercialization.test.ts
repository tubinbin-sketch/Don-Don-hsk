import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertTenantIsolation,
  computeRealSaasMetrics,
  createSubscriptionRecord,
  PaymentLedgerProcessor,
  signPaymentWebhookPayload,
  transitionSubscriptionState,
  validatePromotionCode,
  verifyPaymentWebhookSignature,
  type PaymentWebhookPayload,
} from '../../server/services/saasBillingService';

describe('Don Don SaaS & Commercialization Engine (Prompt 09)', () => {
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

  it('verifies HMAC webhook signatures and blocks tampering and replay attacks outside 5-minute window', () => {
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
    const raw = JSON.stringify(payload);
    const sig = signPaymentWebhookPayload(raw, secret);

    const valid = verifyPaymentWebhookSignature({
      rawBody: raw,
      signatureHex: sig,
      secret,
      timestampMs: nowMs,
      nowMs: nowMs + 60_000,
    });
    assert.equal(valid.valid, true);

    const tampered = verifyPaymentWebhookSignature({
      rawBody: raw.replace('249000', '1000'),
      signatureHex: sig,
      secret,
      timestampMs: nowMs,
      nowMs: nowMs + 60_000,
    });
    assert.equal(tampered.valid, false);
    assert.equal(tampered.reason, 'INVALID_SIGNATURE');

    const replayed = verifyPaymentWebhookSignature({
      rawBody: raw,
      signatureHex: sig,
      secret,
      timestampMs: nowMs - 10 * 60_000,
      nowMs,
    });
    assert.equal(replayed.valid, false);
    assert.equal(replayed.reason, 'WEBHOOK_TIMESTAMP_OUT_OF_WINDOW');
  });

  it('guarantees idempotent payment webhook processing, failed payment handling, and real-data SaaS metrics', () => {
    const ledger = new PaymentLedgerProcessor();
    const nowMs = Date.UTC(2026, 5, 1);

    // Chưa có giao dịch -> chỉ số SaaS = 0 (không bịa doanh thu)
    const emptyMetrics = computeRealSaasMetrics({
      subscriptions: ledger.listSubscriptions(),
      transactions: ledger.getTransactions(),
      totalUsers: 10,
      totalAiCostUsd: 0.5,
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
    const first = ledger.processVerifiedWebhook(evt1, nowMs);
    assert.equal(first.duplicate, false);
    assert.equal(first.subscription.planId, 'teacher');
    assert.equal(first.subscription.status, 'active');

    // Gửi trùng eventId -> idempotent, không tạo thêm giao dịch
    const dup = ledger.processVerifiedWebhook(evt1, nowMs + 5000);
    assert.equal(dup.duplicate, true);
    assert.equal(ledger.getTransactions().length, 1);

    // Thanh toán thất bại -> chuyển past_due
    const fail = ledger.processVerifiedWebhook(
      {
        eventId: 'evt_fail_1',
        eventType: 'payment.failed',
        uid: 'u_pro_2',
        planId: 'pro',
        amountVnd: 99_000,
        provider: 'momo',
        timestampMs: nowMs + 10_000,
      },
      nowMs + 10_000
    );
    assert.equal(fail.subscription.status, 'past_due');

    const metrics = computeRealSaasMetrics({
      subscriptions: ledger.listSubscriptions(),
      transactions: ledger.getTransactions(),
      totalUsers: 10,
      totalAiCostUsd: 0.25,
    });
    assert.equal(metrics.activeSubscribers, 1);
    assert.equal(metrics.mrrVnd, 249_000);
    assert.equal(metrics.arrVnd, 249_000 * 12);
    assert.equal(metrics.conversionRatePct, 10);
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
