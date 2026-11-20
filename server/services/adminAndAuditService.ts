import crypto from 'node:crypto';
import type { VerifiedFirebaseUser } from '../middleware/authAndRateLimitMiddleware';
import { getActiveServerStore } from './storeAndGradingService';

export type PlatformRole =
  | 'super_admin'
  | 'admin'
  | 'teacher'
  | 'student'
  | 'org_owner'
  | 'org_staff';

export const ALLOWED_PLATFORM_ROLES = new Set<PlatformRole>([
  'super_admin',
  'admin',
  'teacher',
  'student',
  'org_owner',
  'org_staff',
]);

export interface ImmutableAuditLogEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorEmail: string;
  actorRole: PlatformRole;
  action:
    | 'role_changed'
    | 'user_status_changed'
    | 'teacher_approved'
    | 'teacher_revoked'
    | 'ai_provider_toggled'
    | 'content_moderated'
    | 'plan_updated';
  targetId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
  integrityHash: string;
}

const AUDIT_LOG_COLLECTION = 'adminAuditLogs';

export function getSuperAdminEmailAllowlist(): string[] {
  return (process.env.SUPER_ADMIN_EMAIL_ALLOWLIST || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isSuperAdminAuthorized(user: VerifiedFirebaseUser | null | undefined): boolean {
  if (!user || !user.uid) return false;
  if (user.signInProvider === 'anonymous') return false;
  if (user.emailVerified !== true) return false;

  if (user.role === 'super_admin') return true;

  const email = (user.email || '').trim().toLowerCase();
  if (!email) return false;
  const allowlist = getSuperAdminEmailAllowlist();
  return allowlist.includes(email);
}

export function isAdminOrSuperAdminAuthorized(user: VerifiedFirebaseUser | null | undefined): boolean {
  if (!user || !user.uid) return false;
  if (isSuperAdminAuthorized(user)) return true;
  return user.emailVerified === true && user.role === 'admin';
}

export function resolveEffectivePlatformRole(user: VerifiedFirebaseUser): PlatformRole {
  if (isSuperAdminAuthorized(user)) return 'super_admin';
  if (user.role && ALLOWED_PLATFORM_ROLES.has(user.role as PlatformRole)) {
    return user.role as PlatformRole;
  }
  return 'student';
}

function computeAuditIntegrityHash(payload: Omit<ImmutableAuditLogEntry, 'integrityHash'>): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 32);
}

export async function appendImmutableAuditLog(params: {
  actor: VerifiedFirebaseUser;
  action: ImmutableAuditLogEntry['action'];
  targetId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
}): Promise<ImmutableAuditLogEntry> {
  const store = getActiveServerStore();
  const id = `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const base: Omit<ImmutableAuditLogEntry, 'integrityHash'> = {
    id,
    timestamp: new Date().toISOString(),
    actorUid: params.actor.uid,
    actorEmail: (params.actor.email || '').toLowerCase(),
    actorRole: resolveEffectivePlatformRole(params.actor),
    action: params.action,
    targetId: params.targetId.slice(0, 120),
    summary: params.summary.slice(0, 300),
    metadata: params.metadata,
  };
  const entry: ImmutableAuditLogEntry = {
    ...base,
    integrityHash: computeAuditIntegrityHash(base),
  };
  await store.setDoc(`${AUDIT_LOG_COLLECTION}/${id}`, entry);
  return entry;
}

export async function listImmutableAuditLogs(limit = 50): Promise<ImmutableAuditLogEntry[]> {
  const store = getActiveServerStore();
  const docs = await store.listCollection(AUDIT_LOG_COLLECTION);
  return docs
    .map((d) => d.data as ImmutableAuditLogEntry)
    .filter((item) => Boolean(item && item.id))
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, Math.max(1, Math.min(200, limit)));
}

export function verifyAuditLogIntegrity(entry: ImmutableAuditLogEntry): boolean {
  const { integrityHash, ...rest } = entry;
  return computeAuditIntegrityHash(rest) === integrityHash;
}
