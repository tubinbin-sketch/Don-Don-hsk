/**
 * Một nhận diện, hai chế độ: Sáng (nền giấy ấm + cam trống) và Tối.
 *
 * Các bản trước có 5 chủ đề. Mã chủ đề cũ còn nằm trong localStorage của người
 * dùng, nên vẫn được nhận và quy về một trong hai chế độ thay vì bị bỏ qua.
 * public/theme-init.js dùng cùng bảng này để đặt chủ đề trước lần vẽ đầu tiên.
 */
export const THEME_STORAGE_KEY = 'hanu_ui_theme';
export const LIGHT_THEME_ID = 'daylight-pearl';
export const DARK_THEME_ID = 'classic';
export const JADE_THEME_ID = 'jade-pearl';
export const SAKURA_THEME_ID = 'sakura-pearl';
export const SKY_THEME_ID = 'sky-pearl';
export const BURGUNDY_THEME_ID = 'burgundy-pearl';

/** Các chủ đề người học chọn được, theo thứ tự hiển thị trong Cài đặt. */
export const SELECTABLE_THEME_IDS = [
  LIGHT_THEME_ID,
  SAKURA_THEME_ID,
  JADE_THEME_ID,
  SKY_THEME_ID,
  BURGUNDY_THEME_ID,
  DARK_THEME_ID,
] as const;

/** Chủ đề nền sáng. Mọi luật CSS dành cho nền sáng phải liệt kê đủ các mã này. */
export const LIGHT_THEME_IDS = [LIGHT_THEME_ID, SAKURA_THEME_ID, JADE_THEME_ID, SKY_THEME_ID, BURGUNDY_THEME_ID] as const;

export function isLightThemeId(id: string): boolean {
  return (LIGHT_THEME_IDS as readonly string[]).includes(id);
}

const LEGACY_TO_MODE: Record<string, string> = {
  'jade-pearl': JADE_THEME_ID,
  'sakura-pearl': SAKURA_THEME_ID,
  'sky-pearl': SKY_THEME_ID,
  'burgundy-pearl': BURGUNDY_THEME_ID,
  'daylight-pearl': LIGHT_THEME_ID,
  'halora-sage': LIGHT_THEME_ID,
  'minimal-ink': LIGHT_THEME_ID,
  classic: DARK_THEME_ID,
  'warm-amber': DARK_THEME_ID,
  'moon-night': DARK_THEME_ID,
  'bamboo-jade': DARK_THEME_ID,
  'classic-amber': DARK_THEME_ID,
  'midnight-ios': DARK_THEME_ID,
  'warm-crimson': DARK_THEME_ID,
};

/** Chủ đề đã lưu (kể cả mã cũ) thắng; chưa lưu thì theo cài đặt sáng/tối của máy. */
export function resolveThemeId(stored: string | null | undefined, prefersDark: boolean): string {
  const known = stored ? LEGACY_TO_MODE[stored] : undefined;
  if (known) return known;
  return prefersDark ? DARK_THEME_ID : LIGHT_THEME_ID;
}

export function systemPrefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}
