import React from 'react';
import { Download, GraduationCap, Lock, LogIn, Users, type LucideIcon } from 'lucide-react';
import type { TeacherThemePreset } from '../../data/chineseData';
import { PWAInstallButton } from '../PWAInstallButton';
import { Avatar, ThemePicker } from './AppShell';

type Role = 'student' | 'teacher';

/**
 * Bảng Cài đặt ở góc phải thanh trên: tài khoản, bảng màu, vai trò, dữ liệu.
 * `lg-solid` giữ bảng đục hẳn: bảng nằm trong thanh kính, nếu trong suốt thì chữ
 * bị nền phía sau lộ qua.
 */
export function SettingsMenuPanel({
  displayName,
  subtitle,
  avatarName,
  isSignedIn,
  syncLabel,
  syncIcon: SyncIcon,
  isSyncing,
  themes,
  selectedThemeId,
  onSelectTheme,
  role,
  teacherLocked,
  onSwitchRole,
  onOpenAccount,
  onBackup,
  privacyLink,
}: {
  displayName: string;
  subtitle: string;
  avatarName: string;
  isSignedIn: boolean;
  syncLabel: string;
  syncIcon: LucideIcon;
  isSyncing: boolean;
  themes: TeacherThemePreset[];
  selectedThemeId: string;
  onSelectTheme: (theme: TeacherThemePreset) => void;
  role: Role;
  teacherLocked: boolean;
  onSwitchRole: (role: Role) => void;
  onOpenAccount: () => void;
  onBackup: () => void;
  privacyLink: React.ReactNode;
}) {
  const roleButton = (value: Role, label: string, icon: React.ReactNode, testId: string) => (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={role === value}
      onClick={() => onSwitchRole(value)}
      className={`lg-solid inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
        role === value ? 'bg-surface text-ink shadow-xs' : 'bg-transparent text-ink-muted hover:text-ink'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div
      data-testid="navbar-settings-dropdown"
      role="menu"
      aria-label="Cài đặt và tài khoản"
      className="lg-solid absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-96px)] overflow-y-auto rounded-2xl border border-border-strong bg-surface shadow-(--ds-shadow-overlay) z-50 animate-pop-in"
    >
      {/* 1. Tài khoản */}
      <div className="p-4 flex items-center gap-3">
        <Avatar name={avatarName} size={44} />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold text-ink truncate">{displayName}</div>
          <div className="text-xs text-ink-muted truncate">{subtitle}</div>
          <div data-testid="navbar-sync-status-badge" className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted">
            <SyncIcon className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="truncate">{syncLabel}</span>
          </div>
        </div>
      </div>
      <div className="px-4 pb-4">
        <button
          type="button"
          role="menuitem"
          onClick={onOpenAccount}
          className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl border border-border-strong text-sm font-medium text-ink hover:bg-surface-2 transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4 text-ink-muted" aria-hidden="true" />
          {isSignedIn ? 'Quản lý tài khoản' : 'Đăng nhập'}
        </button>
      </div>

      {/* 2. Bảng màu */}
      <section className="border-t border-border px-4 py-3.5" aria-labelledby="settings-theme-heading">
        <h3 id="settings-theme-heading" className="text-[13px] font-semibold text-ink mb-2">
          Bảng màu
        </h3>
        <ThemePicker
          themes={themes}
          selectedId={selectedThemeId}
          onSelect={onSelectTheme}
          testId="header-theme-switcher"
        />
      </section>

      {/* 3. Vai trò */}
      <section className="border-t border-border px-4 py-3.5" aria-labelledby="settings-role-heading">
        <h3 id="settings-role-heading" className="text-[13px] font-semibold text-ink mb-2">
          Vai trò
        </h3>
        <div className="lg-solid grid grid-cols-2 p-1 rounded-xl bg-surface-2" role="group" aria-label="Chuyển vai trò">
          {roleButton('student', 'Học viên', <Users className="w-4 h-4" aria-hidden="true" />, 'role-switch-student')}
          {roleButton(
            'teacher',
            'Giáo viên',
            teacherLocked ? (
              <Lock className="w-4 h-4" aria-hidden="true" />
            ) : (
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            ),
            'role-switch-teacher'
          )}
        </div>
      </section>

      {/* 4. Dữ liệu và ứng dụng */}
      <section className="border-t border-border px-2 py-2" aria-label="Dữ liệu và ứng dụng">
        <button
          type="button"
          role="menuitem"
          data-testid="navbar-full-backup-btn"
          onClick={onBackup}
          className="w-full flex items-center gap-2.5 px-2.5 min-h-10 rounded-lg hover:bg-surface-2 text-sm text-ink transition-colors cursor-pointer text-left"
        >
          <Download className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
          <span className="flex-1">Tải bản sao lưu dữ liệu</span>
          <span className="text-[11px] text-ink-subtle">.json</span>
        </button>
        <div className="px-0.5 pt-1 empty:hidden">
          <PWAInstallButton />
        </div>
      </section>

      <div className="px-4 py-2.5 border-t border-border flex items-center justify-between gap-2 text-xs text-ink-subtle">
        <span lang="zh-CN">汉萌羊 HSK</span>
        {privacyLink}
      </div>
    </div>
  );
}
