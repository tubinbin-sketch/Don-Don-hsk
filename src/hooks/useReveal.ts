import { useEffect } from 'react';

/** Reveal sections once they enter the viewport, keeping content readable without JS. */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motion?.matches || typeof IntersectionObserver === 'undefined') return;

    const observed = new Set<HTMLElement>();
    const show = (node: HTMLElement) => {
      node.classList.add('is-visible');
      node.removeAttribute('data-reveal-pending');
      observer.unobserve(node);
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) show(entry.target as HTMLElement);
      });
    }, { rootMargin: '0px 0px -24px 0px', threshold: 0 });

    const scan = () => {
      document.querySelectorAll<HTMLElement>('.reveal:not(.is-visible)').forEach((node) => {
        if (observed.has(node)) return;
        observed.add(node);
        node.setAttribute('data-reveal-pending', '');
        observer.observe(node);
      });
      observed.forEach((node) => {
        if (!node.isConnected) {
          observer.unobserve(node);
          observed.delete(node);
        }
      });
    };
    scan();
    const mutations = new MutationObserver(scan);
    mutations.observe(document.body, { childList: true, subtree: true });
    const showAll = () => {
      if (motion?.matches) observed.forEach(show);
    };
    motion?.addEventListener('change', showAll);

    return () => {
      observer.disconnect();
      mutations.disconnect();
      motion?.removeEventListener('change', showAll);
      observed.forEach((node) => node.removeAttribute('data-reveal-pending'));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
