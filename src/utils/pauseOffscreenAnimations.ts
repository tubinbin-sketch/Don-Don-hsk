/**
 * Dừng các animation trang trí vô hạn khi phần tử nằm ngoài khung nhìn.
 *
 * Trình duyệt vẫn tính khung hình cho animation CSS kể cả khi phần tử đã cuộn
 * khỏi màn hình, nên sao nhấp nháy, cánh hoa, mây... tốn pin trên điện thoại.
 * Module này gắn `data-anim-off` khi phần tử khuất, CSS trong index.css đặt
 * `animation-play-state: paused` cho nó và con cháu. Không phải sửa component nào:
 * MutationObserver tự bắt phần tử mới mà React gắn vào.
 */

/** Lớp có animation vô hạn thuần trang trí (xem index.css). */
export const DECORATIVE_ANIMATION_SELECTOR = [
  '.ambient-sun-pulse',
  '.ambient-cloud-drift',
  '.ambient-cloud-drift-slow',
  '.ambient-leaf-sway',
  '.ambient-light-mote',
  '.companion-idle-breathe',
  '.companion-eye-blink',
  '.panda-anim',
  '.panda-eyes-blink',
  '.panda-think',
  '.panda-sleep',
  '.banner-cloud-slow',
  '.banner-cloud-fast',
  '.banner-bamboo-sway',
  '.banner-petal',
  '.banner-star-twinkle',
  '.flame-flicker',
  '.cta-pulse-glow',
  '.hanzi-sparkle-dot',
  '.progress-shimmer',
  '.cc-lantern',
  '.cc-cloud',
  '.cc-petal',
  '.skill-float',
  '.skill-orbit',
  '.skill-gradient-text',
].join(',');

const OFF_ATTR = 'data-anim-off';

export function initPauseOffscreenAnimations(root: ParentNode = document): () => void {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return () => {};
  }

  const observed = new WeakSet<Element>();

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) entry.target.removeAttribute(OFF_ATTR);
        else entry.target.setAttribute(OFF_ATTR, '');
      }
    },
    // Lề 200px: chạy lại trước khi phần tử vào hẳn khung nhìn, không thấy giật.
    { rootMargin: '200px 0px' }
  );

  const observe = (el: Element) => {
    if (observed.has(el)) return;
    observed.add(el);
    io.observe(el);
  };

  const scan = (node: ParentNode) => {
    if (node instanceof Element && node.matches(DECORATIVE_ANIMATION_SELECTOR)) observe(node);
    node.querySelectorAll(DECORATIVE_ANIMATION_SELECTOR).forEach(observe);
  };

  scan(root);

  const mo = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node instanceof Element) scan(node);
      });
      record.removedNodes.forEach((node) => {
        if (!(node instanceof Element)) return;
        // Bỏ theo dõi để IntersectionObserver không giữ phần tử đã tháo.
        const gone = node.matches(DECORATIVE_ANIMATION_SELECTOR) ? [node] : [];
        node.querySelectorAll(DECORATIVE_ANIMATION_SELECTOR).forEach((el) => gone.push(el));
        for (const el of gone) {
          if (!el.isConnected) {
            io.unobserve(el);
            observed.delete(el);
          }
        }
      });
    }
  });
  mo.observe(root instanceof Document ? root.documentElement : (root as Node), {
    childList: true,
    subtree: true,
  });

  return () => {
    mo.disconnect();
    io.disconnect();
  };
}
