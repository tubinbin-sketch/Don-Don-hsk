import { useEffect } from 'react';

/** Reveal the sections below the fold once. Later additions remain visible by default. */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motion?.matches || typeof IntersectionObserver === 'undefined') return;

    const pending = Array.from(document.querySelectorAll<HTMLElement>('.reveal:not(.is-visible)'))
      .filter((node) => node.getBoundingClientRect().top >= window.innerHeight);
    if (!pending.length) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        target.classList.add('is-visible');
        target.removeAttribute('data-reveal-pending');
        observer.unobserve(target);
      });
    }, { rootMargin: '0px 0px 48px 0px' });
    pending.forEach((node) => {
      node.setAttribute('data-reveal-pending', '');
      observer.observe(node);
    });
    const showAll = () => {
      observer.disconnect();
      pending.forEach((node) => node.removeAttribute('data-reveal-pending'));
    };
    motion?.addEventListener('change', showAll);
    return () => {
      showAll();
      motion?.removeEventListener('change', showAll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
