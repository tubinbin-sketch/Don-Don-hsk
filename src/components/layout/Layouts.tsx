import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, ShieldCheck, X } from 'lucide-react';
import { SheepLogo } from '../brand/SheepLogo';
import { Breadcrumbs, type BreadcrumbItem } from '../ui/Breadcrumbs';
import { cx } from '../ui/cx';

export interface PublicLayoutProps {
  children: React.ReactNode;
  onStartLearning?: () => void;
  onOpenLogin?: () => void;
  isSignedIn?: boolean;
  className?: string;
}

/**
 * PublicLayout: dùng cho Landing Page (/gioi-thieu), Bảng giá (/bang-gia),
 * Hướng dẫn (/huong-dan), Điều khoản (/dieu-khoan), Quyền riêng tư (/chinh-sach-rieng-tu).
 * Tuân thủ 3-zone Top Bar Contract: Thương hiệu trái · Điều hướng giữa · 1 CTA chính phải.
 */
const PUBLIC_NAV_LINKS = [
  { to: '/gioi-thieu', label: 'Giới thiệu' },
  { to: '/tu-dien', label: 'Từ điển HSK' },
  { to: '/tu-dien?dich=', label: 'Dịch câu' },
  { to: '/bang-gia', label: 'Gói học' },
  { to: '/huong-dan', label: 'Hướng dẫn' },
];

export function PublicLayout({
  children,
  onStartLearning,
  onOpenLogin,
  isSignedIn = false,
  className,
}: PublicLayoutProps) {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event: Event) => {
      if (!headerRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuToggle.current?.focus();
    };
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', escape);
    };
  }, [menuOpen]);
  const isCurrentPublicLink = (to: string) => {
    const [pathname, query] = to.split('?');
    if (location.pathname !== pathname) return false;
    const searchParams = new URLSearchParams(location.search);
    if (!query) return !searchParams.has('dich');
    if (query === 'dich=') return searchParams.has('dich');
    return searchParams.toString() === query;
  };

  const loginLabel = isSignedIn ? 'Vào bảng học tập' : 'Đăng nhập';
  const login = onOpenLogin ? (
    <button type="button" onClick={() => { setMenuOpen(false); onOpenLogin(); }}>{loginLabel}</button>
  ) : <Link to={isSignedIn ? '/' : '/dang-nhap'}>{loginLabel}</Link>;
  const startLabel = <>Bắt đầu học <ArrowRight size={16} aria-hidden="true" /></>;
  const links = PUBLIC_NAV_LINKS.map(({ to, label }) => (
    <Link key={to} to={to} aria-current={isCurrentPublicLink(to) ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
      {label}
    </Link>
  ));

  return (
    <div className={cx('min-h-dvh flex flex-col bg-canvas text-ink', className)}>
      <a href="#public-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 rounded-lg bg-surface px-4 py-2 text-ink">
        Chuyển đến nội dung chính
      </a>
      <header className="public-header" ref={headerRef}>
        <div className="public-header-row mx-auto max-w-6xl px-4 sm:px-6">
          <Link to="/gioi-thieu" className="public-brand" aria-label="DonDon HSK — Trang giới thiệu" onClick={() => setMenuOpen(false)}>
            <SheepLogo className="h-10 w-10" />
            DonDon HSK
          </Link>
          <nav aria-label="Điều hướng công khai" className="public-desktop-nav">{links}</nav>
          <div className="public-header-actions">
            <div className="public-header-login">{login}</div>
            {onStartLearning ? (
              <button type="button" className="public-header-start" onClick={onStartLearning}>{startLabel}</button>
            ) : (
              <Link to="/hoc" className="public-header-start">{startLabel}</Link>
            )}
            <button type="button" className="public-nav-toggle" ref={menuToggle}
              aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={menuOpen} aria-controls="public-mobile-nav" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        <nav id="public-mobile-nav" aria-label="Điều hướng công khai (di động)" hidden={!menuOpen}>
          {links}
          <div className="public-mobile-login">{login}</div>
        </nav>
      </header>

      <main id="public-content" tabIndex={-1} className="flex-1 scroll-mt-32">{children}</main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-surface-2" aria-hidden="true">
                  <SheepLogo className="h-6 w-6" />
                </span>
                <span className="font-dondon text-xl font-extrabold text-ink">DonDon HSK</span>
              </div>
              <p className="text-sm leading-relaxed text-ink-muted">
                Công cụ tự học tiếng Trung và quản lý lớp HSK cho học viên, giáo viên.
              </p>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink-subtle">Học tập</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                <li><Link to="/" className="hover:text-ink">Bảng tổng quan</Link></li>
                <li><Link to="/tu-dien" className="hover:text-ink">Từ điển HSK 1–6</Link></li>
                <li><Link to="/flashcard" className="hover:text-ink">Flashcard SRS</Link></li>
                <li><Link to="/shadowing" className="hover:text-ink">Shadowing &amp; Đọc hiểu</Link></li>
                <li><Link to="/luyen-tap" className="hover:text-ink">Luyện đề HSK</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink-subtle">Nền tảng</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                <li><Link to="/gioi-thieu" className="hover:text-ink">Giới thiệu DonDon HSK</Link></li>
                <li><Link to="/bang-gia" className="hover:text-ink">Gói học &amp; Giáo viên</Link></li>
                <li><Link to="/huong-dan" className="hover:text-ink">Hướng dẫn sử dụng</Link></li>
                <li><Link to="/dang-nhap" className="hover:text-ink">Đăng nhập lớp học</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink-subtle">Pháp lý &amp; Liên hệ</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                <li><Link to="/dieu-khoan" className="hover:text-ink">Điều khoản sử dụng</Link></li>
                <li><Link to="/chinh-sach-rieng-tu" className="hover:text-ink">Chính sách quyền riêng tư</Link></li>
                <li><Link to="/cai-dat" className="hover:text-ink">Quản lý &amp; Xuất dữ liệu</Link></li>
                <li className="text-ink-subtle">Hỗ trợ: hotro@dondonhsk.vn</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} DonDon HSK (汉萌羊 HSK). Bảo lưu mọi quyền.</p>
            <p>Từ điển · Luyện tập · Lớp học</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

/**
 * StudentLayout: khung bọc chuẩn hóa nội dung khu vực học viên bên trong AppShell.
 */
export function StudentLayout({
  breadcrumbs,
  children,
  className,
}: {
  breadcrumbs?: BreadcrumbItem[];
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('space-y-4', className)} data-layout="student">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      {children}
    </div>
  );
}

/**
 * TeacherLayout: khung bọc khu vực Giáo viên (Soạn bài, Quản lý lớp, Chấm bài).
 */
export function TeacherLayout({
  breadcrumbs,
  children,
  className,
}: {
  breadcrumbs?: BreadcrumbItem[];
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('space-y-4', className)} data-layout="teacher">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      {children}
    </div>
  );
}

/**
 * AdminLayout: khung quản trị Super Admin với chỉ báo vùng đặc quyền rõ ràng.
 */
export function AdminLayout({
  title,
  description,
  breadcrumbs,
  actions,
  children,
}: {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6" data-layout="admin">
      <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6" data-skill="class" data-testid="admin-header">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <Breadcrumbs items={breadcrumbs} className="mb-3" />
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="skill-chip inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
                {title}{' '}
                <span lang="zh-CN" className="skill-text font-hanzi text-sm font-medium">管理</span>
              </h1>
              {description && (
                <p className="mt-1 text-sm text-ink-muted">{description}</p>
              )}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * AuthLayout: khung đăng nhập gọn gàng, tập trung, có liên kết quay lại giới thiệu.
 */
export function AuthLayout({
  children,
  subtitle = 'Đăng nhập để đồng bộ tiến độ học HSK và kết nối lớp học.',
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl py-4 sm:py-8" data-layout="auth">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link
          to="/gioi-thieu"
          className="text-sm font-medium text-ink-muted hover:text-ink hover:underline"
        >
          ← Xem trang giới thiệu DonDon HSK
        </Link>
        <span className="text-xs text-ink-subtle hidden sm:inline">{subtitle}</span>
      </div>
      {children}
    </div>
  );
}
