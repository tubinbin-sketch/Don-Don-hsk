import { useEffect } from 'react';

/**
 * Gắn class `is-visible` cho mọi phần tử `.reveal` khi cuộn tới.
 * Không có IntersectionObserver (hoặc người dùng giảm chuyển động) thì hiện ngay.
 */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.reveal:not(.is-visible)'));
    if (nodes.length === 0) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    nodes.forEach((n) => io.observe(n));
    // Dự phòng: trình thu thập/ảnh chụp không cuộn thì vẫn phải thấy nội dung.
    const fallback = window.setTimeout(() => nodes.forEach((n) => n.classList.add('is-visible')), 2500);
    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
