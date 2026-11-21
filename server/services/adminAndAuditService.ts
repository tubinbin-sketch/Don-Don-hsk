import crypto from 'node:crypto';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import type { VerifiedFirebaseUser } from '../middleware/authAndRateLimitMiddleware';
import {
  firebaseAdminApp,
  getActiveServerStore,
} from './storeAndGradingService';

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

/**
 * Roles that can be assigned/changed via Admin API endpoints.
 * `super_admin` and `admin` cannot be granted via runtime API — Super Admin is strictly
 * controlled via server environment variable `SUPER_ADMIN_EMAIL_ALLOWLIST`.
 */
export const ADMIN_ASSIGNABLE_ROLES = new Set<PlatformRole>(['student', 'teacher']);

export interface AdminAuthManagementAdapter {
  getUserCustomClaims(uid: string): Promise<Record<string, unknown>>;
  setCustomUserClaims(uid: string, claims: Record<string, unknown>): Promise<void>;
  updateUserDisabled(uid: string, disabled: boolean): Promise<void>;
  revokeRefreshTokens(uid: string): Promise<void>;
}

let customAdminAuthAdapterForTest: AdminAuthManagementAdapter | null = null;

export function setAdminAuthAdapterForTest(adapter: AdminAuthManagementAdapter | null): void {
  customAdminAuthAdapterForTest = adapter;
}

function getActiveAdminAuthAdapter(): AdminAuthManagementAdapter {
  if (customAdminAuthAdapterForTest) {
    return customAdminAuthAdapterForTest;
  }

  const store = getActiveServerStore() as ReturnType<typeof getActiveServerStore> & {
    docs?: Map<string, Record<string, any>>;
    claims?: Map<string, Record<string, any>>;
  };

  // When running with an in-memory test store (not the real Firestore adapter) and no explicit
  // mock auth adapter was injected, mirror claims into the test store without calling live GCP Auth.
  if (store.docs instanceof Map && store.claims instanceof Map) {
    const claimsMap = store.claims;
    return {
      async getUserCustomClaims(uid: string) {
        return { ...(claimsMap.get(uid) || {}) };
      },
      async setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
        const cleaned: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(claims)) {
          if (v !== null && v !== undefined) {
            cleaned[k] = v;
          }
        }
        claimsMap.set(uid, cleaned);
      },
      async updateUserDisabled() {
        // No-op for legacy in-memory tests that don't inspect Auth state
      },
      async revokeRefreshTokens() {
        // No-op for legacy in-memory tests that don't inspect Auth state
      },
    };
  }

  const adminAuth = getAdminAuth(firebaseAdminApp);
  return {
    async getUserCustomClaims(uid: string) {
      try {
        const userRecord = await adminAuth.getUser(uid);
        return { ...(userRecord.customClaims || {}) };
      } catch (err: any) {
        if (err?.code === 'auth/user-not-found') {
          return {};
        }
        throw err;
      }
    },
    async setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
      await adminAuth.setCustomUserClaims(uid, claims);
    },
    async updateUserDisabled(uid: string, disabled: boolean) {
      await adminAuth.updateUser(uid, { disabled });
    },
    async revokeRefreshTokens(uid: string) {
      await adminAuth.revokeRefreshTokens(uid);
    },
  };
}

/**
 * Disables or enables a Firebase Auth account and immediately revokes all refresh tokens
 * when locking the account so active sessions are rejected by `verifyIdToken(token, true)`.
 */
export async function setUserDisabledAndRevokeTokens(
  uid: string,
  disabled: boolean
): Promise<void> {
  const auth = getActiveAdminAuthAdapter();
  await auth.updateUserDisabled(uid, disabled);
  if (disabled) {
    await auth.revokeRefreshTokens(uid);
  }
}

/**
 * Grants the `role: 'teacher'` custom claim while preserving all other existing custom claims.
 */
export async function grantTeacherCustomClaimPreservingOthers(uid: string): Promise<void> {
  const auth = getActiveAdminAuthAdapter();
  const existing = await auth.getUserCustomClaims(uid);
  await auth.setCustomUserClaims(uid, { ...existing, role: 'teacher' });
}

/**
 * Clears the `role` custom claim (`role: null`) while preserving all other custom claims,
 * and revokes refresh tokens so the former teacher's existing ID token is immediately invalidated.
 */
export async function revokeTeacherCustomClaimAndTokens(uid: string): Promise<void> {
  const auth = getActiveAdminAuthAdapter();
  const existing = await auth.getUserCustomClaims(uid);
  await auth.setCustomUserClaims(uid, { ...existing, role: null });
  await auth.revokeRefreshTokens(uid);
}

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

/**
 * Strictly authorizes Super Admin exclusively via `SUPER_ADMIN_EMAIL_ALLOWLIST`
 * with verified non-anonymous Firebase identity. Custom claims alone NEVER grant Super Admin.
 */
export function isSuperAdminAuthorized(user: VerifiedFirebaseUser | null | undefined): boolean {
  if (!user || !user.uid) return false;
  if (user.signInProvider === 'anonymous') return false;
  if (user.emailVerified !== true) return false;

  const email = (user.email || '').trim().toLowerCase();
  if (!email) return false;
  const allowlist = getSuperAdminEmailAllowlist();
  return allowlist.includes(email);
}

export function isAdminOrSuperAdminAuthorized(user: VerifiedFirebaseUser | null | undefined): boolean {
  return isSuperAdminAuthorized(user);
}

export function resolveEffectivePlatformRole(user: VerifiedFirebaseUser): PlatformRole {
  if (isSuperAdminAuthorized(user)) return 'super_admin';
  if (user.role === 'teacher') return 'teacher';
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
