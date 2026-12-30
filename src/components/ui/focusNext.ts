// Keep the feedback and the next action together above the bottom mobile nav.
// Wait for React to mount the button, but don't scroll after a route change.
export function focusNext(ref: { current: HTMLButtonElement | null }) {
  requestAnimationFrame(() => {
    const button = ref.current;
    if (!button?.isConnected) return;
    const rect = button.getBoundingClientRect();
    const viewport = window.visualViewport?.height ?? window.innerHeight;
    const margin = window.innerWidth < 768 ? 106 : 28;
    button.focus({ preventScroll: true });
    if (rect.bottom > viewport - margin) {
      window.scrollBy({ top: rect.bottom - viewport + margin, behavior: 'instant' });
    }
  });
}
