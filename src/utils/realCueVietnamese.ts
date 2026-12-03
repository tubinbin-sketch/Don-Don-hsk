import {
  isPlaceholderOrMissingTranslationVi,
  type ParsedSubtitleCue,
} from './don_don_hsk_youtube_openquiz_engine';

const VI_DIACRITICS = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i;

// Từ tiếng Việt thông dụng khi gõ không dấu, để nhận ra câu người dùng tự gõ.
const VI_UNACCENTED_WORDS = new Set(
  (
    'toi ban anh em chi co khong chua roi da dang se la cua va voi cho cung nhung mot hai ' +
    'nay kia do ai gi sao nao dau duoc lam di den ve an uong hoc yeu thuong nguoi minh ' +
    'chung ta ho no vui buon nhieu qua lai ra vao trong ngoai hen gap noi biet muon can'
  ).split(' ')
);

export function looksLikeVietnamese(text: string): boolean {
  const t = text.trim();
  if (!t || /[一-鿿]/.test(t)) return false;
  if (VI_DIACRITICS.test(t)) return true;
  const words = t.toLowerCase().match(/[a-z]+/g) || [];
  const hits = words.filter((w) => VI_UNACCENTED_WORDS.has(w)).length;
  return words.length > 0 && hits >= 2 && hits / words.length >= 0.5;
}

/**
 * Nghĩa tiếng Việt thật của câu (AI, phụ đề gốc, hoặc câu người dùng tự gõ bằng tiếng Việt).
 * Bản ghép từng từ cục bộ trả về '' để UI để trống thay vì hiển thị nghĩa sai.
 */
export function realCueVietnamese(cue: ParsedSubtitleCue): string {
  const vi = (cue.translationVi || '').trim();
  if (isPlaceholderOrMissingTranslationVi(vi)) return '';
  if (!cue.isAutoTranslatedLocally) return vi;
  const src = (cue.sourceText || '').trim();
  return src && src === vi && looksLikeVietnamese(src) ? vi : '';
}

/** Ghép kết quả server: câu đã có nghĩa thật thì giữ, chỉ thay câu chưa có nghĩa thật. */
export function mergeServerCuesKeepingRealVietnamese(
  prevCues: ParsedSubtitleCue[],
  serverCues: ParsedSubtitleCue[]
): ParsedSubtitleCue[] {
  return serverCues.map((serverCue, i) => {
    const prevCue = prevCues[i];
    if (!prevCue) return serverCue;
    const prevVi = realCueVietnamese(prevCue);
    if (!prevVi || realCueVietnamese(serverCue)) return serverCue;
    return { ...serverCue, translationVi: prevVi, isAutoTranslatedLocally: false };
  });
}
