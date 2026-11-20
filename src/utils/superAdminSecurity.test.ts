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
import { verifyAuditLogIntegrity } from '../../server/services/adminAndAuditService';
import { resetAiGatewayStateForTest } from '../../server/services/aiGatewayService';

async function reqJson(
  server: http.Server,
  method: string,
  path: string,
  token?: string,
  body?: Record<string, unknown>
): Promise<{ status: number; body: any }> {
  const addr = server.address() as { port: number };
  const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

describe('Super Admin RBAC, Privilege Escalation & Audit Security (Prompt 08)', () => {
  let store: ReturnType<typeof createInMemoryServerStoreAdapter>;

  beforeEach(() => {
    store = createInMemoryServerStoreAdapter();
    setServerStoreAdapterForTest(store);
    resetAllRateLimitersForTest();
    resetAiGatewayStateForTest();
    setAppCheckVerifierForTest(null);
    process.env.SUPER_ADMIN_EMAIL_ALLOWLIST = 'root-admin@dondonhsk.vn';

    setFirebaseTokenVerifierForTest(async (token) => {
      if (token === 'super-admin-token') {
        return {
          uid: 'admin_root',
          email: 'root-admin@dondonhsk.vn',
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

  it('blocks unauthenticated, anonymous, student, teacher, and unverified-email requests with 401/403', async () => {
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const noAuth = await reqJson(server, 'GET', '/api/admin/overview');
      assert.equal(noAuth.status, 401);

      const anon = await reqJson(server, 'GET', '/api/admin/overview', 'anon-token');
      assert.equal(anon.status, 403);

      const student = await reqJson(server, 'GET', '/api/admin/overview', 'student-token');
      assert.equal(student.status, 403);

      const teacher = await reqJson(server, 'GET', '/api/admin/overview', 'teacher-token');
      assert.equal(teacher.status, 403);

      const unverified = await reqJson(server, 'GET', '/api/admin/overview', 'unverified-admin-token');
      assert.equal(unverified.status, 403);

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

      // 2. Super Admin cannot self-lock or self-demote
      const selfLock = await reqJson(
        server,
        'POST',
        '/api/admin/users/admin_root/status',
        'super-admin-token',
        { locked: true }
      );
      assert.equal(selfLock.status, 400);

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
});
