import React from 'react';

/**
 * Placeholder shown while a page's code is loading. It mirrors the usual page
 * shape (toolbar, tabs, content cards) so the layout doesn't jump when the
 * real content arrives.
 */
export function PageSkeleton({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="space-y-4 animate-fade-in">
      <span className="sr-only">{label}</span>
      <div className="skeleton h-14" />
      <div className="flex gap-2">
        <div className="skeleton h-9 w-32" />
        <div className="skeleton h-9 w-28" />
        <div className="skeleton h-9 w-36" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="skeleton h-48" />
        <div className="skeleton h-48" />
        <div className="skeleton h-48" />
      </div>
      <div className="skeleton h-32" />
    </div>
  );
}

/**
 * Home placeholder shaped like the bento grid, shown while the signed-in
 * session is still being restored so the cards don't pop in one by one.
 */
export function HomeSkeleton({ label = 'Đang tải trang chủ…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="home-skeleton"
      className="flex flex-col gap-6 animate-fade-in"
    >
      <span className="sr-only">{label}</span>
      <div className="skeleton skeleton-shimmer h-28 rounded-[28px]" />
      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="skeleton skeleton-shimmer h-64 rounded-2xl lg:col-span-7" />
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="skeleton skeleton-shimmer h-30 rounded-2xl" />
          <div className="skeleton skeleton-shimmer h-30 rounded-2xl" />
        </div>
        <div className="skeleton skeleton-shimmer h-40 rounded-2xl lg:col-span-12" />
        <div className="skeleton skeleton-shimmer h-36 rounded-2xl lg:col-span-4" />
        <div className="skeleton skeleton-shimmer h-36 rounded-2xl lg:col-span-8" />
        <div className="skeleton skeleton-shimmer h-44 rounded-2xl lg:col-span-5" />
        <div className="skeleton skeleton-shimmer h-44 rounded-2xl lg:col-span-7" />
      </div>
    </div>
  );
}
