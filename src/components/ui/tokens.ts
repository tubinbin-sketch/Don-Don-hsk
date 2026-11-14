/**
 * Bảng tra biến thể dùng chung cho mọi control.
 *
 * Trước đây mỗi nút tự viết chuỗi class riêng — 532 thẻ <button> với 236 kiểu
 * khác nhau. Mọi quyết định thị giác của control giờ nằm ở một chỗ duy nhất
 * này, nên đổi một dòng ở đây là cả app đổi theo.
 */

/** Kích thước control: cao tối thiểu đủ vùng chạm theo WCAG 2.5.5. */
export const CONTROL_SIZE = {
  /** 36px — chỉ dùng cho chip/nhãn phụ, luôn nằm cạnh control lớn hơn. */
  sm: 'min-h-9 px-2.5 text-[13px] gap-1.5 rounded-lg',
  /** 44px — mặc định, đạt chuẩn vùng chạm. */
  md: 'min-h-11 px-3.5 text-sm gap-2 rounded-xl',
  /** 52px — hành động chính ở vùng ngón tay cái trên điện thoại. */
  lg: 'min-h-[3.25rem] px-5 text-base gap-2.5 rounded-2xl',
} as const;

export type ControlSize = keyof typeof CONTROL_SIZE;

/** Biến thể màu, đặt tên theo vai trò chứ không theo màu cụ thể. */
export const BUTTON_VARIANT = {
  /** Hành động chính của màn hình. Mỗi khung chỉ nên có một nút primary. */
  primary: 'bg-primary text-on-primary hover:bg-primary-hover border border-transparent',
  /** Hành động phụ, vẫn nổi trên nền. */
  secondary: 'bg-surface-2 text-ink hover:bg-primary-soft border border-border',
  /** Viền mảnh, dùng khi đứng cạnh nút primary. */
  outline: 'bg-transparent text-ink hover:bg-surface-2 border border-border-strong',
  /** Không nền, cho hành động ít quan trọng hoặc nút icon trong thanh công cụ. */
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-2 hover:text-ink border border-transparent',
  /** Hành động phá hủy: xóa, đặt lại, thoát. Luôn kèm bước xác nhận. */
  danger: 'bg-danger text-white hover:brightness-110 border border-transparent',
  /** Xác nhận tích cực: nộp bài, đánh dấu đã thuộc. */
  success: 'bg-success text-white hover:brightness-110 border border-transparent',
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANT;

/**
 * Nền tảng chung: canh giữa, con trỏ, chuyển động ngắn, viền focus rõ.
 * `focus-visible` chứ không phải `focus` để người dùng chuột không thấy viền.
 */
export const CONTROL_BASE =
  'inline-flex items-center justify-center font-semibold cursor-pointer select-none ' +
  'transition-[background-color,color,border-color,box-shadow,transform] duration-(--ds-duration-fast) ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ' +
  'active:translate-y-px active:scale-[0.97] ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:hover:bg-inherit ' +
  'motion-reduce:transition-none motion-reduce:active:translate-y-0';

/** Ô nhập liệu: cùng chiều cao và bo góc với nút cùng cỡ. */
export const INPUT_BASE =
  'w-full bg-surface text-ink placeholder:text-ink-subtle border border-border ' +
  'transition-[border-color,box-shadow] duration-(--ds-duration-fast) ' +
  'focus:outline-none focus:border-border-strong focus:ring-2 focus:ring-focus/40 ' +
  'disabled:opacity-60 disabled:cursor-not-allowed';

/** Sắc thái cho Badge — chỉ màu thôi chưa đủ, luôn đi kèm chữ. */
export const BADGE_TONE = {
  neutral: 'bg-surface-2 text-ink-muted border-border',
  primary: 'bg-primary-soft text-primary-text border-primary/30',
  success: 'bg-success-soft text-success border-success/30',
  warning: 'bg-warning/15 text-warning border-warning/30',
  danger: 'bg-accent-soft text-accent border-accent/30',
  info: 'bg-highlight/15 text-highlight border-highlight/30',
} as const;

export type BadgeTone = keyof typeof BADGE_TONE;
