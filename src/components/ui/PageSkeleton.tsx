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
 * Home placeholder shaped like the lesson and practice sections, shown while the signed-in
 * session is still being restored so the cards don't pop in one by one.
 */
export function HomeSkeleton({ label = 'Đang tải trang chủ…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="home-skeleton"
      className="mx-auto w-full max-w-[73rem] flex flex-col gap-4 sm:gap-6 animate-fade-in"
    >
      <span className="sr-only">{label}</span>
      <div className="skeleton skeleton-shimmer h-12 rounded-2xl md:hidden" />
      <div className="skeleton skeleton-shimmer h-64 rounded-3xl sm:h-80" />
      <div className="grid gap-5 md:grid-cols-[1.85fr_1fr]">
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {[1, 2, 3].map(i => <div key={i} className="skeleton skeleton-shimmer h-40 sm:h-60 rounded-3xl"/>)}
        </div>
        <div className="skeleton skeleton-shimmer h-52 sm:h-60 rounded-3xl" />
      </div>
    </div>
  );
}
