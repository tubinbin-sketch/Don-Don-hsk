import { useEffect } from 'react';

const FLASHLIGHT_RADIUS = 255;
const POINTER_MOTION = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)';

// A change of input device or motion preference must also tear down active effects.
function whileEnabled(query: string, start: () => (() => void) | undefined) {
  const media = window.matchMedia(query);
  let cleanup: (() => void) | undefined;
  const sync = () => {
    cleanup?.();
    cleanup = media.matches ? start() : undefined;
  };
  sync();
  media.addEventListener('change', sync);
  return () => {
    media.removeEventListener('change', sync);
    cleanup?.();
  };
}

/**
 * Nguồn sáng con trỏ dùng chung cho mọi phần tử có thuộc tính [data-flashlight].
 * Khi chuột đi qua khe hở giữa 2 thẻ, cả 2 cạnh viền đối diện đều bắt cùng một tia sáng.
 */
export function usePointerFlashlight(selector = '[data-flashlight]', radius = FLASHLIGHT_RADIUS) {
  useEffect(() => whileEnabled(POINTER_MOTION, () => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<HTMLElement>();
    let pointer: { x: number; y: number } | null = null;
    let rafId = 0;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            visible.add(el);
          } else {
            visible.delete(el);
            el.style.setProperty('--fl-opacity', '0');
          }
        }
        schedule();
      },
      { rootMargin: '40px 0px' }
    );

    const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
    nodes.forEach((el) => io.observe(el));

    const clearAll = () => {
      pointer = null;
      visible.forEach((el) => el.style.setProperty('--fl-opacity', '0'));
    };

    const paint = () => {
      rafId = 0;
      if (!pointer) return;
      const targets = Array.from(visible);
      // Batch read tất cả rect trước để tránh layout thrashing
      const rects = targets.map((el) => el.getBoundingClientRect());

      for (let i = 0; i < targets.length; i++) {
        const el = targets[i];
        const rect = rects[i];
        const x = pointer.x - rect.left;
        const y = pointer.y - rect.top;
        const dx = Math.max(0, -x, x - rect.width);
        const dy = Math.max(0, -y, y - rect.height);
        const lit = Math.hypot(dx, dy) < radius;

        if (lit) {
          el.style.setProperty('--fl-x', `${x.toFixed(1)}px`);
          el.style.setProperty('--fl-y', `${y.toFixed(1)}px`);
          el.style.setProperty('--fl-opacity', '1');
        } else if (el.style.getPropertyValue('--fl-opacity') === '1') {
          el.style.setProperty('--fl-opacity', '0');
        }
      }
    };

    const schedule = () => {
      if (!rafId && pointer) {
        rafId = window.requestAnimationFrame(paint);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      pointer = { x: e.clientX, y: e.clientY };
      schedule();
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', clearAll);
    document.addEventListener('pointercancel', clearAll);
    window.addEventListener('blur', clearAll);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', clearAll);
      document.removeEventListener('pointercancel', clearAll);
      window.removeEventListener('blur', clearAll);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      for (const el of nodes) {
        el.style.removeProperty('--fl-opacity');
        el.style.removeProperty('--fl-x');
        el.style.removeProperty('--fl-y');
      }
    };
  }), [selector, radius]);
}

// Share one scroll frame for the illustration and the brush underline.
export function useHeroParallax(selector = '.academy-hero-art') {
  useEffect(() => whileEnabled(POINTER_MOTION + ' and (min-width: 761px)', () => {
    const art = document.querySelector<HTMLElement>(selector);
    const stroke = document.querySelector<SVGPathElement>('.ink-stroke-accent path');
    if (!art) return;
    let frame = 0;
    let last = -1;
    const update = () => {
      frame = 0;
      const y = Math.min(640, Math.max(0, window.scrollY));
      if (y === last) return;
      last = y;
      art.style.setProperty('--hero-parallax-y', (y * 0.14).toFixed(1) + 'px');
      stroke?.style.setProperty('stroke-dashoffset', String(Math.max(0, 0.82 - y / 170)));
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      art.style.removeProperty('--hero-parallax-y');
      stroke?.style.removeProperty('stroke-dashoffset');
    };
  }), [selector]);
}
