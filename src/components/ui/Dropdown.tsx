import React, { useEffect, useId, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './cx';

export interface DropdownItem {
  id: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onSelect: () => void;
}

export interface DropdownProps {
  /** Phần tử kích hoạt mở menu (nút hoặc trigger tùy biến). */
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    triggerRef: React.RefObject<HTMLButtonElement | null>;
    ariaProps: {
      'aria-haspopup': 'menu';
      'aria-expanded': boolean;
      'aria-controls': string;
    };
  }) => React.ReactNode;
  items: DropdownItem[];
  align?: 'left' | 'right';
  ariaLabel: string;
  className?: string;
}

/**
 * Menu thả xuống chuẩn A11y: hỗ trợ phím mũi tên, Escape, click ra ngoài để đóng
 * và tự trả focus về nút mở menu.
 */
export function Dropdown({
  trigger,
  items,
  align = 'right',
  ariaLabel,
  className,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const enabledIndices = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const activeEl = document.activeElement;
    const currentIdx = itemRefs.current.findIndex((el) => el === activeEl);
    const currentPos = enabledIndices.indexOf(currentIdx);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextPos = currentPos < 0 ? 0 : (currentPos + 1) % enabledIndices.length;
      itemRefs.current[enabledIndices[nextPos]]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prevPos =
        currentPos <= 0 ? enabledIndices.length - 1 : currentPos - 1;
      itemRefs.current[enabledIndices[prevPos]]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      itemRefs.current[enabledIndices[0]]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      itemRefs.current[enabledIndices[enabledIndices.length - 1]]?.focus();
    }
  };

  return (
    <div ref={rootRef} className={cx('relative inline-flex', className)}>
      {trigger({
        open,
        toggle: () => setOpen((v) => !v),
        triggerRef,
        ariaProps: {
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': menuId,
        },
      })}

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={ariaLabel}
          onKeyDown={handleMenuKeyDown}
          className={cx(
            'absolute top-[calc(100%+0.5rem)] z-(--ds-z-dropdown,40) min-w-56 rounded-2xl border border-border bg-surface p-1.5 shadow-(--ds-shadow-overlay) animate-pop-in motion-reduce:animate-none',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {items.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={cx(
                  'flex w-full min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-45 disabled:cursor-not-allowed',
                  item.tone === 'danger'
                    ? 'text-danger hover:bg-accent-soft'
                    : 'text-ink hover:bg-surface-2'
                )}
              >
                {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.label}</span>
                  {item.description && (
                    <span className="block text-xs font-normal text-ink-muted truncate">
                      {item.description}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
