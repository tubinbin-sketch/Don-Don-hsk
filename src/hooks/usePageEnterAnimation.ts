import { useEffect, useRef } from 'react';

/**
 * Hiệu ứng vào trang khi đổi URL, chạy bằng Web Animations API.
 *
 * Trước đây vùng nội dung được gắn `key={location.pathname}` để CSS animation
 * chạy lại, nhưng cách đó tháo và dựng lại toàn bộ cây trang ở mỗi lần đổi URL
 * (mất state, tải lại dữ liệu). Hook này chỉ chạy animation trên phần tử sẵn có.
 */
export function usePageEnterAnimation<T extends HTMLElement>(pathname: string) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const animation = el.animate(
      [
        { opacity: 0, transform: 'translateY(10px) scale(0.99)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
      { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    return () => animation.cancel();
  }, [pathname]);

  return ref;
}
