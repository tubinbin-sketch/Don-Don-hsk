import { authenticatedFetchWithTokenRetry } from '../firebase';
import type { ClassExam, ClassExamInput } from '../utils/classExam';
import type { StoredFile } from './personalExamStore';

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return typeof data?.error === 'string' ? data.error : fallback;
  } catch {
    return fallback;
  }
}

const base = (classId: string) => `/api/classes/${encodeURIComponent(classId)}`;

export async function listClassExams(classId: string): Promise<{ exams: ClassExam[]; role: 'teacher' | 'student' }> {
  const res = await authenticatedFetchWithTokenRetry(`${base(classId)}/exams`);
  if (!res.ok) throw new Error(await readError(res, 'Không tải được đề của lớp.'));
  const data = await res.json();
  return { exams: Array.isArray(data?.exams) ? data.exams : [], role: data?.role === 'teacher' ? 'teacher' : 'student' };
}

function uploadType(file: File): string {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'application/pdf';
  if (/\.m4a$/i.test(file.name)) return 'audio/mp4';
  if (/\.wav$/i.test(file.name)) return 'audio/wav';
  if (/\.ogg$/i.test(file.name)) return 'audio/ogg';
  return 'audio/mpeg';
}

/** Tải một file lên kho của lớp. Trả về mã file. */
export async function uploadClassExamFile(classId: string, file: File): Promise<string> {
  const type = uploadType(file);
  const params = new URLSearchParams({ name: file.name, type });
  const res = await authenticatedFetchWithTokenRetry(`${base(classId)}/exam-files?${params}`, {
    method: 'POST',
    headers: { 'Content-Type': type },
    body: file,
  });
  if (!res.ok) throw new Error(await readError(res, `Không tải được file ${file.name}.`));
  const data = await res.json();
  return String(data.fileId);
}

export async function saveClassExams(classId: string, collectionName: string, tests: ClassExamInput[]): Promise<number> {
  const res = await authenticatedFetchWithTokenRetry(`${base(classId)}/exams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collectionName, tests }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Không lưu được đề.'));
  const data = await res.json();
  return Array.isArray(data?.saved) ? data.saved.length : 0;
}

export async function deleteClassExam(classId: string, examId: string): Promise<void> {
  const res = await authenticatedFetchWithTokenRetry(`${base(classId)}/exams/${encodeURIComponent(examId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await readError(res, 'Không xóa được đề.'));
}

/** Tải file đề hoặc file nghe về bộ nhớ (không có đường link công khai). */
export async function fetchClassExamFile(classId: string, fileId: string, name: string): Promise<StoredFile> {
  const res = await authenticatedFetchWithTokenRetry(
    `${base(classId)}/exam-file?path=${encodeURIComponent(fileId)}`
  );
  if (!res.ok) throw new Error(await readError(res, 'Không tải được file.'));
  const blob = await res.blob();
  return { id: fileId, name, type: blob.type, size: blob.size, blob };
}
