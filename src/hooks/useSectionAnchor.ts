import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** The browser may resolve a fragment before its lazy-loaded page has mounted. */
export function useSectionAnchor(id: string, enabled = true) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!enabled || hash !== '#' + id) return;
    const node = document.getElementById(id);
    if (!node) return;
    if (node instanceof HTMLDetailsElement) node.open = true;
    const frame = requestAnimationFrame(() => {
      const target = node.querySelector('summary') || node;
      target.focus({ preventScroll: true });
      node.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [id, hash, enabled]);
}
