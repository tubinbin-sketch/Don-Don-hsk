/**
 * Cấp độ HSK mà ứng dụng dạy: chỉ HSK 1–6.
 *
 * HSK 7–9 (bậc cao cấp) không còn xuất hiện trong giao diện học — không có bộ
 * lọc, lộ trình, thống kê hay bài tập cho bậc này. Riêng kho Từ điển vẫn tra
 * được những từ thuộc bậc đó, nhưng hiển thị dưới nhãn "Mở rộng / Nâng cao"
 * thay vì "HSK 7-9", vì chúng là từ mở rộng chứ không phải cấp đang dạy.
 */
export const ACTIVE_HSK_LEVELS = [1, 2, 3, 4, 5, 6] as const;

export type ActiveHskLevel = (typeof ACTIVE_HSK_LEVELS)[number];

/** Cấp cao nhất đang dạy; dùng khi phải hạ cấp dữ liệu cũ. */
export const MAX_ACTIVE_HSK_LEVEL = 6;

/** Nhãn hiển thị cho từ trong kho Từ điển vượt quá HSK 6. */
export const EXTENDED_LEVEL_LABEL = 'Mở rộng / Nâng cao';

export function isActiveHskLevel(level: number): level is ActiveHskLevel {
  return Number.isInteger(level) && level >= 1 && level <= MAX_ACTIVE_HSK_LEVEL;
}

/**
 * Hạ một cấp bất kỳ về khoảng đang dạy. Người dùng cũ có thể đang lưu cấp 7, 8
 * hoặc 9 trong localStorage; nếu giữ nguyên thì bộ lọc sẽ không khớp gì và
 * trang hiện ra trống trơn, nên quy về HSK 6.
 */
export function clampToActiveHskLevel(level: number | undefined | null): ActiveHskLevel {
  const value = Number(level);
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(MAX_ACTIVE_HSK_LEVEL, Math.trunc(value)) as ActiveHskLevel;
}

/**
 * Nhãn cấp cho kho Từ điển: HSK 1–6 giữ nguyên, trên đó là từ mở rộng, 0 là từ ngoài danh mục HSK.
 */
export function dictionaryLevelLabel(level: number): string {
  if (!Number.isFinite(level) || level <= 0) return 'Từ điển mở rộng';
  return level > MAX_ACTIVE_HSK_LEVEL ? EXTENDED_LEVEL_LABEL : `HSK ${level}`;
}

/** Nhãn ngắn cho chip lọc, tránh làm vỡ hàng trên điện thoại. */
export function dictionaryLevelShortLabel(level: number): string {
  if (!Number.isFinite(level) || level <= 0) return 'Mở rộng';
  return level > MAX_ACTIVE_HSK_LEVEL ? 'Mở rộng' : `HSK ${level}`;
}

/**
 * Chuỗi cấp đã lưu ("HSK 7-9", "HSK 8"…) quy về chuỗi cấp đang dạy.
 * Trả về null khi không phải chuỗi cấp hợp lệ.
 */
export function normalizeStoredLevelLabel(stored: string): string | null {
  if (stored === 'all') return 'all';
  const match = /^HSK\s*(\d)/.exec(stored.trim());
  if (!match) return null;
  return `HSK ${clampToActiveHskLevel(Number(match[1]))}`;
}
