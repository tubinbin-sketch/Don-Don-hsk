/** Read the original once. Page numbers shown to users are one-based and inclusive. */
export async function openExamPdf(file: Blob, { keepProtectedOriginal = false } = {}) {
  const { PDFDocument } = await import('pdf-lib');
  // Read only the page tree here. This option does not decrypt a protected PDF.
  const source = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true }).catch(() => {
    throw new Error('Không đọc được số trang. Hãy kiểm tra file PDF rồi thử lại.');
  });
  if (source.isEncrypted && !keepProtectedOriginal) {
    throw new Error('PDF có bảo vệ. Hãy dùng bản có quyền chia sẻ và không có bảo vệ để đăng lên kho chung.');
  }
  const pageCount = source.getPageCount();
  if (pageCount < 1) throw new Error('File PDF không có trang nào.');

  const validateRange = (from: number, to: number) => {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > pageCount) {
      throw new Error(`Khoảng trang phải nằm trong 1–${pageCount} và trang cuối không được nhỏ hơn trang đầu.`);
    }
  };

  return {
    pageCount,
    protected: source.isEncrypted,
    validateRange,
    async slice(from: number, to: number): Promise<Blob> {
      validateRange(from, to);
      if (from === 1 && to === pageCount) return file;
      if (source.isEncrypted) throw new Error('Không thể tách trang từ PDF có bảo vệ.');
      const out = await PDFDocument.create();
      const pages = await out.copyPages(source, Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i));
      pages.forEach((page) => out.addPage(page));
      return new Blob([await out.save() as BlobPart], { type: 'application/pdf' });
    },
  };
}
