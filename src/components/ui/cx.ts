/**
 * Nối danh sách class, bỏ qua giá trị rỗng/false/undefined.
 * Nhỏ gọn, không cần thêm thư viện (clsx/cva) vào dự án.
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
