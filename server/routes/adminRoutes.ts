import { Express, Request, Response } from 'express';
import {
  authenticateBearerRequest,
  type VerifiedFirebaseUser,
} from '../middleware/authAndRateLimitMiddleware';
import { getActiveServerStore, sanitizeForLog } from '../services/storeAndGradingService';
import {
  getAiGatewayMetricsAsync,
  setAiProviderPausedByAdmin,
  type GatewayProviderId,
} from '../services/aiGatewayService';
import {
  ADMIN_ASSIGNABLE_ROLES,
  appendImmutableAuditLog,
  grantTeacherCustomClaimPreservingOthers,
  isSuperAdminAuthorized,
  listImmutableAuditLogs,
  revokeTeacherCustomClaimAndTokens,
  setUserDisabledAndRevokeTokens,
  type PlatformRole,
} from '../services/adminAndAuditService';

async function requireSuperAdmin(req: Request, res: Response): Promise<VerifiedFirebaseUser | null> {
  const user = await authenticateBearerRequest(req, res);
  if (!user) return null;
  if (!isSuperAdminAuthorized(user)) {
    res.status(403).json({
      error: 'Từ chối truy cập: khu vực này chỉ dành cho Super Admin đã được máy chủ xác thực.',
    });
    return null;
  }
  return user;
}

const SAFE_DOC_ID = /^[A-Za-z0-9_-]{1,128}$/;
const SAFE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function registerAdminRoutes(app: Express): void {
  app.get('/api/admin/overview', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    try {
      const store = getActiveServerStore();
      const [users, teachers, classes, organizations, auditLogs] = await Promise.all([
        store.listCollection('platformUsers'),
        store.listCollection('teachers'),
        store.listCollection('classes'),
        store.listCollection('organizations'),
        listImmutableAuditLogs(15),
      ]);

      const aiMetrics = await getAiGatewayMetricsAsync();

      res.status(200).json({
        ok: true,
        actor: {
          uid: admin.uid,
          email: admin.email || '',
          role: 'super_admin',
        },
        metrics: {
          totalPlatformUsers: users.length,
          lockedUsers: users.filter((u) => u.data?.locked === true).length,
          totalTeachers: teachers.length,
          totalClasses: classes.length,
          activeClasses: classes.filter((c) => c.data?.status !== 'archived').length,
          totalOrganizations: organizations.length,
          aiRequestsCount: aiMetrics.totals.totalRequests,
          aiErrorCount: aiMetrics.totals.errorRequests,
          aiEstimatedCostUsd: aiMetrics.totals.totalEstimatedCostUsd,
        },
        aiProviders: aiMetrics.providers,
        recentAuditLogs: auditLogs,
      });
    } catch (error) {
      console.error('[admin] overview error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tải số liệu tổng quan quản trị.' });
    }
  });

  app.get('/api/admin/users', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    try {
      const store = getActiveServerStore();
      const [users, teachers] = await Promise.all([
        store.listCollection('platformUsers'),
        store.listCollection('teachers'),
      ]);

      const merged = new Map<string, Record<string, unknown>>();
      for (const u of users) {
        merged.set(u.id, {
          uid: u.id,
          email: u.data?.email || '',
          displayName: u.data?.displayName || 'Người dùng',
          role: u.data?.role || 'student',
          locked: Boolean(u.data?.locked),
          updatedAt: u.data?.updatedAt || null,
        });
      }
      for (const t of teachers) {
        const prev = merged.get(t.id) || {};
        merged.set(t.id, {
          ...prev,
          uid: t.id,
          email: t.data?.email || prev.email || '',
          displayName: t.data?.displayName || prev.displayName || 'Giáo viên',
          role: t.data?.role || 'teacher',
          locked: Boolean(prev.locked),
          updatedAt: t.data?.updatedAt || prev.updatedAt || null,
        });
      }

      const query = String(req.query.q || '').trim().toLowerCase();
      const roleFilter = String(req.query.role || '').trim().toLowerCase();
      const list = Array.from(merged.values()).filter((item) => {
        if (roleFilter && roleFilter !== 'all' && item.role !== roleFilter) return false;
        if (!query) return true;
        return (
          String(item.email || '').toLowerCase().includes(query) ||
          String(item.displayName || '').toLowerCase().includes(query) ||
          String(item.uid || '').toLowerCase().includes(query)
        );
      });

      res.status(200).json({ ok: true, users: list });
    } catch (error) {
      console.error('[admin] list users error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tải danh sách người dùng.' });
    }
  });

  app.post('/api/admin/users/:uid/status', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const targetUid = String(req.params.uid || '').trim();
    const locked = Boolean(req.body?.locked);
    const reason = String(req.body?.reason || '').trim().slice(0, 200);

    if (!SAFE_DOC_ID.test(targetUid)) {
      res.status(400).json({ error: 'Mã người dùng không hợp lệ.' });
      return;
    }
    if (targetUid === admin.uid && locked) {
      res.status(400).json({ error: 'Không thể tự khóa tài khoản Super Admin đang thao tác.' });
      return;
    }

    try {
      await setUserDisabledAndRevokeTokens(targetUid, locked);
      const store = getActiveServerStore();
      const nowIso = new Date().toISOString();
      await store.setDoc(
        `platformUsers/${targetUid}`,
        {
          uid: targetUid,
          locked,
          lockReason: locked ? reason : null,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      const audit = await appendImmutableAuditLog({
        actor: admin,
        action: 'user_status_changed',
        targetId: targetUid,
        summary: locked
          ? `Đã khóa tài khoản ${targetUid} và thu hồi phiên đăng nhập${reason ? ` (${reason})` : ''}`
          : `Đã mở khóa tài khoản ${targetUid}`,
        metadata: { locked },
      });

      res.status(200).json({ ok: true, uid: targetUid, locked, auditId: audit.id });
    } catch (error) {
      console.error('[admin] user status error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể cập nhật trạng thái tài khoản.' });
    }
  });

  app.post('/api/admin/users/:uid/role', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const targetUid = String(req.params.uid || '').trim();
    const nextRole = String(req.body?.role || '').trim() as PlatformRole;

    if (!SAFE_DOC_ID.test(targetUid) || !ADMIN_ASSIGNABLE_ROLES.has(nextRole)) {
      res.status(400).json({
        error: 'Vai trò yêu cầu không hợp lệ. Chỉ cho phép chuyển đổi giữa "student" và "teacher".',
      });
      return;
    }
    if (targetUid === admin.uid) {
      res.status(400).json({ error: 'Không thể tự thay đổi vai trò tài khoản Super Admin hiện tại.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const nowIso = new Date().toISOString();
      const adminEmail = (admin.email || '').trim().toLowerCase();
      await store.setDoc(
        `platformUsers/${targetUid}`,
        {
          uid: targetUid,
          role: nextRole,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      if (nextRole === 'teacher') {
        await grantTeacherCustomClaimPreservingOthers(targetUid);
        await store.setDoc(
          `teachers/${targetUid}`,
          {
            uid: targetUid,
            role: 'teacher',
            approvedBy: admin.uid,
            approvedByEmail: adminEmail,
            revokedBy: null,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      } else if (nextRole === 'student') {
        await revokeTeacherCustomClaimAndTokens(targetUid);
        await store.setDoc(
          `teachers/${targetUid}`,
          {
            uid: targetUid,
            role: 'revoked',
            approvedBy: null,
            approvedByEmail: null,
            revokedBy: admin.uid,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }

      const audit = await appendImmutableAuditLog({
        actor: admin,
        action: 'role_changed',
        targetId: targetUid,
        summary: `Chuyển vai trò tài khoản ${targetUid} thành "${nextRole}"`,
        metadata: { role: nextRole },
      });

      res.status(200).json({ ok: true, uid: targetUid, role: nextRole, auditId: audit.id });
    } catch (error) {
      console.error('[admin] role update error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể cập nhật vai trò người dùng.' });
    }
  });

  app.post('/api/admin/teachers/approve', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const uid = String(req.body?.uid || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const displayName = String(req.body?.displayName || 'Giáo viên DonDon').trim().slice(0, 120);
    if (!SAFE_DOC_ID.test(uid)) {
      res.status(400).json({ error: 'UID giáo viên cần duyệt không hợp lệ.' });
      return;
    }
    if (email && !SAFE_EMAIL.test(email)) {
      res.status(400).json({ error: 'Email giáo viên không hợp lệ.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const nowIso = new Date().toISOString();
      const adminEmail = (admin.email || '').trim().toLowerCase();
      await grantTeacherCustomClaimPreservingOthers(uid);
      await store.setDoc(
        `teachers/${uid}`,
        {
          uid,
          email,
          displayName,
          role: 'teacher',
          approvedBy: admin.uid,
          approvedByEmail: adminEmail,
          revokedBy: null,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      await store.setDoc(
        `platformUsers/${uid}`,
        { uid, email, displayName, role: 'teacher', updatedAt: nowIso },
        { merge: true }
      );

      const audit = await appendImmutableAuditLog({
        actor: admin,
        action: 'teacher_approved',
        targetId: uid,
        summary: `Cấp quyền giáo viên cho ${email || uid}`,
      });
      res.status(200).json({ ok: true, uid, role: 'teacher', auditId: audit.id });
    } catch (error) {
      console.error('[admin] approve teacher error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể duyệt quyền giáo viên.' });
    }
  });

  app.post('/api/admin/teachers/revoke', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const uid = String(req.body?.uid || '').trim();
    if (!SAFE_DOC_ID.test(uid)) {
      res.status(400).json({ error: 'UID giáo viên cần thu hồi không hợp lệ.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const nowIso = new Date().toISOString();
      await revokeTeacherCustomClaimAndTokens(uid);
      await store.setDoc(
        `teachers/${uid}`,
        {
          uid,
          role: 'revoked',
          approvedBy: null,
          approvedByEmail: null,
          revokedBy: admin.uid,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      await store.setDoc(
        `platformUsers/${uid}`,
        { uid, role: 'student', updatedAt: nowIso },
        { merge: true }
      );

      const audit = await appendImmutableAuditLog({
        actor: admin,
        action: 'teacher_revoked',
        targetId: uid,
        summary: `Thu hồi quyền giáo viên và vô hiệu hóa phiên của ${uid}`,
      });
      res.status(200).json({ ok: true, uid, role: 'student', auditId: audit.id });
    } catch (error) {
      console.error('[admin] revoke teacher error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể thu hồi quyền giáo viên.' });
    }
  });

  app.get('/api/admin/ai-status', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    res.status(200).json({
      ok: true,
      ...(await getAiGatewayMetricsAsync()),
    });
  });

  app.post('/api/admin/ai-providers/:provider/toggle', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const provider = String(req.params.provider || '').trim() as GatewayProviderId;
    if (provider !== 'gemini' && provider !== 'anthropic' && provider !== 'groq') {
      res.status(400).json({ error: 'Nhà cung cấp AI không hợp lệ.' });
      return;
    }
    const paused = Boolean(req.body?.paused);
    await setAiProviderPausedByAdmin(provider, paused);

    const audit = await appendImmutableAuditLog({
      actor: admin,
      action: 'ai_provider_toggled',
      targetId: provider,
      summary: paused ? `Tạm dừng AI provider ${provider}` : `Kích hoạt lại AI provider ${provider}`,
      metadata: { paused },
    });

    res.status(200).json({
      ok: true,
      provider,
      paused,
      auditId: audit.id,
    });
  });

  app.get('/api/admin/audit-logs', async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    try {
      const limit = Number(req.query.limit) || 50;
      const logs = await listImmutableAuditLogs(limit);
      res.status(200).json({ ok: true, logs });
    } catch (error) {
      console.error('[admin] audit logs error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tải nhật ký kiểm toán.' });
    }
  });
}
