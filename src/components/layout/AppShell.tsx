import { SheepLogo } from '../brand/SheepLogo';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, LayoutGrid, Lock, LucideIcon, Pin, PinOff } from 'lucide-react';
import { TeacherThemePreset } from '../../data/chineseData';
import { SKILL_BY_SECTION_ID, skillOfNav } from '../brand/skillAccent';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  onSelect: () => void;
  testId?: string;
  /** Chữ Hán tương ứng, hiện cạnh nhãn tiếng Việt (vd. 词典). */
  hanzi?: string;
  locked?: boolean;
  badge?: number | string;
}

export interface NavSection {
  id: string;
  label: string;
  hanzi?: string;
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
      className="inline-flex items-center gap-2.5 min-h-11 rounded-xl cursor-pointer"
      aria-label="DonDon HSK — về trang tổng quan"
    >
      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-tint-amber ring-1 ring-border" aria-hidden="true">
        <SheepLogo className="h-10 w-10" />
        <span lang="zh-CN" className="cn-seal absolute -right-1.5 -bottom-1.5 h-5 w-5 text-[11px] !rounded-md">学</span>
      </span>
      <span className="leading-tight text-left">
        <span className="block whitespace-nowrap font-dondon text-xl font-bold tracking-tight text-ink">DonDon HSK</span>
        <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-text">汉萌羊 · 中文</span>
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
      className="inline-grid place-items-center shrink-0 rounded-full bg-primary-soft text-primary font-semibold"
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
  sections,
  activeId,
  onHome,
  footer,
  pinned = true,
  open = true,
  onOpenChange,
  onTogglePinned,
}: {
  sections: NavSection[];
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
  const navRef = React.useRef<HTMLElement | null>(null);
  const itemRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [pillRect, setPillRect] = React.useState<{ top: number; height: number } | null>(null);

  React.useLayoutEffect(() => {
    const updatePill = () => {
      const navEl = navRef.current;
      const activeBtn = itemRefs.current.get(activeId);
      if (!navEl || !activeBtn) {
        setPillRect(null);
        return;
      }
      const navBox = navEl.getBoundingClientRect();
      const btnBox = activeBtn.getBoundingClientRect();
      setPillRect({
        top: btnBox.top - navBox.top + navEl.scrollTop,
        height: btnBox.height,
      });
    };
    updatePill();
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [activeId, sections]);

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
          if (e.key === 'Escape' && !pinned) onOpenChange?.(false);
        }}
        className={`study-sidebar hidden lg:flex fixed inset-y-0 left-0 z-(--ds-z-nav) w-[15rem] flex-col overflow-hidden transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          visible ? 'translate-x-0' : '-translate-x-[calc(100%+1.5rem)]'
        } ${
          // Khi nổi đè lên nội dung thì nền phải đục, nếu không chữ phía sau lộ qua.
          !pinned ? 'shadow-(--ds-shadow-overlay) !bg-[var(--token-surface)]' : ''
        }`}
        aria-label="Điều hướng chính"
      >
        <div className="px-4 pt-4 pb-3 shrink-0 flex items-start justify-between gap-2">
          <BrandMark onClick={onHome} />
          {onTogglePinned && (
            <button
              type="button"
              data-testid="app-sidebar-pin-btn"
              onClick={onTogglePinned}
              aria-pressed={pinned}
              aria-label={pinned ? 'Bỏ ghim: tự ẩn thanh bên' : 'Ghim thanh bên'}
              title={pinned ? 'Bỏ ghim (tự ẩn thanh bên)' : 'Ghim thanh bên'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {pinned ? <PinOff className="h-4 w-4" aria-hidden="true" /> : <Pin className="h-4 w-4" aria-hidden="true" />}
            </button>
          )}
        </div>

        <nav
          ref={navRef}
          className="relative flex-1 overflow-y-auto px-3 pb-4 space-y-4"
          aria-label="Mục chính"
        >
          {pillRect && (
            <span
              aria-hidden="true"
              data-testid="app-sidebar-active-pill"
              className="pointer-events-none absolute left-3 right-3 rounded-xl bg-primary-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--token-primary)_32%,transparent),0_8px_20px_-10px_color-mix(in_oklab,var(--token-primary)_50%,transparent)] transition-[transform,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                top: 0,
                height: `${pillRect.height}px`,
                transform: `translateY(${pillRect.top}px)`,
              }}
            />
          )}
          {sections.map((section) => (
            <div key={section.id} className="relative z-10">
              {section.label && (
                <div
                  data-skill={SKILL_BY_SECTION_ID[section.id]}
                  className="flex items-baseline gap-2 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-subtle"
                >
                  {SKILL_BY_SECTION_ID[section.id] && <span aria-hidden="true" className="nav-skill-dot" />}
                  {section.hanzi && (
                    <span lang="zh-CN" className={`font-hanzi text-[13px] font-bold normal-case tracking-[0.15em] ${SKILL_BY_SECTION_ID[section.id] ? 'skill-text' : 'text-primary-text'}`}>
                      {section.hanzi}
                    </span>
                  )}
                  <span>{section.label}</span>
                </div>
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeId;
                  return (
                    <li key={item.id}>
                      <button
                        ref={(el) => {
                          if (el) itemRefs.current.set(item.id, el);
                          else itemRefs.current.delete(item.id);
                        }}
                        type="button"
                        data-testid={item.testId}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => {
                          item.onSelect();
                          if (!pinned) onOpenChange?.(false);
                        }}
                        data-skill={skillOfNav(item.id)}
                        className={`app-nav-link cursor-pointer ${isActive ? '!bg-transparent' : ''}`}
                      >
                        <Icon aria-hidden="true" />
                        <span className="flex-1 text-left leading-snug">{item.label}</span>
                        {item.hanzi && (
                          <span lang="zh-CN" aria-hidden="true" className="cn-nav-hanzi">
                            {item.hanzi}
                          </span>
                        )}
                        {item.locked && (
                          <Lock className="!w-3.5 !h-3.5 text-ink-subtle" aria-label="Cần đăng nhập giáo viên" />
                        )}
                        {item.badge !== undefined && !item.locked && (
                          <span className="min-w-6 px-1.5 py-0.5 rounded-md bg-surface-2 text-ink-muted text-xs font-medium tabular-nums text-center">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div aria-hidden="true" className="cn-fret mx-4 shrink-0" />
        <div className="shrink-0 p-3">{footer}</div>
      </aside>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Mobile bottom tab bar                                                       */
/* -------------------------------------------------------------------------- */
export function AppTabBar({
  items,
  activeId,
  moreItems = [],
  onTogglePin,
}: {
  onTogglePin?: (id: string) => void;
  items: NavItem[];
  activeId: string;
  /** Các mục ít dùng hơn, gom vào tab "Tôi" để thanh tab chỉ còn 4 ô. */
  moreItems?: NavItem[];
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const sheetId = useId();
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const hasMore = moreItems.length > 0;
  const columns = items.length + (hasMore ? 1 : 0);
  const activeInMore = moreItems.some((item) => item.id === activeId);
  const activeIndex = activeInMore ? items.length : items.findIndex((item) => item.id === activeId);
  const moreBadge = moreItems.reduce((sum, item) => sum + (typeof item.badge === 'number' ? item.badge : 0), 0);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const renderBadge = (badge: NavItem['badge']) =>
    typeof badge === 'number' ? (badge > 99 ? '99+' : badge > 0 ? badge : null) : badge || null;

  return (
    <>
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-30" data-testid="app-tabbar-more-sheet">
          <button
            type="button"
            aria-label="Đóng danh sách"
            tabIndex={-1}
            onClick={() => setMoreOpen(false)}
            className="absolute inset-0 bg-black/40 cursor-default"
          />
          <ul
            id={sheetId}
            aria-label="Các trang khác"
            className="max-h-[calc(100dvh-6rem-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain absolute inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] grid grid-cols-2 gap-2 rounded-3xl border border-border bg-surface p-3 shadow-2xl animate-pop-in"
            style={{ backgroundColor: 'var(--token-canvas)' }}
          >
            {onTogglePin && (
              <li className="col-span-2 flex items-center justify-between px-1">
                <span className="text-xs text-ink-subtle">{editing ? 'Chạm để ghim / bỏ ghim (tối đa 4)' : 'Các trang khác'}</span>
                <button type="button" data-testid="tabbar-customize" onClick={() => setEditing((e) => !e)} className="min-h-11 rounded-xl bg-surface-2 px-3 py-1 text-xs font-semibold">
                  {editing ? 'Xong' : 'Tùy chỉnh thanh tab'}
                </button>
              </li>
            )}
            {(editing ? [...items, ...moreItems] : moreItems).map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeId;
              const badge = renderBadge(item.badge);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    data-testid={item.testId ? `${item.testId}-tab` : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      if (editing && onTogglePin) { onTogglePin(item.id); return; }
                      setMoreOpen(false);
                      item.onSelect();
                    }}
                    data-skill={skillOfNav(item.id)}
                    className={`flex w-full min-h-14 ${editing && items.some((t) => t.id === item.id) ? 'ring-2 ring-primary' : ''} items-center gap-3 rounded-2xl px-3.5 text-left text-sm font-medium cursor-pointer ${
                      isActive ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-ink'
                    }`}
                  >
                    <span className="skill-chip h-8 w-8 shrink-0 !rounded-xl" aria-hidden="true">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">{item.label}</span>
                    {badge && (
                      <span className="rounded-full bg-accent px-1.5 text-xs font-semibold text-white tabular-nums">
                        {badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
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
            const isActive = item.id === activeId;
            const badge = renderBadge(item.badge);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-testid={item.testId ? `${item.testId}-tab` : undefined}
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
                ref={moreButtonRef}
                type="button"
                data-testid="app-tabbar-more-btn"
                aria-expanded={moreOpen}
                aria-controls={sheetId}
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
                <span className="block text-[13px] font-semibold text-ink truncate">{t.name}</span>
                <span className="block text-[11px] text-ink-muted truncate">{t.subtitle}</span>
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
            className={`relative w-6 h-6 rounded-full grid place-items-center cursor-pointer transition-all ${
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
          </button>
        );
      })}
    </div>
  );
}

