import { SheepLogo } from '../brand/SheepLogo';
import React, { useState } from 'react';
import { Check, LayoutGrid, LucideIcon, Pin, PinOff } from 'lucide-react';
import { TeacherThemePreset } from '../../data/chineseData';
import { badgeCount, NavigationDialog, renderBadge, SidebarNavigation, useStudentMenu } from './NavigationMenu';
import type { Navigation } from './navigation';
import { skillOfNav } from '../brand/skillAccent';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  onSelect: () => void;
  testId?: string;
  locked?: boolean;
  menuExpanded?: boolean;
  badge?: number | string;
}

export interface NavSection {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

/* -------------------------------------------------------------------------- */
/* Brand                                                                       */
/* -------------------------------------------------------------------------- */
export function BrandMark({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-2.5 min-h-11 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus cursor-pointer text-left"
    >
      <span
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-surface-2 ring-1 ring-border-strong/70 transition-transform duration-200 group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <SheepLogo className="h-9 w-9" />
      </span>
      <span className="leading-tight">
        <span className="block whitespace-nowrap font-dondon text-[1.15rem] font-bold tracking-tight text-ink">
          Don Don HSK
        </span>
        <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-text/90">
          咚咚汉语 · 中文
        </span>
        <span className="sr-only">Về trang tổng quan</span>
      </span>
    </button>
  );
}

export function initialsOf(name: string): string {
  const clean = name.replace(/\s*\(.*?\)\s*/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HV';
  const last = parts[parts.length - 1];
  return last.slice(0, 2).toUpperCase();
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-grid place-items-center shrink-0 rounded-full bg-primary-soft text-primary-text font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initialsOf(name)}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Desktop sidebar                                                             */
/* -------------------------------------------------------------------------- */
export function AppSidebar({
  navigation,
  activeId,
  onHome,
  footer,
  pinned = true,
  open = true,
  onOpenChange,
  onTogglePinned,
}: {
  navigation: Navigation;
  activeId: string;
  onHome: () => void;
  footer: React.ReactNode;
  /** Ghim: thanh luôn hiện và đẩy nội dung sang phải. Không ghim: thanh ẩn, trượt ra khi rê chuột sát mép trái. */
  pinned?: boolean;
  /** Khi không ghim: thanh đang trượt ra hay không. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onTogglePinned?: () => void;
}) {
  const closeTimer = React.useRef<number | undefined>(undefined);
  const visible = pinned || open;
  const requestOpen = () => {
    window.clearTimeout(closeTimer.current);
    if (!pinned) onOpenChange?.(true);
  };
  // Rời chuột thì đợi một nhịp ngắn mới ẩn, để lỡ tay trượt ra mép không làm thanh giật.
  const requestClose = () => {
    if (pinned) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => onOpenChange?.(false), 220);
  };
  React.useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  return (
    <>
      {!pinned && (
        // Vùng cảm ứng sát mép trái: rê chuột tới thì thanh bên trượt ra.
        <div
          aria-hidden="true"
          data-testid="app-sidebar-hot-edge"
          onMouseEnter={requestOpen}
          className="hidden lg:block fixed inset-y-0 left-0 z-(--ds-z-nav) w-3"
        />
      )}
      <aside
        data-testid="app-sidebar"
        data-pinned={pinned ? 'true' : 'false'}
        data-open={visible ? 'true' : 'false'}
        onMouseEnter={requestOpen}
        onMouseLeave={requestClose}
        onFocusCapture={requestOpen}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) requestClose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !pinned && !e.currentTarget.querySelector('dialog[open]')) onOpenChange?.(false);
        }}
        className={`study-sidebar hidden lg:flex fixed inset-y-0 left-0 z-(--ds-z-nav) w-[15rem] flex-col overflow-hidden transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          visible ? 'translate-x-0' : '-translate-x-[calc(100%+1.5rem)]'
        } ${
          // Khi nổi đè lên nội dung thì nền phải đục, nếu không chữ phía sau lộ qua.
          !pinned ? 'shadow-(--ds-shadow-overlay) !bg-[var(--token-surface)]' : ''
        }`}
        aria-label="Điều hướng chính"
      >
        <div className="px-3.5 pt-3.5 pb-3 shrink-0 flex items-center justify-between gap-2">
          <BrandMark onClick={onHome} />
          {onTogglePinned && (
            <button
              type="button"
              data-testid="app-sidebar-pin-btn"
              onClick={onTogglePinned}
              aria-pressed={pinned}
              aria-label={pinned ? 'Bỏ ghim: tự ẩn thanh bên' : 'Ghim thanh bên'}
              title={pinned ? 'Bỏ ghim (tự ẩn thanh bên)' : 'Ghim thanh bên'}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {pinned ? <PinOff className="h-4 w-4" aria-hidden="true" /> : <Pin className="h-4 w-4" aria-hidden="true" />}
            </button>
          )}
        </div>

        <SidebarNavigation key={JSON.stringify([navigation.uid, navigation.role])} navigation={navigation} activeId={activeId}
          afterPick={() => { if (!pinned) onOpenChange?.(false); }}/>
        <div className="shrink-0 border-t border-border/80 px-3 py-2.5">{footer}</div>
      </aside>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Mobile bottom tab bar                                                       */
/* -------------------------------------------------------------------------- */
export function AppTabBar({ navigation, activeId }: { navigation: Navigation; activeId: string }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const menu = useStudentMenu(navigation, activeId);
  const items = menu?.items ?? navigation.items;
  const moreItems = menu ? [] : navigation.remaining.flatMap(section => section.items);
  const hasMore = moreItems.length > 0;
  const columns = items.length + (hasMore ? 1 : 0);
  const activeInMore = moreItems.some(item => item.id === activeId);
  const activeIndex = activeInMore ? items.length : items.findIndex(item => item.id === (menu?.activeId ?? activeId));
  const moreBadge = badgeCount(moreItems);

  return (
    <>
      {navigation.temporary && (!navigation.uid || navigation.sync.data.pending || navigation.sync.alternate) && (
        <div role="status" className="nav-temporary">Trình duyệt không cho lưu. Lối tắt có thể mất khi đóng trang.</div>
      )}
      {navigation.sync.data.pending && navigation.sync.status === 'waiting' && !navigation.temporary && (
        <div role="status" className="nav-temporary">Đã lưu lối tắt trên máy. Sẽ thử đồng bộ lại khi có mạng.</div>
      )}
      {navigation.sync.alternate && (
        <div className="nav-temporary nav-recovery">
          <span role="status">Máy khác đã đổi lối tắt. Máy này còn bản nháp.</span>
          <button type="button" data-testid="nav-review-draft" onClick={() => setReviewOpen(true)}>Xem bản nháp</button>
          <button type="button" data-testid="nav-discard-draft" onClick={navigation.discardAlternate}>Bỏ bản nháp</button>
        </div>
      )}
      {menu?.dialog}
      {reviewOpen && <NavigationDialog navigation={navigation} activeId={activeId} customize reviewDraft onClose={() => setReviewOpen(false)}/>}
      {moreOpen && <NavigationDialog navigation={navigation} activeId={activeId} onClose={() => setMoreOpen(false)}/>}
      <nav
        data-testid="app-tabbar"
        aria-label="Điều hướng nhanh"
        className="lg:hidden fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 rounded-full lg-pane shadow-2xl ig-tabbar"
      >
        <ul className="relative grid px-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {activeIndex >= 0 && (
            // One column wide; slides by whole columns. The pill itself is inset inside it.
            <li
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-1.5 pointer-events-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ width: `calc((100% - 12px) / ${columns})`, transform: `translateX(${activeIndex * 100}%)` }}
            >
              <span className="app-tabbar-pill inset-x-1" data-testid="app-tabbar-pill" />
            </li>
          )}
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === (menu?.activeId ?? activeId);
            const badge = renderBadge(item.badge);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-testid={item.testId ? `${item.testId}-tab` : undefined}
                  aria-haspopup={item.menuExpanded != null ? 'dialog' : undefined} aria-expanded={item.menuExpanded}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={badge ? `${item.shortLabel || item.label} (${badge} mục mới)` : undefined}
                  onClick={() => {
                    setMoreOpen(false);
                    item.onSelect();
                  }}
                  data-skill={skillOfNav(item.id)}
                  className="app-tabbar-link min-w-0 w-full cursor-pointer"
                >
                  <span className="relative inline-flex">
                    <Icon aria-hidden="true" />
                    {badge && (
                      <span className="app-tabbar-badge" aria-hidden="true">
                        {badge}
                      </span>
                    )}
                  </span>
                  <span className="study-tab-label">{item.shortLabel || item.label}</span>
                </button>
              </li>
            );
          })}
          {hasMore && (
            <li>
              <button
                type="button"
                data-testid="app-tabbar-more-btn"
                aria-expanded={moreOpen}
                aria-haspopup="dialog"
                aria-current={activeInMore ? 'page' : undefined}
                aria-label={moreBadge > 0 ? `Thêm (${moreBadge} mục mới)` : undefined}
                onClick={() => setMoreOpen((open) => !open)}
                className="app-tabbar-link min-w-0 w-full cursor-pointer"
              >
                <span className="relative inline-flex">
                  <LayoutGrid aria-hidden="true" />
                  {moreBadge > 0 && (
                    <span className="app-tabbar-badge" aria-hidden="true">
                      {moreBadge > 99 ? '99+' : moreBadge}
                    </span>
                  )}
                </span>
                <span className="study-tab-label">Thêm</span>
              </button>
            </li>
          )}
        </ul>
      </nav>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Theme picker (used on Header & inside the user menu)                        */
/* -------------------------------------------------------------------------- */
export function ThemePicker({
  themes,
  selectedId,
  onSelect,
  testId = 'theme-switcher',
  compact = false,
}: {
  themes: TeacherThemePreset[];
  selectedId: string;
  onSelect: (theme: TeacherThemePreset) => void;
  testId?: string;
  compact?: boolean;
}) {
  if (!compact) {
    // Bản đầy đủ trong Cài đặt: mỗi chủ đề là một ô có mẫu màu và tên, dễ đọc hơn chấm tròn.
    return (
      <div
        role="radiogroup"
        aria-label="Chủ đề màu sắc giao diện"
        data-testid={testId}
        className="grid grid-cols-2 gap-1.5"
      >
        {themes.map((t) => {
          const isSelected = t.id === selectedId;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-testid={`theme-option-${t.id}`}
              onClick={() => onSelect(t)}
              className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 min-h-11 text-left cursor-pointer transition-colors ${
                isSelected
                  ? 'border-primary bg-primary-soft'
                  : 'border-border-strong hover:bg-surface-2'
              }`}
            >
              <span
                aria-hidden="true"
                className="relative h-7 w-7 shrink-0 overflow-hidden rounded-lg ring-1 ring-black/10"
                style={{ background: t.bgCanvas }}
              >
                <span
                  className="absolute right-0 bottom-0 h-4 w-4 rounded-tl-lg"
                  style={{ background: t.accentColor }}
                />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-semibold text-ink truncate">{t.name}</span>
                <span className="block text-xs text-ink-muted truncate">{t.subtitle}</span>
              </span>
              {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Chủ đề màu sắc giao diện"
      data-testid={testId}
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full liquid-glass-bar"
    >
      {themes.map((t) => {
        const isSelected = t.id === selectedId;
        const isLightSwatch = t.id !== 'classic';
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            data-testid={`theme-option-${t.id}`}
            title={`${t.name} — ${t.subtitle}`}
            aria-label={`Chủ đề ${t.name}`}
            onClick={() => onSelect(t)}
            className="relative grid h-11 w-8 shrink-0 place-items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <span
              aria-hidden="true"
              className={`grid h-6 w-6 place-items-center rounded-full transition-transform ${
                isSelected
                  ? 'ring-2 ring-offset-2 ring-offset-surface ring-primary scale-105'
                  : 'ring-1 ring-border-strong opacity-85 hover:opacity-100 hover:scale-105'
              }`}
              style={{
                background: `linear-gradient(135deg, ${t.bgCanvas} 0 48%, ${t.accentColor} 52% 100%)`,
              }}
            >
              {isSelected && (
                <Check
                  className="w-3 h-3"
                  style={{ color: isLightSwatch ? '#14110F' : '#FFFFFF' }}
                  aria-hidden="true"
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

