import React, { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, CheckCircle2, Info, RefreshCw, X, XCircle } from 'lucide-react';
import { cx } from './cx';
import { Button } from './Button';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

const TOAST_STYLE: Record<ToastTone, { ring: string; icon: LucideIcon; label: string }> = {
  success: { ring: 'border-success/40', icon: CheckCircle2, label: 'Thành công' },
  error: { ring: 'border-danger/40', icon: XCircle, label: 'Lỗi' },
  warning: { ring: 'border-warning/40', icon: AlertTriangle, label: 'Cảnh báo' },
  info: { ring: 'border-highlight/40', icon: Info, label: 'Thông tin' },
};

export interface ToastProps {
  message: string;
  tone?: ToastTone;
  /** Tự đóng sau bao nhiêu mili giây. Đặt 0 để giữ cho tới khi người dùng đóng. */
  duration?: number;
  onDismiss?: () => void;
}

/**
 * Thông báo nổi. Dùng `role="alert"` cho lỗi (ngắt lời screen reader ngay)
 * và `role="status"` cho phần còn lại (đọc khi rảnh), đúng mức độ khẩn.
 */
export function Toast({ message, tone = 'info', duration = 4000, onDismiss }: ToastProps) {
  const style = TOAST_STYLE[tone];
  const Icon = style.icon;

  useEffect(() => {
    if (!duration || !onDismiss) return;
    const t = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(t);
  }, [duration, onDismiss]);

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={cx(
        'pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl border bg-surface p-3',
        'shadow-(--ds-shadow-overlay) animate-rise-in motion-reduce:animate-none',
        style.ring
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-ink">
        <span className="sr-only">{style.label}: </span>
        {message}
      </p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="-m-1 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-subtle hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Khung xếp các toast ở góc dưới, luôn nằm trên thanh điều hướng. */
export function ToastViewport({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-(--ds-z-toast) flex flex-col items-center gap-2 p-3 pb-[calc(var(--page-bottom-gap)+0.5rem)] sm:items-end lg:pb-4"
      aria-live="polite"
    >
      {children}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  /** Nói rõ chuyện gì hỏng và làm gì tiếp, không chỉ "Đã xảy ra lỗi". */
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

/** Trạng thái lỗi trong khung nội dung, kèm lối thoát cho người dùng. */
export function ErrorState({
  title = 'Không tải được nội dung',
  description,
  onRetry,
  retryLabel = 'Thử lại',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center gap-3 rounded-2xl border border-danger/30 bg-surface p-6 text-center',
        className
      )}
    >
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-danger">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <h3 className="text-base font-bold text-ink">{title}</h3>
        <p className="mt-1 text-sm text-ink-muted">{description}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" icon={RefreshCw} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export interface TooltipProps {
  /** Nội dung gợi ý. Ngắn gọn, một câu. */
  content: string;
  children: React.ReactElement;
  side?: 'top' | 'bottom';
}

/**
 * Gợi ý hiện khi di chuột hoặc focus bàn phím.
 * Không dùng tooltip để chứa thông tin bắt buộc — trên cảm ứng nó khó mở.
 */
export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  const [open, setOpen] = useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className={cx(
            'pointer-events-none absolute left-1/2 z-(--ds-z-tooltip) -translate-x-1/2 whitespace-nowrap',
            'rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-ink',
            'shadow-(--ds-shadow-raised)',
            side === 'top' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
}
