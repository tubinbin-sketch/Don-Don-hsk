import React from 'react';
import { Check, Lock, LucideIcon } from 'lucide-react';
import { TeacherThemePreset } from '../../data/chineseData';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  onSelect: () => void;
  testId?: string;
  locked?: boolean;
  badge?: number | string;
}

export interface NavSection {
  id: string;
  label: string;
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
      aria-label="Don Don HSK — về trang tổng quan"
    >
      <span className="app-seal" aria-hidden="true">
        咚
      </span>
      <span className="leading-tight text-left">
        <span className="block text-[15px] font-semibold text-ink">Don Don HSK</span>
        <span className="block text-xs text-ink-subtle font-hanzi">咚咚汉语 · 学中文</span>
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
}: {
  sections: NavSection[];
  activeId: string;
  onHome: () => void;
  footer: React.ReactNode;
}) {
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
      <aside
        data-testid="app-sidebar"
        className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-border bg-surface backdrop-blur-xl"
        aria-label="Điều hướng chính"
      >
        <div className="h-16 px-5 flex items-center shrink-0">
          <BrandMark onClick={onHome} />
        </div>

        <nav
          ref={navRef}
          className="relative flex-1 overflow-y-auto px-3 pb-4 space-y-6"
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
                <div className="px-3 pb-1.5 text-xs font-medium text-ink-subtle">{section.label}</div>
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
                        onClick={item.onSelect}
                        className={`app-nav-link cursor-pointer ${isActive ? '!bg-transparent' : ''}`}
                      >
                        <Icon aria-hidden="true" />
                        <span className="flex-1 text-left leading-snug">{item.label}</span>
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

        <div className="shrink-0 border-t border-border p-3">{footer}</div>
      </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* Mobile bottom tab bar                                                       */
/* -------------------------------------------------------------------------- */
export function AppTabBar({ items, activeId }: { items: NavItem[]; activeId: string }) {
  const activeIndex = items.findIndex((item) => item.id === activeId);
  return (
    <nav
      data-testid="app-tabbar"
      aria-label="Điều hướng nhanh"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 liquid-glass-bar !rounded-none !border-x-0 !border-b-0 pb-[env(safe-area-inset-bottom)]"
    >
      <ul
        className="relative grid px-1.5"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {activeIndex >= 0 && (
          // One column wide; slides by whole columns. The pill itself is inset inside it.
          <li
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1.5 pointer-events-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `calc((100% - 12px) / ${items.length})`, transform: `translateX(${activeIndex * 100}%)` }}
          >
            <span className="app-tabbar-pill inset-x-1" data-testid="app-tabbar-pill" />
          </li>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          const badge =
            typeof item.badge === 'number' ? (item.badge > 99 ? '99+' : item.badge > 0 ? item.badge : null) : item.badge || null;
          return (
            <li key={item.id}>
              <button
                type="button"
                data-testid={item.testId ? `${item.testId}-tab` : undefined}
                aria-current={isActive ? 'page' : undefined}
                aria-label={badge ? `${item.shortLabel || item.label} (${badge} mục mới)` : undefined}
                onClick={item.onSelect}
                className="app-tabbar-link w-full cursor-pointer"
              >
                <span className="relative inline-flex">
                  <Icon aria-hidden="true" />
                  {badge && (
                    <span className="app-tabbar-badge" aria-hidden="true">
                      {badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full px-1 leading-tight text-center">{item.shortLabel || item.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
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
  return (
    <div
      role="radiogroup"
      aria-label="Chủ đề màu sắc giao diện"
      data-testid={testId}
      className={
        compact
          ? 'inline-flex items-center gap-1.5 px-2 py-1 rounded-full liquid-glass-bar'
          : 'flex flex-wrap items-center gap-2'
      }
    >
      {themes.map((t) => {
        const isSelected = t.id === selectedId;
        const isLightSwatch = t.id === 'daylight-pearl';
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
            className={`relative ${
              compact ? 'w-6 h-6' : 'w-8 h-8'
            } rounded-full grid place-items-center cursor-pointer transition-all ${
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
                className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'}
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

