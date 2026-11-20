import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Dialog } from './Dialog';
import { Button } from './Button';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  testId?: string;
}

/**
 * Hộp thoại xác nhận bắt buộc cho mọi thao tác có tính phá hủy
 * (xóa, lưu trữ lớp, đặt lại dữ liệu, thu hồi quyền, thay đổi vai trò).
 */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  tone = 'danger',
  loading = false,
  testId = 'confirm-dialog',
}: ConfirmDialogProps) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={loading ? () => {} : onClose}
      title={title}
      maxWidthClass="max-w-md"
      testId={testId}
      closeOnOverlayClick={!loading}
    >
      <div className="rounded-3xl border border-border bg-surface p-6 shadow-(--ds-shadow-overlay)">
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              tone === 'danger'
                ? 'bg-accent-soft text-danger'
                : 'bg-primary-soft text-primary'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-ink leading-snug">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={loading}
            data-testid={`${testId}-cancel`}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            data-testid={`${testId}-confirm`}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
