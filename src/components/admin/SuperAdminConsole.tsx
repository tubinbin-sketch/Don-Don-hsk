import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  FileClock,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Unlock,
  Users,
} from 'lucide-react';
import { AdminLayout } from '../layout/Layouts';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  Tabs,
  Toast,
  ToastViewport,
} from '../ui';
import { loadFirebase } from '../../firebaseClient';

interface AdminOverviewData {
  actor: { uid: string; email: string; role: string };
  metrics: {
    totalPlatformUsers: number;
    lockedUsers: number;
    totalTeachers: number;
    totalClasses: number;
    activeClasses: number;
    totalOrganizations: number;
    aiRequestsCount: number;
    aiErrorCount: number;
    aiEstimatedCostUsd: number;
  };
  aiProviders: Array<{
    id: 'gemini' | 'anthropic' | 'groq';
    configured: boolean;
    pausedByAdmin: boolean;
    consecutiveFailures: number;
    models: string[];
  }>;
  recentAuditLogs: Array<{
    id: string;
    timestamp: string;
    actorEmail: string;
    action: string;
    targetId: string;
    summary: string;
  }>;
}

interface AdminUserRow {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  locked: boolean;
  updatedAt: string | null;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const fb = await loadFirebase();
  const user = fb.auth?.currentUser;
  if (!user) throw new Error('UNAUTHENTICATED');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export function SuperAdminConsole({ onOpenLogin }: { onOpenLogin: () => void }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'ai' | 'audit'>('overview');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const [pendingAction, setPendingAction] = useState<
    | { kind: 'lock_user'; user: AdminUserRow; nextLocked: boolean }
    | { kind: 'toggle_provider'; provider: 'gemini' | 'anthropic' | 'groq'; nextPaused: boolean }
    | { kind: 'change_role'; user: AdminUserRow; nextRole: 'teacher' | 'student' }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setAccessDenied(false);
    try {
      const headers = await getBearerHeaders();
      const [ovRes, usersRes] = await Promise.all([
        fetch('/api/admin/overview', { headers }),
        fetch('/api/admin/users', { headers }),
      ]);
      if (ovRes.status === 401 || ovRes.status === 403) {
        setAccessDenied(true);
        setLoading(false);
        return;
      }
      if (!ovRes.ok) {
        const body = await ovRes.json().catch(() => ({}));
        throw new Error(body.error || 'Không thể tải dữ liệu quản trị.');
      }
      const ovJson = await ovRes.json();
      const usersJson = usersRes.ok ? await usersRes.json() : { users: [] };
      setOverview(ovJson);
      setUsers(Array.isArray(usersJson.users) ? usersJson.users : []);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHENTICATED') {
        setAccessDenied(true);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối bảng quản trị.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAdminData();
  }, [fetchAdminData]);

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setSubmitting(true);
    try {
      const headers = await getBearerHeaders();
      if (pendingAction.kind === 'lock_user') {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(pendingAction.user.uid)}/status`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ locked: pendingAction.nextLocked }),
        });
        if (!res.ok) throw new Error('Không thể cập nhật trạng thái tài khoản.');
        setToast({
          msg: pendingAction.nextLocked ? 'Đã khóa tài khoản người dùng.' : 'Đã mở khóa tài khoản.',
          tone: 'success',
        });
      } else if (pendingAction.kind === 'toggle_provider') {
        const res = await fetch(`/api/admin/ai-providers/${pendingAction.provider}/toggle`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ paused: pendingAction.nextPaused }),
        });
        if (!res.ok) throw new Error('Không thể thay đổi trạng thái AI provider.');
        setToast({
          msg: pendingAction.nextPaused
            ? `Đã tạm dừng ${pendingAction.provider}.`
            : `Đã kích hoạt lại ${pendingAction.provider}.`,
          tone: 'success',
        });
      } else if (pendingAction.kind === 'change_role') {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(pendingAction.user.uid)}/role`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ role: pendingAction.nextRole }),
        });
        if (!res.ok) throw new Error('Không thể cập nhật vai trò người dùng.');
        setToast({
          msg: `Đã chuyển vai trò sang ${pendingAction.nextRole}.`,
          tone: 'success',
        });
      }
      setPendingAction(null);
      await fetchAdminData();
    } catch (err) {
      setToast({
        msg: err instanceof Error ? err.message : 'Thao tác thất bại.',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (accessDenied) {
    return (
      <AdminLayout
        title="Bảng điều khiển Super Admin"
        description="Khu vực quản trị toàn nền tảng yêu cầu tài khoản Super Admin được máy chủ xác thực."
        breadcrumbs={[{ label: 'Tổng quan', to: '/' }, { label: 'Quản trị hệ thống' }]}
      >
        <EmptyState
          testId="super-admin-access-denied"
          icon={<ShieldAlert aria-hidden="true" />}
          title="Chưa được cấp quyền Super Admin"
          description="Quyền quản trị cấp cao chỉ được xác thực trên máy chủ qua biến môi trường SUPER_ADMIN_EMAIL_ALLOWLIST với tài khoản email đã xác minh."
          actionLabel="Đăng nhập tài khoản quản trị"
          onAction={onOpenLogin}
        />
      </AdminLayout>
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });

  return (
    <AdminLayout
      title="Quản trị Nền tảng Don Don HSK"
      description="Giám sát chỉ số thực, phân quyền giáo viên, kiểm soát nhà cung cấp AI và nhật ký kiểm toán bất biến."
      breadcrumbs={[{ label: 'Tổng quan', to: '/' }, { label: 'Super Admin' }]}
      actions={
        <Button variant="secondary" icon={RefreshCw} onClick={() => void fetchAdminData()} loading={loading}>
          Làm mới
        </Button>
      }
    >
      {errorMsg && (
        <ErrorState
          title="Không thể tải bảng quản trị"
          description={errorMsg}
          onRetry={() => void fetchAdminData()}
        />
      )}

      {loading && !overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-28" />
          ))}
        </div>
      ) : overview ? (
        <div className="space-y-5">
          <Tabs
            label="Các mục quản trị hệ thống"
            items={[
              { id: 'overview', label: 'Tổng quan', icon: Activity },
              { id: 'users', label: 'Người dùng & Giáo viên', icon: Users, count: users.length },
              { id: 'ai', label: 'Quản trị AI', icon: Bot },
              { id: 'audit', label: 'Nhật ký kiểm toán', icon: FileClock, count: overview.recentAuditLogs.length },
            ]}
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as typeof activeTab)}
          />

          {activeTab === 'overview' && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <p className="text-xs font-medium text-ink-muted">Tài khoản ghi nhận</p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                  {overview.metrics.totalPlatformUsers}
                </p>
                <p className="mt-1 text-xs text-ink-subtle">
                  Đã khóa: {overview.metrics.lockedUsers}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-medium text-ink-muted">Giáo viên &amp; Lớp học</p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                  {overview.metrics.totalTeachers} GV · {overview.metrics.totalClasses} lớp
                </p>
                <p className="mt-1 text-xs text-ink-subtle">
                  Đang hoạt động: {overview.metrics.activeClasses} lớp
                </p>
              </Card>
              <Card>
                <p className="text-xs font-medium text-ink-muted">Lượt gọi AI (phiên máy chủ)</p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                  {overview.metrics.aiRequestsCount}
                </p>
                <p className="mt-1 text-xs text-ink-subtle">
                  Lỗi: {overview.metrics.aiErrorCount}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-medium text-ink-muted">Ước tính chi phí AI</p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                  ${overview.metrics.aiEstimatedCostUsd.toFixed(4)}
                </p>
                <p className="mt-1 text-xs text-ink-subtle">
                  Tổ chức: {overview.metrics.totalOrganizations}
                </p>
              </Card>
            </div>
          )}

          {activeTab === 'users' && (
            <Card>
              <CardHeader
                title="Quản lý người dùng &amp; phân quyền"
                description="Mọi thay đổi vai trò hoặc khóa tài khoản đều yêu cầu xác nhận và ghi vào nhật ký kiểm toán bất biến."
              />
              <div className="mt-4 max-w-sm">
                <Input
                  label="Tìm kiếm người dùng"
                  placeholder="Tìm theo email, tên hoặc UID…"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                />
              </div>

              {filteredUsers.length === 0 ? (
                <p className="mt-6 text-sm text-ink-muted">
                  Chưa có bản ghi người dùng nào khớp với bộ lọc hiện tại.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border text-xs text-ink-subtle">
                      <tr>
                        <th className="py-2.5 pr-3">Người dùng</th>
                        <th className="py-2.5 pr-3">Vai trò</th>
                        <th className="py-2.5 pr-3">Trạng thái</th>
                        <th className="py-2.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredUsers.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-ink">{u.displayName}</p>
                            <p className="text-xs text-ink-muted">{u.email || u.uid}</p>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge tone={u.role === 'teacher' ? 'primary' : 'neutral'}>
                              {u.role}
                            </Badge>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge tone={u.locked ? 'danger' : 'success'}>
                              {u.locked ? 'Đã khóa' : 'Hoạt động'}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'change_role',
                                    user: u,
                                    nextRole: u.role === 'teacher' ? 'student' : 'teacher',
                                  })
                                }
                              >
                                {u.role === 'teacher' ? 'Hạ về Học viên' : 'Cấp Giáo viên'}
                              </Button>
                              <Button
                                size="sm"
                                variant={u.locked ? 'outline' : 'danger'}
                                icon={u.locked ? Unlock : Lock}
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'lock_user',
                                    user: u,
                                    nextLocked: !u.locked,
                                  })
                                }
                              >
                                {u.locked ? 'Mở khóa' : 'Khóa'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'ai' && (
            <div className="grid gap-4 md:grid-cols-3">
              {overview.aiProviders.map((provider) => (
                <Card key={provider.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold uppercase text-ink">{provider.id}</h3>
                      <p className="text-xs text-ink-muted mt-0.5">
                        {provider.configured ? 'Đã cấu hình key trên máy chủ' : 'Chưa cấu hình biến môi trường'}
                      </p>
                    </div>
                    <Badge tone={provider.pausedByAdmin ? 'warning' : provider.configured ? 'success' : 'neutral'}>
                      {provider.pausedByAdmin ? 'Đang tạm dừng' : provider.configured ? 'Sẵn sàng' : 'Tắt'}
                    </Badge>
                  </div>
                  <p className="mt-3 text-xs text-ink-subtle">
                    Chuỗi model: <span className="font-mono text-ink">{provider.models.join(' → ')}</span>
                  </p>
                  <p className="mt-1 text-xs text-ink-subtle">
                    Lỗi liên tiếp: <span className="font-bold tabular-nums text-ink">{provider.consecutiveFailures}</span>
                  </p>
                  <div className="mt-4">
                    <Button
                      size="sm"
                      className="w-full"
                      variant={provider.pausedByAdmin ? 'primary' : 'outline'}
                      icon={provider.pausedByAdmin ? PlayCircle : PauseCircle}
                      onClick={() =>
                        setPendingAction({
                          kind: 'toggle_provider',
                          provider: provider.id,
                          nextPaused: !provider.pausedByAdmin,
                        })
                      }
                    >
                      {provider.pausedByAdmin ? 'Kích hoạt lại provider' : 'Tạm dừng khẩn cấp'}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {activeTab === 'audit' && (
            <Card>
              <CardHeader
                title="Nhật ký kiểm toán bất biến (Append-only)"
                description="Mọi hành động quản trị đều được gắn mã băm SHA-256 toàn vẹn và không thể chỉnh sửa hay xóa."
              />
              {overview.recentAuditLogs.length === 0 ? (
                <p className="mt-4 text-sm text-ink-muted">Chưa ghi nhận thao tác quản trị nào.</p>
              ) : (
                <ul className="mt-4 divide-y divide-border text-sm">
                  {overview.recentAuditLogs.map((log) => (
                    <li key={log.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-semibold text-ink">{log.summary}</p>
                        <p className="text-xs text-ink-muted">
                          Bởi {log.actorEmail || 'Super Admin'} · Hành động: {log.action}
                        </p>
                      </div>
                      <time className="text-xs tabular-nums text-ink-subtle">
                        {new Date(log.timestamp).toLocaleString('vi-VN')}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={() => void executeConfirmedAction()}
        loading={submitting}
        title="Xác nhận thao tác quản trị"
        description={
          pendingAction?.kind === 'lock_user'
            ? `Bạn chắc chắn muốn ${pendingAction.nextLocked ? 'khóa' : 'mở khóa'} tài khoản ${pendingAction.user.email || pendingAction.user.uid}? Thao tác này sẽ được lưu vào nhật ký kiểm toán.`
            : pendingAction?.kind === 'toggle_provider'
            ? `Bạn chắc chắn muốn ${pendingAction.nextPaused ? 'tạm dừng' : 'kích hoạt lại'} nhà cung cấp AI "${pendingAction.provider}" trên toàn hệ thống?`
            : pendingAction?.kind === 'change_role'
            ? `Chuyển vai trò tài khoản ${pendingAction.user.email || pendingAction.user.uid} sang "${pendingAction.nextRole}"?`
            : ''
        }
        confirmLabel="Xác nhận thực hiện"
        tone="danger"
      />

      {toast && (
        <ToastViewport>
          <Toast message={toast.msg} tone={toast.tone} onDismiss={() => setToast(null)} />
        </ToastViewport>
      )}
    </AdminLayout>
  );
}
