import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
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
  const isCurrentPublicLink = (to: string) => {
    const [pathname, query] = to.split('?');
    if (location.pathname !== pathname) return false;
    const searchParams = new URLSearchParams(location.search);
    if (!query) return !searchParams.has('dich');
    if (query === 'dich=') return searchParams.has('dich');
    return searchParams.toString() === query;
  };

  return (
    <div className={cx('min-h-dvh flex flex-col bg-canvas text-ink', className)}>
      <a href="#public-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 rounded-lg bg-surface px-4 py-2 text-ink">
        Chuyển đến nội dung chính
      </a>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/gioi-thieu"
            className="inline-flex items-center gap-2.5 min-h-11 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-xl"
            aria-label="DonDon HSK — Trang giới thiệu"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2" aria-hidden="true">
              <SheepLogo className="h-7 w-7" />
            </span>
            <span className="font-serif text-xl font-bold tracking-tight text-ink whitespace-nowrap">
              DonDon HSK
            </span>
          </Link>

          <nav aria-label="Điều hướng công khai" className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-muted">
            {PUBLIC_NAV_LINKS.map((link) => (
              <Link key={link.to} to={link.to} aria-current={isCurrentPublicLink(link.to) ? 'page' : undefined} className="hover:text-ink aria-[current=page]:text-primary-text aria-[current=page]:underline underline-offset-4 transition-colors whitespace-nowrap">
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenLogin ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="hidden sm:inline-flex min-h-10 items-center justify-center rounded-xl px-3.5 text-sm font-semibold text-ink-muted hover:bg-surface-2 hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSignedIn ? 'Vào bảng học tập' : 'Đăng nhập'}
              </button>
            ) : (
              <Link
                to={isSignedIn ? '/' : '/dang-nhap'}
                className="hidden sm:inline-flex min-h-10 items-center justify-center rounded-xl px-3.5 text-sm font-semibold text-ink-muted hover:bg-surface-2 hover:text-ink transition-colors whitespace-nowrap shrink-0"
              >
                {isSignedIn ? 'Vào bảng học tập' : 'Đăng nhập'}
              </Link>
            )}

            {onStartLearning ? (
              <button
                type="button"
                onClick={onStartLearning}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="sm:hidden">Bắt đầu học</span><span className="hidden sm:inline">Bắt đầu học miễn phí</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to="/hoc"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0"
              >
                <span className="sm:hidden">Bắt đầu học</span><span className="hidden sm:inline">Bắt đầu học miễn phí</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
        <nav
          aria-label="Điều hướng công khai (di động)"
          className="md:hidden border-t border-border"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 text-sm font-medium text-ink-muted [scrollbar-width:none]">
            {PUBLIC_NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                aria-current={isCurrentPublicLink(link.to) ? 'page' : undefined}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 hover:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-text"
              >
                {link.label}
              </Link>
            ))}
            {onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="sm:hidden inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-semibold text-primary-text cursor-pointer"
              >
                {isSignedIn ? 'Vào bảng học tập' : 'Đăng nhập'}
              </button>
            )}
          </div>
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
                <span className="text-base font-extrabold text-ink">DonDon HSK</span>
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
