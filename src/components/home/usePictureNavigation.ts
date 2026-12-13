import { useRef, type KeyboardEvent, type TouchEvent } from 'react';

/** Gestures shared by the dashboard preview and full picture reader. */
export function usePictureNavigation(move: (direction: number) => void) {
  const touch = useRef<{ x: number; y: number } | null>(null);

  function onKeyDown(event: KeyboardEvent) {
    if (event.target instanceof HTMLSelectElement || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  const swipe = {
    onTouchStart({ touches }: TouchEvent) {
      touch.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
    },
    onTouchCancel() { touch.current = null; },
    onTouchEnd({ changedTouches }: TouchEvent) {
      if (!touch.current) return;
      const dx = changedTouches[0].clientX - touch.current.x;
      const dy = changedTouches[0].clientY - touch.current.y;
      touch.current = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
    },
  };
  return { onKeyDown, swipe };
}
