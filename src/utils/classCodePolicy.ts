/**
 * Chính sách cho mã do giáo viên TỰ ĐẶT mới (mã lớp tự chọn khi tạo lớp,
 * mã học viên tự chọn khi cấp lại): tối thiểu 12 ký tự, có cả chữ và số,
 * ít nhất 6 ký tự khác nhau. Không áp ngược cho mã hiện có đang dùng —
 * học sinh vẫn vào lớp bằng mã cũ bình thường.
 *
 * Module nhỏ dùng chung cho client (src/firebase.ts) và server
 * (server/routes/classroomRoutes.ts) để hai phía không lệch chính sách.
 */
export const CUSTOM_CLASS_CODE_MIN_LENGTH = 12;

export function validateCustomClassCode(rawCode: string): { ok: boolean; error?: string } {
  const code = (rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (code.length < CUSTOM_CLASS_CODE_MIN_LENGTH || code.length > 32) {
    return {
      ok: false,
      error: `Mã tự đặt cần từ ${CUSTOM_CLASS_CODE_MIN_LENGTH} đến 32 ký tự để khó bị dò đoán. Hãy để hệ thống tự sinh mã hoặc đặt mã dài hơn.`,
    };
  }
  if (!/[A-Z]/.test(code) || !/[0-9]/.test(code)) {
    return {
      ok: false,
      error: 'Mã tự đặt cần có cả chữ cái và chữ số để khó bị dò đoán.',
    };
  }
  if (new Set(code.replace(/[-_]/g, '')).size < 6) {
    return {
      ok: false,
      error:
        'Mã tự đặt quá đơn giản (quá ít ký tự khác nhau). Hãy đặt mã đa dạng hơn hoặc để hệ thống tự sinh mã.',
    };
  }
  return { ok: true };
}
