import React, { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Search, X } from 'lucide-react';
import { cx } from './cx';
import { CONTROL_SIZE, INPUT_BASE, type ControlSize } from './tokens';

const FIELD_HEIGHT: Record<ControlSize, string> = {
  sm: 'min-h-9 rounded-lg text-[13px]',
  md: 'min-h-11 rounded-xl text-sm',
  lg: 'min-h-[3.25rem] rounded-2xl text-base',
};

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'className'> {
  /** Nhãn hiển thị. Bắt buộc — ô nhập không nhãn là lỗi trợ năng. */
  label: string;
  /** Ẩn nhãn khỏi màn hình nhưng vẫn để screen reader đọc được. */
  hideLabel?: boolean;
  hint?: string;
  /** Thông báo lỗi: hiện dưới ô, đồng thời đặt aria-invalid. */
  error?: string;
  icon?: LucideIcon;
  endAction?: React.ReactNode;
  size?: ControlSize;
  className?: string;
}

/** Ô nhập liệu có nhãn, gợi ý và thông báo lỗi nối đúng chuẩn ARIA. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hideLabel = false, hint, error, icon: Icon, endAction, size = 'md', id, className, ...rest },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className="w-full">
      <label
        htmlFor={inputId}
        className={cx(
          'mb-1 block text-xs font-semibold text-ink-muted',
          hideLabel && 'sr-only'
        )}
      >
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={cx(hintId, errorId) || undefined}
          className={cx(
            INPUT_BASE,
            FIELD_HEIGHT[size],
            Icon ? 'pl-9' : 'pl-3',
            endAction ? 'pr-10' : 'pr-3',
            error && 'border-danger focus:border-danger focus:ring-danger/40',
            className
          )}
          {...rest}
        />
        {endAction}
      </div>
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-ink-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
});

export interface SearchBarProps extends Omit<InputProps, 'icon' | 'type' | 'endAction'> {
  /** Hiện nút xóa khi có nội dung. */
  onClear?: () => void;
}

/** Ô tìm kiếm: icon kính lúp, type="search", nút xóa nhanh. */
export const SearchBar = React.forwardRef<HTMLInputElement, SearchBarProps>(function SearchBar(
  { onClear, value, className, ...rest },
  ref
) {
  const hasValue = typeof value === 'string' && value.length > 0;
  return (
    <Input
      ref={ref}
      type="search"
      icon={Search}
      value={value}
      className={cx(onClear && '[&::-webkit-search-cancel-button]:hidden', className)}
      endAction={hasValue && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Xóa nội dung tìm kiếm"
          className={cx(
            'absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center',
            'rounded-lg text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'
          )}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {...rest}
    />
  );
});

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'className'> {
  label: string;
  hideLabel?: boolean;
  size?: ControlSize;
  className?: string;
}

/** Ô chọn dùng thẻ <select> gốc: hoạt động tốt nhất với bàn phím và mobile. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hideLabel = false, size = 'md', id, className, children, ...rest },
  ref
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className="w-full">
      <label
        htmlFor={selectId}
        className={cx('mb-1 block text-xs font-semibold text-ink-muted', hideLabel && 'sr-only')}
      >
        {label}
      </label>
      <select
        ref={ref}
        id={selectId}
        className={cx(INPUT_BASE, FIELD_HEIGHT[size], 'px-3 cursor-pointer', className)}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
});

export { CONTROL_SIZE };
