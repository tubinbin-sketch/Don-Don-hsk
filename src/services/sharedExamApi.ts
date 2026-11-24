import { authenticatedFetchWithTokenRetry } from '../firebase';
import { SHARED_EXAM_PART_BYTES, type SharedExam, type SharedExamInput } from '../utils/sharedExam';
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

/** Tải một file lên kho đề chung theo từng phần 4 MB. Trả về mã file dạng "<gốc>~<số phần>". */
export async function uploadSharedExamFile(file: Blob, name: string, type: string): Promise<string> {
  const total = Math.max(1, Math.ceil(file.size / SHARED_EXAM_PART_BYTES));
  let base = '';
  for (let part = 0; part < total; part++) {
    const params = new URLSearchParams({ name, type, part: String(part) });
    if (base) params.set('base', base);
    const chunk = file.slice(part * SHARED_EXAM_PART_BYTES, (part + 1) * SHARED_EXAM_PART_BYTES);
    let res: Response | null = null;
    for (let attempt = 0; attempt < 2 && !res?.ok; attempt++) {
      res = await authenticatedFetchWithTokenRetry(`/api/shared-exam-files?${params}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: chunk,
      });
    }
    if (!res!.ok) throw new Error(await readError(res!, `Không tải được file ${name} (lỗi ${res!.status}).`));
    const data = await res!.json();
    base = String(data.base);
  }
  return `${base}~${total}`;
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

/** Tải file đề hoặc file nghe về bộ nhớ theo từng phần (không có đường link công khai). */
export async function fetchSharedExamFile(fileId: string, name: string): Promise<StoredFile> {
  const parts: Blob[] = [];
  let total = 1;
  let type = '';
  for (let part = 0; part < total; part++) {
    const params = new URLSearchParams({ path: fileId, part: String(part) });
    const res = await authenticatedFetchWithTokenRetry(`/api/shared-exam-file?${params}`);
    if (!res.ok) throw new Error(await readError(res, 'Không tải được file.'));
    total = Math.max(1, Number(res.headers.get('X-Part-Count')) || 1);
    type ||= res.headers.get('Content-Type') || '';
    parts.push(await res.blob());
  }
  const blob = new Blob(parts, { type });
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
