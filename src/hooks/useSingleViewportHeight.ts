import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';

/** Lề dưới của khung <main> — đã gồm thanh điều hướng dưới và safe-area. */
function pageBottomPadding(node: HTMLElement): number {
  const main = node.closest('main');
  if (!main) return 80;
  const value = Number.parseFloat(window.getComputedStyle(main).paddingBottom);
  return Number.isFinite(value) ? value : 80;
}

/**
 * Khóa một khối nội dung vừa đúng khoảng trống còn lại của khung nhìn.
 *
 * Thay vì ước lượng bằng calc() cố định, hook đo trực tiếp: lấy chiều cao khung
 * nhìn trừ đi khoảng cách từ đỉnh trang tới khối và trừ mọi thứ nằm dưới khối
 * (lề trang, thanh điều hướng dưới). Nhờ vậy khối không bao giờ bị thanh điều
 * hướng che và trang không sinh thanh cuộn dọc.
 *
 * Chỉ áp dụng dưới `maxWidth` (mặc định là dưới lg); từ lg trở lên trả về null
 * để bố cục nhiều cột giữ nguyên chiều cao tự nhiên.
 */
export type BottomSpaceMode =
  /** Mọi thứ nằm sau khối đều là lề trang (dùng khi khối là nội dung cuối trang). */
  | 'page-tail'
  /** Chỉ trừ lề dưới của khung <main> (dùng khi còn nội dung khác nằm dưới khối). */
  | 'page-padding';

export function useSingleViewportHeight<T extends HTMLElement>(
  enabled: boolean,
  bottomSpace: BottomSpaceMode = 'page-tail',
  maxWidth = 1024
): { ref: MutableRefObject<T | null>; height: number | null } {
  const ref = useRef<T | null>(null);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setHeight(null);
      return;
    }
    const measure = () => {
      const node = ref.current;
      if (!node) return;
      if (window.innerWidth >= maxWidth) {
        setHeight(null);
        return;
      }
      // Bỏ chiều cao đã gán để đo lại từ chiều cao tự nhiên, tránh khóa vào số cũ.
      const previousInline = node.style.height;
      node.style.height = '';
      const topInDoc = node.getBoundingClientRect().top + window.scrollY;
      const below =
        bottomSpace === 'page-tail'
          ? Math.max(0, document.documentElement.scrollHeight - (topInDoc + node.offsetHeight))
          : pageBottomPadding(node);
      node.style.height = previousInline;
      const next = Math.floor(window.innerHeight - topInDoc - below);
      setHeight(Number.isFinite(next) && next > 280 ? next : null);
    };
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [enabled, bottomSpace, maxWidth]);

  return { ref, height };
}
