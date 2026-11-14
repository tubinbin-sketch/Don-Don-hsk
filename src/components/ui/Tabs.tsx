import React, { useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './cx';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  /** Số nhỏ bên cạnh nhãn, ví dụ số từ cần ôn. */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: readonly TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  /** Nhãn cho screen reader, mô tả nhóm tab này dùng để làm gì. */
  label: string;
  /** `pill` nền nổi; `underline` gạch chân, hợp với tab cấp trang. */
  variant?: 'pill' | 'underline';
  /** Cho phép cuộn ngang trên điện thoại thay vì xuống dòng. */
  scrollable?: boolean;
  className?: string;
  idPrefix?: string;
  /** Tiền tố data-testid, ví dụ "practice-tab" → "practice-tab-ghep-cau". */
  testIdPrefix?: string;
}

/**
 * Nhóm tab điều hướng bằng bàn phím đúng chuẩn WAI-ARIA: mũi tên trái/phải
 * chuyển tab, Home/End nhảy đầu cuối, chỉ tab đang chọn nằm trong luồng Tab.
 */
export function Tabs<T extends string = string>({
  items,
  activeId,
  onChange,
  label,
  variant = 'pill',
  scrollable = true,
  className,
  idPrefix = 'tabs',
  testIdPrefix,
}: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = items.filter((i) => !i.disabled);

  const move = (delta: number) => {
    const order = enabled.map((i) => i.id);
    const at = order.indexOf(activeId);
    const next = order[(at + delta + order.length) % order.length];
    if (next) {
      onChange(next);
      const idx = items.findIndex((i) => i.id === next);
      refs.current[idx]?.focus();
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
    else if (e.key === 'Home') { e.preventDefault(); const f = enabled[0]; if (f) onChange(f.id); }
    else if (e.key === 'End') { e.preventDefault(); const l = enabled[enabled.length - 1]; if (l) onChange(l.id); }
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx(
        'flex items-center gap-1',
        scrollable ? 'overflow-x-auto no-scrollbar' : 'flex-wrap',
        variant === 'pill' ? 'rounded-xl bg-surface-2 p-1' : 'border-b border-border',
        className
      )}
    >
      {items.map((item, idx) => {
        const active = item.id === activeId;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            ref={(el) => { refs.current[idx] = el; }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.id}`}
            data-testid={testIdPrefix ? `${testIdPrefix}-${item.id}` : undefined}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${item.id}`}
            tabIndex={active ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold',
              'cursor-pointer transition-colors duration-(--ds-duration-fast) motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              variant === 'pill'
                ? cx(
                    'min-h-9 rounded-lg px-3',
                    active ? 'bg-surface text-ink shadow-(--ds-shadow-flat)' : 'text-ink-muted hover:text-ink'
                  )
                : cx(
                    'min-h-11 border-b-2 px-3',
                    active
                      ? 'border-primary text-primary-text'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  )
            )}
          >
            {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
            {item.label}
            {typeof item.count === 'number' && item.count > 0 && (
              <span
                className={cx(
                  'ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums',
                  active ? 'bg-primary text-on-primary' : 'bg-surface-2 text-ink-muted'
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Khung nội dung của một tab, nối đúng aria với nút tab tương ứng. */
export function TabPanel({
  id,
  idPrefix = 'tabs',
  children,
  className,
}: {
  id: string;
  idPrefix?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${id}`}
      aria-labelledby={`${idPrefix}-tab-${id}`}
      tabIndex={0}
      className={cx('focus-visible:outline-none', className)}
    >
      {children}
    </div>
  );
}
