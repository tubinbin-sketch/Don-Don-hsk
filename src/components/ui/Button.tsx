import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './cx';
import {
  BUTTON_VARIANT,
  CONTROL_BASE,
  CONTROL_SIZE,
  type ButtonVariant,
  type ControlSize,
} from './tokens';

type NativeButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

export interface ButtonProps extends NativeButtonProps {
  variant?: ButtonVariant;
  size?: ControlSize;
  /** Icon đứng trước nhãn. Truyền component, không truyền phần tử đã dựng. */
  icon?: LucideIcon;
  /** Icon đứng sau nhãn, thường là mũi tên hoặc chevron. */
  trailingIcon?: LucideIcon;
  /** Chiếm trọn chiều ngang — dùng cho nút chính trên điện thoại. */
  block?: boolean;
  /** Đang xử lý: nút bị khóa và hiện vòng quay, nhãn giữ nguyên chỗ. */
  loading?: boolean;
  className?: string;
}

/**
 * Nút dùng chung cho toàn app.
 *
 * Luôn đạt vùng chạm tối thiểu, có trạng thái hover/focus/active/disabled
 * thống nhất, và không bao giờ chỉ dựa vào màu để truyền đạt ý nghĩa — nút
 * nguy hiểm vẫn có chữ rõ ràng chứ không chỉ "màu đỏ".
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    trailingIcon: TrailingIcon,
    block = false,
    loading = false,
    disabled,
    children,
    type = 'button',
    ...rest
  },
  ref
) {
  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        CONTROL_BASE,
        CONTROL_SIZE[size],
        BUTTON_VARIANT[variant],
        block && 'w-full',
        (rest as { className?: string }).className
      )}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className={cx(
            iconSize,
            'shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent'
          )}
        />
      ) : (
        Icon && <Icon className={cx(iconSize, 'shrink-0')} aria-hidden="true" />
      )}
      {children}
      {TrailingIcon && !loading && (
        <TrailingIcon className={cx(iconSize, 'shrink-0')} aria-hidden="true" />
      )}
    </button>
  );
});

export interface IconButtonProps extends NativeButtonProps {
  /** Bắt buộc: nút chỉ có icon thì screen reader cần nhãn này. */
  label: string;
  icon: LucideIcon;
  variant?: ButtonVariant;
  size?: ControlSize;
  className?: string;
}

/**
 * Nút chỉ có icon. `label` là bắt buộc để không bao giờ xuất hiện nút câm:
 * nó vừa làm aria-label vừa làm tooltip gốc của trình duyệt.
 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton({ label, icon: Icon, variant = 'ghost', size = 'md', ...rest }, ref) {
    const box = size === 'sm' ? 'w-9 !px-0' : size === 'lg' ? 'w-[3.25rem] !px-0' : 'w-11 !px-0';
    const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-5 w-5' : 'h-[1.125rem] w-[1.125rem]';
    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        title={label}
        className={cx(
          CONTROL_BASE,
          CONTROL_SIZE[size],
          BUTTON_VARIANT[variant],
          box,
          (rest as { className?: string }).className
        )}
        {...rest}
      >
        <Icon className={cx(iconSize, 'shrink-0')} aria-hidden="true" />
      </button>
    );
  }
);
