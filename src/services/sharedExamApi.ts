import { authenticatedFetchWithTokenRetry } from '../firebase';
import type { SharedExam, SharedExamInput } from '../utils/sharedExam';
import type { StoredFile } from './personalExamStore';

export interface SharedExamList {
  exams: SharedExam[];
  canUpload: boolean;
  uid: string;
  isAdmin: boolean;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return typeof data?.error === 'string' ? data.error : fallback;
  } catch {
    return fallback;
  }
}

export async function listSharedExams(): Promise<SharedExamList> {
  const res = await authenticatedFetchWithTokenRetry('/api/shared-exams');
  if (!res.ok) throw new Error(await readError(res, 'Không tải được đề HSK chung.'));
  const data = await res.json();
  return {
    exams: Array.isArray(data?.exams) ? data.exams : [],
    canUpload: data?.canUpload === true,
    uid: String(data?.uid || ''),
    isAdmin: data?.isAdmin === true,
  };
}

/** Tải một file lên kho đề chung. Trả về mã file. */
export async function uploadSharedExamFile(file: Blob, name: string, type: string): Promise<string> {
  const params = new URLSearchParams({ name, type });
  const res = await authenticatedFetchWithTokenRetry(`/api/shared-exam-files?${params}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) throw new Error(await readError(res, `Không tải được file ${name}.`));
  const data = await res.json();
  return String(data.fileId);
}

export async function saveSharedExams(collectionName: string, tests: SharedExamInput[]): Promise<number> {
  const res = await authenticatedFetchWithTokenRetry('/api/shared-exams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collectionName, tests }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Không lưu được đề.'));
  const data = await res.json();
  return Array.isArray(data?.saved) ? data.saved.length : 0;
}

export async function deleteSharedExam(examId: string): Promise<void> {
  const res = await authenticatedFetchWithTokenRetry(`/api/shared-exams/${encodeURIComponent(examId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await readError(res, 'Không xóa được đề.'));
}

/** Tải file đề hoặc file nghe về bộ nhớ (không có đường link công khai). */
export async function fetchSharedExamFile(fileId: string, name: string): Promise<StoredFile> {
  const res = await authenticatedFetchWithTokenRetry(`/api/shared-exam-file?path=${encodeURIComponent(fileId)}`);
  if (!res.ok) throw new Error(await readError(res, 'Không tải được file.'));
  const blob = await res.blob();
  return { id: fileId, name, type: blob.type, size: blob.size, blob };
}

/**
 * Đọc file PDF một lần, rồi cắt từng dải trang from..to (đếm từ 1) thành file PDF mới.
 * File sách scan có thể nặng hàng chục MB, nên không đọc lại cho mỗi đề.
 */
export async function createPdfSplitter(file: Blob): Promise<(from: number, to: number) => Promise<Blob>> {
  const { PDFDocument } = await import('pdf-lib');
  const source = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  const last = source.getPageCount();
  return async (from: number, to: number) => {
    const start = Math.min(Math.max(1, from), last);
    const end = Math.min(Math.max(start, to), last);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(
      source,
      Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i)
    );
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return new Blob([bytes as BlobPart], { type: 'application/pdf' });
  };
}
