import express, { Express } from 'express';
import { authenticateBearerRequest } from '../middleware/authAndRateLimitMiddleware';
import { isSuperAdminAuthorized } from '../services/adminAndAuditService';
import { getAiGatewayMetricsAsync } from '../services/aiGatewayService';
import {
  computeRealSaasMetrics,
  getServerPlanCatalog,
  getUserSubscriptionFromStore,
  isPaymentGatewayConfigured,
  isValidPaymentDocId,
  processVerifiedPaymentWebhook,
  verifyPaymentWebhookTimestamp,
  verifyRawPaymentWebhookHmac,
  type PaymentWebhookPayload,
} from '../services/saasBillingService';
import { getActiveServerStore, sanitizeForLog } from '../services/storeAndGradingService';

export const PAYMENT_WEBHOOK_PATH = '/api/payments/webhook';
export const paymentWebhookRawBodyParser = express.raw({
  type: 'application/json',
  limit: '256kb',
});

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

    try {
      const subscription = await getUserSubscriptionFromStore(user.uid);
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
    } catch (error) {
      console.error('[saas] subscription lookup error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tải thông tin gói đăng ký.' });
    }
  });

  app.post(PAYMENT_WEBHOOK_PATH, async (req, res) => {
    const secret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();
    if (!secret || secret.length < 16) {
      res.status(503).json({
        error: 'Cổng thanh toán chưa được cấu hình bí mật webhook trên máy chủ.',
      });
      return;
    }

    if (!Buffer.isBuffer(req.body)) {
      res.status(400).json({
        error: 'Webhook yêu cầu payload JSON dạng raw buffer với Content-Type: application/json.',
      });
      return;
    }

    const rawBodyBuffer: Buffer = req.body;
    const signature = String(req.header('x-dondon-signature') || '');

    // Kiểm tra HMAC-SHA256 trên Buffer GỐC trước khi gọi JSON.parse
    const hmacCheck = verifyRawPaymentWebhookHmac({
      rawBody: rawBodyBuffer,
      signatureHex: signature,
      secret,
    });
    if (!hmacCheck.valid) {
      res.status(401).json({
        error: 'Chữ ký webhook thanh toán không hợp lệ.',
        reason: hmacCheck.reason,
      });
      return;
    }

    let payload: Partial<PaymentWebhookPayload>;
    try {
      const parsed = JSON.parse(rawBodyBuffer.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        res.status(400).json({ error: 'Nội dung JSON của webhook không hợp lệ.' });
        return;
      }
      payload = parsed as Partial<PaymentWebhookPayload>;
    } catch {
      res.status(400).json({ error: 'Không thể giải mã JSON từ webhook thanh toán.' });
      return;
    }

    const timestampCheck = verifyPaymentWebhookTimestamp(Number(payload.timestampMs));
    if (!timestampCheck.valid) {
      res.status(401).json({
        error: 'Webhook thanh toán đã hết cửa sổ thời gian hợp lệ.',
        reason: timestampCheck.reason,
      });
      return;
    }

    if (
      !payload.eventId ||
      !payload.uid ||
      !payload.planId ||
      !payload.eventType ||
      !isValidPaymentDocId(String(payload.eventId)) ||
      !isValidPaymentDocId(String(payload.uid))
    ) {
      res.status(400).json({ error: 'Thiếu trường bắt buộc hoặc mã định danh không hợp lệ trong sự kiện thanh toán.' });
      return;
    }

    try {
      const result = await processVerifiedPaymentWebhook(payload as PaymentWebhookPayload);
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
      const aiMetrics = await getAiGatewayMetricsAsync();
      const metrics = await computeRealSaasMetrics({
        totalUsers: users.length,
        totalAiCostUsd: aiMetrics.totals.totalEstimatedCostUsd,
        store,
      });
      res.status(200).json({ ok: true, metrics });
    } catch (error) {
      console.error('[saas] metrics error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tổng hợp chỉ số SaaS.' });
    }
  });
}
