/**
 * Vị trí ô tra từ neo ngay dưới từ được chạm trong phụ đề.
 *
 * Mọi toạ độ tính theo khung chứa (position: relative). Ô được canh giữa theo
 * từ, nhưng không tràn ra ngoài khung; mũi nhọn luôn chỉ đúng vào giữa từ.
 * Khung hẹp hơn `minContainerWidth` (điện thoại) thì trả về `null` để nơi gọi
 * hiện ô trải hết bề ngang dưới câu như cũ.
 */
export interface AnchorBox {
  /** Mép trái của từ so với khung. */
  left: number;
  width: number;
  /** Mép dưới của từ so với khung. */
  bottom: number;
}

export interface PopoverPlacement {
  left: number;
  top: number;
  width: number;
  /** Vị trí mũi nhọn tính từ mép trái của ô. */
  caretLeft: number;
}

export function placeAnchoredPopover(
  anchor: AnchorBox,
  containerWidth: number,
  opts: { popoverWidth?: number; gap?: number; minContainerWidth?: number; caretInset?: number } = {}
): PopoverPlacement | null {
  const popoverWidth = opts.popoverWidth ?? 360;
  const gap = opts.gap ?? 8;
  const minContainerWidth = opts.minContainerWidth ?? 480;
  const caretInset = opts.caretInset ?? 16;
  if (!(containerWidth >= minContainerWidth)) return null;
  if (![anchor.left, anchor.width, anchor.bottom].every(Number.isFinite)) return null;

  const width = Math.min(popoverWidth, containerWidth);
  const center = anchor.left + anchor.width / 2;
  const left = Math.max(0, Math.min(center - width / 2, containerWidth - width));
  const caretLeft = Math.max(caretInset, Math.min(center - left, width - caretInset));
  return { left: Math.round(left), top: Math.round(anchor.bottom + gap), width, caretLeft: Math.round(caretLeft) };
}
