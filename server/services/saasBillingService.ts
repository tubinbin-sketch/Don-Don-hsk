import crypto from 'node:crypto';
import { getActiveServerStore, type ServerStoreAdapter } from './storeAndGradingService';

export type SubscriptionPlanId = 'free' | 'pro' | 'teacher' | 'school' | 'enterprise';

export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'canceled'
  | 'expired';

export interface PlanDefinition {
  id: SubscriptionPlanId;
  nameVi: string;
  audienceVi: string;
  monthlyPriceVnd: number;
  billingNoteVi: string;
  aiDailyQuota: number;
  maxClasses: number;
  maxStudentsPerClass: number;
  maxOrganizations: number;
  highlights: string[];
}

export interface SubscriptionRecord {
  id: string;
  uid: string;
  organizationId?: string | null;
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  startedAt: string;
  currentPeriodEndAt: string;
  graceUntilAt?: string | null;
  canceledAt?: string | null;
  updatedAt: string;
}

export interface PaymentTransactionRecord {
  id: string;
  eventId: string;
  uid: string;
  planId: SubscriptionPlanId;
  amountVnd: number;
  currency: 'VND';
  provider: 'vietqr_payos' | 'vnpay' | 'momo' | 'stripe';
  status: 'succeeded' | 'failed' | 'refunded';
  createdAt: string;
}

export interface PaymentWebhookPayload {
  eventId: string;
  eventType:
    | 'payment.succeeded'
    | 'payment.failed'
    | 'subscription.renewed'
    | 'subscription.canceled'
    | 'payment.refunded';
  uid: string;
  planId: SubscriptionPlanId;
  amountVnd: number;
  provider: PaymentTransactionRecord['provider'];
  timestampMs: number;
}

export interface PromotionCodeDefinition {
  code: string;
  kind: 'coupon' | 'referral' | 'trial' | 'discount' | 'gift';
  discountPct: number;
  extraTrialDays: number;
  maxRedemptions: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
}

export function getServerPlanCatalog(): PlanDefinition[] {
  return [
    {
      id: 'free',
      nameVi: 'Tự học Miễn phí',
      audienceVi: 'Dành cho người mới bắt đầu và tự học HSK',
      monthlyPriceVnd: 0,
      billingNoteVi: 'Miễn phí vĩnh viễn',
      aiDailyQuota: Number(process.env.PLAN_FREE_AI_QUOTA) || 20,
      maxClasses: 0,
      maxStudentsPerClass: 0,
      maxOrganizations: 0,
      highlights: [
        'Từ điển HSK 1–6, thứ tự nét viết 米字格 và Flashcard SRS',
        'Luyện nghe Shadowing, bài đọc và đề luyện tập cơ bản',
        'Tham gia lớp học bằng mã mời của giáo viên',
      ],
    },
    {
      id: 'pro',
      nameVi: 'Học viên Pro',
      audienceVi: 'Dành cho học viên ôn thi HSK chuyên sâu',
      monthlyPriceVnd: Number(process.env.PLAN_PRO_PRICE_VND) || 99_000,
      billingNoteVi: 'Thanh toán kích hoạt khi cấu hình cổng thanh toán chính thức',
      aiDailyQuota: Number(process.env.PLAN_PRO_AI_QUOTA) || 120,
      maxClasses: 0,
      maxStudentsPerClass: 0,
      maxOrganizations: 0,
      highlights: [
        'Hạn mức trợ giảng AI 咚咚 và chữa bài viết mở rộng',
        'Lưu trữ bộ đề cá nhân & phân tích điểm yếu theo kỹ năng',
        'Đồng bộ tiến độ đa thiết bị',
      ],
    },
    {
      id: 'teacher',
      nameVi: 'Giáo viên',
      audienceVi: 'Dành cho giáo viên dạy kèm & lớp học trực tuyến',
      monthlyPriceVnd: Number(process.env.PLAN_TEACHER_PRICE_VND) || 249_000,
      billingNoteVi: 'Thanh toán kích hoạt khi cấu hình cổng thanh toán chính thức',
      aiDailyQuota: Number(process.env.PLAN_TEACHER_AI_QUOTA) || 250,
      maxClasses: 10,
      maxStudentsPerClass: 60,
      maxOrganizations: 0,
      highlights: [
        'Tối đa 10 lớp học hoạt động, mỗi lớp tối đa 60 học viên',
        'Studio soạn giảng, giao bài tập và AI chấm nháp có duyệt điểm',
        'Báo cáo tỷ lệ hoàn thành và thông báo lớp học',
      ],
    },
    {
      id: 'school',
      nameVi: 'Trung tâm / Trường học',
      audienceVi: 'Dành cho tổ chức đào tạo nhiều giáo viên',
      monthlyPriceVnd: Number(process.env.PLAN_SCHOOL_PRICE_VND) || 990_000,
      billingNoteVi: 'Mô hình đa tổ chức (Multi-tenant) cho trung tâm tiếng Trung',
      aiDailyQuota: Number(process.env.PLAN_SCHOOL_AI_QUOTA) || 1000,
      maxClasses: 100,
      maxStudentsPerClass: 200,
      maxOrganizations: 1,
      highlights: [
        'Cô lập dữ liệu theo tổ chức (Organization → Teachers → Classes)',
        'Phân quyền quản trị tổ chức và nhật ký kiểm toán',
        'Hỗ trợ hóa đơn và tích hợp cổng thanh toán nội địa',
      ],
    },
    {
      id: 'enterprise',
      nameVi: 'Doanh nghiệp / Hệ thống lớn',
      audienceVi: 'Dành cho hệ thống đào tạo đa chi nhánh',
      monthlyPriceVnd: 0,
      billingNoteVi: 'Báo giá theo quy mô triển khai thực tế',
      aiDailyQuota: Number(process.env.PLAN_ENTERPRISE_AI_QUOTA) || 5000,
      maxClasses: 500,
      maxStudentsPerClass: 500,
      maxOrganizations: 10,
      highlights: [
        'Hạn mức AI tùy chỉnh và SLA vận hành riêng',
        'Đa tổ chức / đa chi nhánh với cô lập dữ liệu nghiêm ngặt',
        'Triển khai dự phòng và hỗ trợ kỹ thuật ưu tiên',
      ],
    },
  ];
}

export function getPlanDefinition(planId: SubscriptionPlanId): PlanDefinition {
  const catalog = getServerPlanCatalog();
  return catalog.find((p) => p.id === planId) || catalog[0];
}

export function isPaymentGatewayConfigured(): boolean {
  const secret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();
  return secret.length >= 16;
}

const VALID_TRANSITIONS: Record<SubscriptionStatus, Set<SubscriptionStatus>> = {
  trial: new Set(['active', 'past_due', 'canceled', 'expired']),
  active: new Set(['active', 'past_due', 'grace_period', 'canceled', 'expired']),
  past_due: new Set(['active', 'grace_period', 'canceled', 'expired']),
  grace_period: new Set(['active', 'canceled', 'expired']),
  canceled: new Set(['active', 'expired']),
  expired: new Set(['active', 'trial']),
};

export function createSubscriptionRecord(params: {
  uid: string;
  planId: SubscriptionPlanId;
  status?: SubscriptionStatus;
  durationDays?: number;
  organizationId?: string | null;
  nowMs?: number;
}): SubscriptionRecord {
  const nowMs = params.nowMs ?? Date.now();
  const days = params.durationDays ?? 30;
  return {
    id: `sub_${params.uid}`,
    uid: params.uid,
    organizationId: params.organizationId ?? null,
    planId: params.planId,
    status: params.status ?? (params.planId === 'free' ? 'active' : 'trial'),
    startedAt: new Date(nowMs).toISOString(),
    currentPeriodEndAt: new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString(),
    graceUntilAt: null,
    canceledAt: null,
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export function transitionSubscriptionState(
  current: SubscriptionRecord,
  action:
    | { type: 'activate' | 'renew'; planId?: SubscriptionPlanId; extendDays?: number }
    | { type: 'mark_past_due' }
    | { type: 'enter_grace'; graceDays?: number }
    | { type: 'cancel' }
    | { type: 'expire' }
    | { type: 'change_plan'; planId: SubscriptionPlanId },
  nowMs = Date.now()
): SubscriptionRecord {
  const nowIso = new Date(nowMs).toISOString();
  let targetStatus: SubscriptionStatus = current.status;
  let nextPlan = current.planId;
  let nextPeriodEnd = current.currentPeriodEndAt;
  let graceUntilAt = current.graceUntilAt ?? null;
  let canceledAt = current.canceledAt ?? null;

  if (action.type === 'activate' || action.type === 'renew') {
    targetStatus = 'active';
    if (action.planId) nextPlan = action.planId;
    const baseMs = Math.max(nowMs, Date.parse(current.currentPeriodEndAt) || nowMs);
    const days = action.extendDays ?? 30;
    nextPeriodEnd = new Date(
      (action.type === 'renew' ? baseMs : nowMs) + days * 24 * 60 * 60 * 1000
    ).toISOString();
    graceUntilAt = null;
    canceledAt = null;
  } else if (action.type === 'mark_past_due') {
    targetStatus = 'past_due';
  } else if (action.type === 'enter_grace') {
    targetStatus = 'grace_period';
    const graceDays = action.graceDays ?? 7;
    graceUntilAt = new Date(nowMs + graceDays * 24 * 60 * 60 * 1000).toISOString();
  } else if (action.type === 'cancel') {
    targetStatus = 'canceled';
    canceledAt = nowIso;
  } else if (action.type === 'expire') {
    targetStatus = 'expired';
    nextPlan = 'free';
  } else if (action.type === 'change_plan') {
    nextPlan = action.planId;
    targetStatus = current.status;
  }

  if (targetStatus !== current.status && !VALID_TRANSITIONS[current.status].has(targetStatus)) {
    throw new Error(
      `Không thể chuyển trạng thái gói từ "${current.status}" sang "${targetStatus}".`
    );
  }

  return {
    ...current,
    planId: nextPlan,
    status: targetStatus,
    currentPeriodEndAt: nextPeriodEnd,
    graceUntilAt,
    canceledAt,
    updatedAt: nowIso,
  };
}

export function isValidPaymentDocId(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean || clean === '.' || clean === '..') return false;
  return /^[a-zA-Z0-9._:-]{1,128}$/.test(clean);
}

export function signPaymentWebhookPayload(rawBody: string | Buffer, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifyRawPaymentWebhookHmac(params: {
  rawBody: string | Buffer;
  signatureHex: string;
  secret: string;
}): { valid: boolean; reason?: string } {
  const { rawBody, signatureHex, secret } = params;
  if (!secret || secret.length < 16) {
    return { valid: false, reason: 'PAYMENT_WEBHOOK_SECRET_NOT_CONFIGURED' };
  }
  const expected = signPaymentWebhookPayload(rawBody, secret);
  const providedBuf = Buffer.from(String(signatureHex || '').trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  return { valid: true };
}

export function verifyPaymentWebhookTimestamp(
  timestampMs: number,
  nowMs = Date.now(),
  maxSkewMs = 5 * 60 * 1000
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(timestampMs) || Math.abs(nowMs - timestampMs) > maxSkewMs) {
    return { valid: false, reason: 'WEBHOOK_TIMESTAMP_OUT_OF_WINDOW' };
  }
  return { valid: true };
}

export function verifyPaymentWebhookSignature(params: {
  rawBody: string | Buffer;
  signatureHex: string;
  secret: string;
  timestampMs: number;
  nowMs?: number;
  maxSkewMs?: number;
}): { valid: boolean; reason?: string } {
  const hmacResult = verifyRawPaymentWebhookHmac({
    rawBody: params.rawBody,
    signatureHex: params.signatureHex,
    secret: params.secret,
  });
  if (!hmacResult.valid) {
    return hmacResult;
  }
  return verifyPaymentWebhookTimestamp(params.timestampMs, params.nowMs, params.maxSkewMs);
}

const SUBSCRIPTIONS_COLLECTION = 'subscriptions';
const PAYMENT_EVENTS_COLLECTION = 'paymentEvents';

function parseStoredSubscription(
  uid: string,
  raw: Record<string, any> | null | undefined
): SubscriptionRecord {
  if (!raw || typeof raw !== 'object' || !raw.planId || !raw.status) {
    return createSubscriptionRecord({ uid, planId: 'free', status: 'active' });
  }
  return {
    id: String(raw.id || `sub_${uid}`),
    uid: String(raw.uid || uid),
    organizationId: raw.organizationId ?? null,
    planId: raw.planId as SubscriptionPlanId,
    status: raw.status as SubscriptionStatus,
    startedAt: String(raw.startedAt || new Date().toISOString()),
    currentPeriodEndAt: String(raw.currentPeriodEndAt || new Date().toISOString()),
    graceUntilAt: raw.graceUntilAt ?? null,
    canceledAt: raw.canceledAt ?? null,
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

export async function getUserSubscriptionFromStore(
  uid: string,
  store: ServerStoreAdapter = getActiveServerStore()
): Promise<SubscriptionRecord> {
  const safeUid = String(uid || '').trim();
  if (!isValidPaymentDocId(safeUid)) {
    return createSubscriptionRecord({ uid: safeUid || 'unknown', planId: 'free', status: 'active' });
  }
  const doc = await store.getDoc(`${SUBSCRIPTIONS_COLLECTION}/${safeUid}`);
  return parseStoredSubscription(safeUid, doc);
}

export async function listSubscriptionsFromStore(
  store: ServerStoreAdapter = getActiveServerStore()
): Promise<SubscriptionRecord[]> {
  const docs = await store.listCollection(SUBSCRIPTIONS_COLLECTION);
  return docs
    .filter((d) => Boolean(d.data && d.data.planId && d.data.status))
    .map((d) => parseStoredSubscription(d.id, d.data));
}

export async function listPaymentEventsFromStore(
  store: ServerStoreAdapter = getActiveServerStore()
): Promise<PaymentTransactionRecord[]> {
  const docs = await store.listCollection(PAYMENT_EVENTS_COLLECTION);
  return docs
    .map((d) => d.data as PaymentTransactionRecord)
    .filter((item) => Boolean(item && item.eventId && item.status));
}

export async function processVerifiedPaymentWebhook(
  payload: PaymentWebhookPayload,
  nowMs = Date.now(),
  store: ServerStoreAdapter = getActiveServerStore()
): Promise<{
  duplicate: boolean;
  subscription: SubscriptionRecord;
  transaction?: PaymentTransactionRecord;
}> {
  const safeEventId = String(payload.eventId || '').trim();
  const safeUid = String(payload.uid || '').trim();
  if (!isValidPaymentDocId(safeEventId) || !isValidPaymentDocId(safeUid)) {
    throw new Error('Mã sự kiện hoặc mã người dùng không hợp lệ.');
  }

  const eventDocPath = `${PAYMENT_EVENTS_COLLECTION}/${safeEventId}`;
  const subDocPath = `${SUBSCRIPTIONS_COLLECTION}/${safeUid}`;

  return await store.runTransaction(async (tx) => {
    const [existingEvent, existingSubDoc] = await Promise.all([
      tx.get(eventDocPath),
      tx.get(subDocPath),
    ]);

    const currentSub = parseStoredSubscription(safeUid, existingSubDoc);
    if (existingEvent) {
      return { duplicate: true, subscription: currentSub };
    }

    let nextSub = currentSub;
    let txStatus: PaymentTransactionRecord['status'] = 'succeeded';

    if (payload.eventType === 'payment.succeeded') {
      nextSub = transitionSubscriptionState(
        currentSub,
        { type: 'activate', planId: payload.planId, extendDays: 30 },
        nowMs
      );
      txStatus = 'succeeded';
    } else if (payload.eventType === 'subscription.renewed') {
      nextSub = transitionSubscriptionState(
        currentSub,
        { type: 'renew', planId: payload.planId, extendDays: 30 },
        nowMs
      );
      txStatus = 'succeeded';
    } else if (payload.eventType === 'payment.failed') {
      nextSub = transitionSubscriptionState(currentSub, { type: 'mark_past_due' }, nowMs);
      txStatus = 'failed';
    } else if (payload.eventType === 'subscription.canceled') {
      nextSub = transitionSubscriptionState(currentSub, { type: 'cancel' }, nowMs);
      txStatus = 'succeeded';
    } else if (payload.eventType === 'payment.refunded') {
      nextSub = transitionSubscriptionState(currentSub, { type: 'expire' }, nowMs);
      txStatus = 'refunded';
    }

    const txRecord: PaymentTransactionRecord = {
      id: `tx_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
      eventId: safeEventId,
      uid: safeUid,
      planId: payload.planId,
      amountVnd: Math.max(0, Math.round(payload.amountVnd || 0)),
      currency: 'VND',
      provider: payload.provider,
      status: txStatus,
      createdAt: new Date(nowMs).toISOString(),
    };

    tx.set(eventDocPath, {
      ...txRecord,
      eventType: payload.eventType,
      timestampMs: payload.timestampMs,
    });
    tx.set(subDocPath, nextSub);

    return { duplicate: false, subscription: nextSub, transaction: txRecord };
  });
}

export function assertTenantIsolation(params: {
  actorOrgId: string | null | undefined;
  resourceOrgId: string | null | undefined;
  isSuperAdmin?: boolean;
}): { allowed: boolean; error?: string } {
  if (params.isSuperAdmin) return { allowed: true };
  if (!params.resourceOrgId) return { allowed: true };
  if (!params.actorOrgId || params.actorOrgId !== params.resourceOrgId) {
    return {
      allowed: false,
      error: 'Từ chối truy cập chéo tổ chức (Multi-Tenant Isolation).',
    };
  }
  return { allowed: true };
}

export function validatePromotionCode(
  promo: PromotionCodeDefinition | null | undefined,
  baseAmountVnd: number,
  nowMs = Date.now()
): { valid: boolean; finalAmountVnd: number; extraTrialDays: number; reason?: string } {
  if (!promo || !promo.active) {
    return {
      valid: false,
      finalAmountVnd: baseAmountVnd,
      extraTrialDays: 0,
      reason: 'Mã ưu đãi không tồn tại hoặc đã tắt.',
    };
  }
  if (Date.parse(promo.expiresAt) < nowMs) {
    return {
      valid: false,
      finalAmountVnd: baseAmountVnd,
      extraTrialDays: 0,
      reason: 'Mã ưu đãi đã hết hạn.',
    };
  }
  if (promo.usedCount >= promo.maxRedemptions) {
    return {
      valid: false,
      finalAmountVnd: baseAmountVnd,
      extraTrialDays: 0,
      reason: 'Mã ưu đãi đã hết lượt sử dụng.',
    };
  }
  const discountPct = Math.max(0, Math.min(100, promo.discountPct));
  const finalAmountVnd = Math.max(0, Math.round(baseAmountVnd * (1 - discountPct / 100)));
  return {
    valid: true,
    finalAmountVnd,
    extraTrialDays: Math.max(0, Math.round(promo.extraTrialDays || 0)),
  };
}

export function calculateRealSaasMetrics(params: {
  subscriptions: SubscriptionRecord[];
  transactions: PaymentTransactionRecord[];
  totalUsers: number;
  totalAiCostUsd: number;
}) {
  const activePaidSubs = params.subscriptions.filter(
    (s) => s.planId !== 'free' && (s.status === 'active' || s.status === 'grace_period')
  );
  const canceledOrExpired = params.subscriptions.filter(
    (s) => s.planId !== 'free' && (s.status === 'canceled' || s.status === 'expired')
  );

  const mrrVnd = activePaidSubs.reduce(
    (sum, s) => sum + getPlanDefinition(s.planId).monthlyPriceVnd,
    0
  );
  const arrVnd = mrrVnd * 12;

  const totalEverPaid = activePaidSubs.length + canceledOrExpired.length;
  const churnRatePct =
    totalEverPaid > 0 ? Math.round((canceledOrExpired.length / totalEverPaid) * 1000) / 10 : 0;
  const conversionRatePct =
    params.totalUsers > 0
      ? Math.round((activePaidSubs.length / params.totalUsers) * 1000) / 10
      : 0;
  const aiCostPerActiveSubscriberUsd =
    activePaidSubs.length > 0
      ? Math.round((params.totalAiCostUsd / activePaidSubs.length) * 10000) / 10000
      : 0;

  return {
    mrrVnd,
    arrVnd,
    activeSubscribers: activePaidSubs.length,
    totalSucceededTransactions: params.transactions.filter((t) => t.status === 'succeeded').length,
    churnRatePct,
    conversionRatePct,
    aiCostPerActiveSubscriberUsd,
  };
}

export async function computeRealSaasMetrics(params: {
  totalUsers: number;
  totalAiCostUsd: number;
  store?: ServerStoreAdapter;
}) {
  const store = params.store ?? getActiveServerStore();
  const [subscriptions, transactions] = await Promise.all([
    listSubscriptionsFromStore(store),
    listPaymentEventsFromStore(store),
  ]);
  return calculateRealSaasMetrics({
    subscriptions,
    transactions,
    totalUsers: params.totalUsers,
    totalAiCostUsd: params.totalAiCostUsd,
  });
}
