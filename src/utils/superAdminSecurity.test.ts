import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../../server';
import {
  createInMemoryServerStoreAdapter,
  setServerStoreAdapterForTest,
} from '../../server/services/storeAndGradingService';
import {
  resetAllRateLimitersForTest,
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';
import {
  setAdminAuthAdapterForTest,
  verifyAuditLogIntegrity,
} from '../../server/services/adminAndAuditService';
import { isTeacherUserAuthorized } from '../../server/middleware/authAndRateLimitMiddleware';
import { resetAiGatewayStateForTest } from '../../server/services/aiGatewayService';

async function reqJson(
  server: http.Server,
  method: string,
  path: string,
  token?: string,
  body?: Record<string, unknown>
): Promise<{ status: number; body: any; headers: Headers }> {
  const addr = server.address() as { port: number };
  const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})), headers: res.headers };
}

describe('Super Admin RBAC, Privilege Escalation & Audit Security (Prompt 08 + Hardening)', () => {
  let store: ReturnType<typeof createInMemoryServerStoreAdapter>;

  beforeEach(() => {
    store = createInMemoryServerStoreAdapter();
    setServerStoreAdapterForTest(store);
    setAdminAuthAdapterForTest(null);
    resetAllRateLimitersForTest();
    resetAiGatewayStateForTest();
    setAppCheckVerifierForTest(null);
    process.env.SUPER_ADMIN_EMAIL_ALLOWLIST = 'root-admin@dondonhsk.vn';
    process.env.TEACHER_EMAIL_ALLOWLIST = '';

    setFirebaseTokenVerifierForTest(async (token) => {
      if (token === 'super-admin-token') {
        return {
          uid: 'admin_root',
          email: 'root-admin@dondonhsk.vn',
          emailVerified: true,
          role: 'super_admin',
        };
      }
      if (token === 'forged-claim-super-admin-token') {
        return {
          uid: 'attacker_claim',
          email: 'attacker@example.com',
          emailVerified: true,
          role: 'super_admin',
        };
      }
      if (token === 'unverified-admin-token') {
        return {
          uid: 'admin_fake',
          email: 'root-admin@dondonhsk.vn',
          emailVerified: false,
          role: 'super_admin',
        };
      }
      if (token === 'teacher-token') {
        return {
          uid: 'teacher_1',
          email: 'teacher@dondonhsk.vn',
          emailVerified: true,
          role: 'teacher',
        };
      }
      if (token === 'student-token') {
        return {
          uid: 'student_1',
          email: 'student@example.com',
          emailVerified: true,
          role: 'student',
        };
      }
      if (token === 'anon-token') {
        return {
          uid: 'anon_1',
          signInProvider: 'anonymous',
          emailVerified: false,
        };
      }
      throw new Error('Invalid token');
    });
  });

  it('blocks unauthenticated, anonymous, student, teacher, forged super_admin claim, and unverified-email requests with 401/403', async () => {
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const noAuth = await reqJson(server, 'GET', '/api/admin/overview');
      assert.equal(noAuth.status, 401);
      assert.ok(noAuth.headers.get('x-request-id'));

      const anon = await reqJson(server, 'GET', '/api/admin/overview', 'anon-token');
      assert.equal(anon.status, 403);

      const student = await reqJson(server, 'GET', '/api/admin/overview', 'student-token');
      assert.equal(student.status, 403);

      const teacher = await reqJson(server, 'GET', '/api/admin/overview', 'teacher-token');
      assert.equal(teacher.status, 403);

      const unverified = await reqJson(server, 'GET', '/api/admin/overview', 'unverified-admin-token');
      assert.equal(unverified.status, 403);

      // Forged/stale custom claim `role: 'super_admin'` NOT in SUPER_ADMIN_EMAIL_ALLOWLIST -> MUST be 403
      const forgedClaim = await reqJson(
        server,
        'GET',
        '/api/admin/overview',
        'forged-claim-super-admin-token'
      );
      assert.equal(forgedClaim.status, 403);

      // Student attempting self privilege escalation -> 403
      const escalate = await reqJson(
        server,
        'POST',
        '/api/admin/users/student_1/role',
        'student-token',
        { role: 'super_admin' }
      );
      assert.equal(escalate.status, 403);
    } finally {
      server.close();
      setFirebaseTokenVerifierForTest(null);
    }
  });

  it('allows verified Super Admin to manage roles, pause AI provider, record immutable audit logs, and NEVER leaks API keys', async () => {
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const prevGeminiKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'AIzaSyTestSecretKeyShouldNeverAppearInAdminResponse12345';

    try {
      // 1. Overview & AI status must never expose raw API keys
      const overview = await reqJson(server, 'GET', '/api/admin/overview', 'super-admin-token');
      assert.equal(overview.status, 200);
      assert.ok(!JSON.stringify(overview.body).includes('AIzaSyTestSecretKey'));

      const aiStatus = await reqJson(server, 'GET', '/api/admin/ai-status', 'super-admin-token');
      assert.equal(aiStatus.status, 200);
      assert.ok(!JSON.stringify(aiStatus.body).includes('AIzaSyTestSecretKey'));

      // 2. Super Admin cannot self-lock, self-demote, or promote anyone to admin/super_admin via API
      const selfLock = await reqJson(
        server,
        'POST',
        '/api/admin/users/admin_root/status',
        'super-admin-token',
        { locked: true }
      );
      assert.equal(selfLock.status, 400);

      const promoteSuperAdmin = await reqJson(
        server,
        'POST',
        '/api/admin/users/student_1/role',
        'super-admin-token',
        { role: 'super_admin' }
      );
      assert.equal(promoteSuperAdmin.status, 400);

      const promoteAdmin = await reqJson(
        server,
        'POST',
        '/api/admin/users/student_1/role',
        'super-admin-token',
        { role: 'admin' }
      );
      assert.equal(promoteAdmin.status, 400);

      // 3. Approve teacher + pause AI provider -> creates immutable audit logs with valid SHA-256 hash
      const approveRes = await reqJson(
        server,
        'POST',
        '/api/admin/teachers/approve',
        'super-admin-token',
        { uid: 'new_teacher_1', email: 'newteacher@dondonhsk.vn', displayName: 'Cô Mai' }
      );
      assert.equal(approveRes.status, 200);

      const pauseRes = await reqJson(
        server,
        'POST',
        '/api/admin/ai-providers/groq/toggle',
        'super-admin-token',
        { paused: true }
      );
      assert.equal(pauseRes.status, 200);
      assert.equal(pauseRes.body.paused, true);

      const logsRes = await reqJson(server, 'GET', '/api/admin/audit-logs', 'super-admin-token');
      assert.equal(logsRes.status, 200);
      assert.ok(logsRes.body.logs.length >= 2);
      for (const entry of logsRes.body.logs) {
        assert.equal(verifyAuditLogIntegrity(entry), true);
      }
    } finally {
      if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGeminiKey;
      server.close();
      setFirebaseTokenVerifierForTest(null);
    }
  });

  it('enforces real Auth disable+revoke on lock, preserves other custom claims on teacher revoke, and honors Super-Admin teacher approval', async () => {
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    const authState = {
      disabledCalls: [] as Array<{ uid: string; disabled: boolean }>,
      revokedUids: [] as string[],
      claims: new Map<string, Record<string, unknown>>([
        ['teacher_lifecycle_1', { orgId: 'org_hanu_1', planTier: 'teacher' }],
      ]),
    };

    setAdminAuthAdapterForTest({
      async getUserCustomClaims(uid) {
        return { ...(authState.claims.get(uid) || {}) };
      },
      async setCustomUserClaims(uid, claims) {
        authState.claims.set(uid, { ...claims });
      },
      async updateUserDisabled(uid, disabled) {
        authState.disabledCalls.push({ uid, disabled });
      },
      async revokeRefreshTokens(uid) {
        authState.revokedUids.push(uid);
      },
    });

    try {
      // 1. Lock user -> calls updateUser(disabled: true) AND revokeRefreshTokens
      const lockRes = await reqJson(
        server,
        'POST',
        '/api/admin/users/student_1/status',
        'super-admin-token',
        { locked: true, reason: 'Vi phạm quy định lớp học' }
      );
      assert.equal(lockRes.status, 200);
      assert.deepEqual(authState.disabledCalls[0], { uid: 'student_1', disabled: true });
      assert.ok(authState.revokedUids.includes('student_1'));

      // 2. Unlock user -> calls updateUser(disabled: false) without extra revocation
      const prevRevokeCount = authState.revokedUids.length;
      const unlockRes = await reqJson(
        server,
        'POST',
        '/api/admin/users/student_1/status',
        'super-admin-token',
        { locked: false }
      );
      assert.equal(unlockRes.status, 200);
      assert.deepEqual(authState.disabledCalls[1], { uid: 'student_1', disabled: false });
      assert.equal(authState.revokedUids.length, prevRevokeCount);

      // 3. Approve teacher NOT in TEACHER_EMAIL_ALLOWLIST -> preserves existing claims & grants teacher access
      const approveRes = await reqJson(
        server,
        'POST',
        '/api/admin/teachers/approve',
        'super-admin-token',
        { uid: 'teacher_lifecycle_1', email: 'approved-by-admin@school.edu.vn', displayName: 'Thầy Minh' }
      );
      assert.equal(approveRes.status, 200);
      assert.deepEqual(authState.claims.get('teacher_lifecycle_1'), {
        orgId: 'org_hanu_1',
        planTier: 'teacher',
        role: 'teacher',
      });

      const authorizedAfterApprove = await isTeacherUserAuthorized({
        uid: 'teacher_lifecycle_1',
        email: 'approved-by-admin@school.edu.vn',
        emailVerified: true,
        role: 'teacher',
      });
      assert.equal(authorizedAfterApprove, true);

      // Unverified email MUST still be rejected even if approved in Firestore
      const unverifiedTeacher = await isTeacherUserAuthorized({
        uid: 'teacher_lifecycle_1',
        email: 'approved-by-admin@school.edu.vn',
        emailVerified: false,
        role: 'teacher',
      });
      assert.equal(unverifiedTeacher, false);

      // 4. Revoke teacher -> clears role: null while preserving orgId/planTier + revokes refresh tokens + blocks access
      const revokeRes = await reqJson(
        server,
        'POST',
        '/api/admin/teachers/revoke',
        'super-admin-token',
        { uid: 'teacher_lifecycle_1' }
      );
      assert.equal(revokeRes.status, 200);
      assert.deepEqual(authState.claims.get('teacher_lifecycle_1'), {
        orgId: 'org_hanu_1',
        planTier: 'teacher',
        role: null,
      });
      assert.ok(authState.revokedUids.includes('teacher_lifecycle_1'));

      const authorizedAfterRevoke = await isTeacherUserAuthorized({
        uid: 'teacher_lifecycle_1',
        email: 'approved-by-admin@school.edu.vn',
        emailVerified: true,
        role: 'teacher',
      });
      assert.equal(authorizedAfterRevoke, false);
    } finally {
      server.close();
      setAdminAuthAdapterForTest(null);
      setFirebaseTokenVerifierForTest(null);
    }
  });
});
