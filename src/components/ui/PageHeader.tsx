import React from 'react';
import { Breadcrumbs, type BreadcrumbItem } from './Breadcrumbs';
import { cx } from './cx';

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Tiêu đề chuẩn hóa cho từng phân hệ DonDon HSK:
 * gồm breadcrumb, tiêu đề rõ ràng, mô tả mục đích và vùng hành động chính.
 */
export function PageHeader({
  title,
  description,
  breadcrumbs,
  meta,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header className={cx('mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 space-y-1.5">
        {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink leading-tight">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm sm:text-[15px] leading-relaxed text-ink-muted">
            {description}
          </p>
        )}
        {meta && <div className="pt-0.5 text-xs font-medium text-ink-subtle">{meta}</div>}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {actions}
        </div>
      )}
    </header>
  );
}
