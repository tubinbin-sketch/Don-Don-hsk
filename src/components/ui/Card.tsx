import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './cx';
import { BADGE_TONE, type BadgeTone } from './tokens';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  children?: React.ReactNode;
  /** `raised` cho khối đứng một mình, `flat` cho khối nằm trong khối khác. */
  elevation?: 'flat' | 'raised';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: 'div' | 'section' | 'article' | 'aside';
}

const PADDING = { none: '', sm: 'p-3', md: 'p-4 sm:p-5', lg: 'p-5 sm:p-7' } as const;

/** Khối nội dung Soft UI: nền đặc, viền mảnh, bóng mềm — không kính mờ. */
export function Card({
  elevation = 'raised',
  padding = 'md',
  as: Tag = 'div',
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      className={cx(
        'rounded-2xl bg-surface border border-border text-ink',
        elevation === 'raised' ? 'shadow-(--ds-shadow-card)' : 'shadow-none',
        PADDING[padding],
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export interface CardHeaderProps {
  title: React.ReactNode;
  /** Dòng phụ dưới tiêu đề. */
  description?: React.ReactNode;
  icon?: LucideIcon;
  /** Nút hoặc nhãn đặt bên phải tiêu đề. */
  action?: React.ReactNode;
  className?: string;
}

/** Đầu thẻ: tiêu đề, mô tả, icon và chỗ cho một hành động bên phải. */
export function CardHeader({ title, description, icon: Icon, action, className }: CardHeaderProps) {
  return (
    <div className={cx('flex items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-snug text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  className?: string;
  children?: React.ReactNode;
  tone?: BadgeTone;
  icon?: LucideIcon;
}

/**
 * Nhãn trạng thái. Luôn có chữ bên cạnh màu: người mù màu vẫn đọc được
 * trạng thái mà không phải đoán theo sắc độ.
 */
export function Badge({ tone = 'neutral', icon: Icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        BADGE_TONE[tone],
        className
      )}
      {...rest}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  /** Hiện phần trăm bằng chữ bên phải nhãn. */
  showValue?: boolean;
  tone?: 'primary' | 'success' | 'warning';
  className?: string;
}

const PROGRESS_TONE = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
} as const;

/** Thanh tiến độ có nhãn và vai trò progressbar đầy đủ cho screen reader. */
export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = false,
  tone = 'primary',
  className,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  return (
    <div className={className}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        {showValue && <span className="text-xs font-bold tabular-nums text-ink">{pct}%</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className={cx(
            'h-full rounded-full transition-[width] duration-(--ds-duration-slow) ease-(--ds-ease-out) motion-reduce:transition-none',
            PROGRESS_TONE[tone]
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Khối xám nhấp nháy giữ chỗ trong lúc tải. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cx('animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none', className)}
    />
  );
}
