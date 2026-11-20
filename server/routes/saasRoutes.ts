import { Express } from 'express';
import { authenticateBearerRequest } from '../middleware/authAndRateLimitMiddleware';
import { isSuperAdminAuthorized } from '../services/adminAndAuditService';
import { getAiGatewayMetrics } from '../services/aiGatewayService';
import {
  computeRealSaasMetrics,
  getServerPlanCatalog,
  isPaymentGatewayConfigured,
  sharedPaymentLedger,
  verifyPaymentWebhookSignature,
  type PaymentWebhookPayload,
} from '../services/saasBillingService';
import { getActiveServerStore } from '../services/storeAndGradingService';

export function registerSaasRoutes(app: Express): void {
  app.get('/api/plans', (_req, res) => {
    res.status(200).json({
      ok: true,
      paymentGatewayConfigured: isPaymentGatewayConfigured(),
      plans: getServerPlanCatalog(),
    });
  });

  app.get('/api/subscriptions/me', async (req, res) => {
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;

    const subscription = sharedPaymentLedger.getSubscription(user.uid);
    const catalog = getServerPlanCatalog();
    const plan = catalog.find((p) => p.id === subscription.planId) || catalog[0];

    res.status(200).json({
      ok: true,
      subscription,
      entitlements: {
        aiDailyQuota: plan.aiDailyQuota,
        maxClasses: plan.maxClasses,
        maxStudentsPerClass: plan.maxStudentsPerClass,
      },
    });
  });

  app.post('/api/payments/webhook', (req, res) => {
    const secret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();
    if (!secret || secret.length < 16) {
      res.status(503).json({
        error: 'Cổng thanh toán chưa được cấu hình bí mật webhook trên máy chủ.',
      });
      return;
    }

    const signature = String(req.header('x-dondon-signature') || '');
    const payload = req.body as Partial<PaymentWebhookPayload>;
    const rawBody = JSON.stringify(payload || {});

    const verify = verifyPaymentWebhookSignature({
      rawBody,
      signatureHex: signature,
      secret,
      timestampMs: Number(payload?.timestampMs),
    });

    if (!verify.valid) {
      res.status(401).json({
        error: 'Chữ ký webhook thanh toán không hợp lệ hoặc đã hết cửa sổ thời gian.',
        reason: verify.reason,
      });
      return;
    }

    if (!payload.eventId || !payload.uid || !payload.planId || !payload.eventType) {
      res.status(400).json({ error: 'Thiếu trường bắt buộc trong sự kiện thanh toán.' });
      return;
    }

    try {
      const result = sharedPaymentLedger.processVerifiedWebhook(
        payload as PaymentWebhookPayload
      );
      res.status(200).json({
        ok: true,
        duplicate: result.duplicate,
        subscription: result.subscription,
      });
    } catch (error) {
      res.status(409).json({
        error: error instanceof Error ? error.message : 'Chuyển trạng thái gói không hợp lệ.',
      });
    }
  });

  app.get('/api/admin/saas-metrics', async (req, res) => {
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    if (!isSuperAdminAuthorized(user)) {
      res.status(403).json({ error: 'Chỉ Super Admin được phép xem báo cáo doanh thu SaaS.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const users = await store.listCollection('platformUsers');
      const aiMetrics = getAiGatewayMetrics();
      const metrics = computeRealSaasMetrics({
        subscriptions: sharedPaymentLedger.listSubscriptions(),
        transactions: sharedPaymentLedger.getTransactions(),
        totalUsers: users.length,
        totalAiCostUsd: aiMetrics.totals.totalEstimatedCostUsd,
      });
      res.status(200).json({ ok: true, metrics });
    } catch (error) {
      console.error('[saas] metrics error', error);
      res.status(500).json({ error: 'Không thể tổng hợp chỉ số SaaS.' });
    }
  });
}
