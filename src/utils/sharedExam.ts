import {
  defaultRowsForLevel,
  expandRows,
  normalizeSheetAnswer,
  type HskVersion,
  type PersonalExam,
  type PersonalLevel,
  type SheetRow,
} from './personalExam';

/** Mỗi file của đề HSK chung (đề đã tách hoặc file nghe) tối đa 30 MB. */
export const SHARED_EXAM_MAX_FILE_BYTES = 30 * 1024 * 1024;
export const SHARED_EXAM_MAX_TESTS = 30;
/**
 * Vercel Functions từ chối thân yêu cầu lớn hơn khoảng 4,5 MB, nên file được gửi và tải về theo phần 4 MB.
 * Mã file dạng "shared-exams/<id>-<tên>~<số phần>"; mỗi phần lưu ở "<gốc>/p<i>".
 */
export const SHARED_EXAM_PART_BYTES = 4 * 1024 * 1024;
export const SHARED_EXAM_MAX_PARTS = Math.ceil(SHARED_EXAM_MAX_FILE_BYTES / SHARED_EXAM_PART_BYTES);
const SHARED_BASE_PATTERN = /^shared-exams\/[0-9a-f]{16}-[\w.\-]{1,80}$/;

/** Tách mã file thành đường dẫn gốc và số phần. File cũ lưu một khối không có hậu tố, coi là 0 phần. */
export function parseSharedFileId(fileId: string): { base: string; parts: number } | null {
  const m = /^(.*)~(\d{1,2})$/.exec(fileId);
  if (!m) return SHARED_BASE_PATTERN.test(fileId) ? { base: fileId, parts: 0 } : null;
  const parts = Number(m[2]);
  if (!SHARED_BASE_PATTERN.test(m[1]) || parts < 1 || parts > SHARED_EXAM_MAX_PARTS) return null;
  return { base: m[1], parts };
}

export function isSharedFileBase(base: string): boolean {
  return SHARED_BASE_PATTERN.test(base);
}

/** Đường dẫn các khối lưu trên Vercel Blob của một mã file. */
export function sharedFileBlobPaths(fileId: string): string[] {
  const parsed = parseSharedFileId(fileId);
  if (!parsed) return [];
  if (parsed.parts === 0) return [parsed.base];
  return Array.from({ length: parsed.parts }, (_, i) => `${parsed.base}/p${i}`);
}
export const SHARED_EXAM_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
] as const;

/** Một đề HSK chung, lưu ở sharedExams/{id}. Giáo viên hoặc admin thêm, mọi người làm được. */
export interface SharedExam {
  id: string;
  collectionId: string;
  collectionName: string;
  name: string;
  level: PersonalLevel;
  version: HskVersion;
  order: number;
  fileId: string;
  fileName: string;
  fileType: string;
  audioFileId: string;
  audioName: string;
  rows: SheetRow[];
  answers: (string | null)[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export type SharedExamInput = Pick<
  SharedExam,
  'name' | 'level' | 'version' | 'fileId' | 'fileName' | 'fileType' | 'audioFileId' | 'audioName' | 'rows' | 'answers'
>;

/** Đưa đề chung về dạng đề cá nhân để dùng chung màn làm bài. File đề đã được tách nên bắt đầu ở trang 1. */
export function sharedExamAsPersonal(exam: SharedExam): PersonalExam {
  return {
    id: exam.id,
    collectionId: exam.collectionId,
    collectionName: exam.collectionName,
    name: exam.name,
    level: exam.level,
    version: exam.version,
    fileId: exam.fileId,
    fileName: exam.fileName,
    fileType: exam.fileType,
    startPage: 1,
    endPage: 1,
    audioFileId: exam.audioFileId || undefined,
    audioName: exam.audioName || undefined,
    rows: exam.rows,
    answers: exam.answers,
    createdAt: Date.parse(exam.createdAt) || 0,
    order: exam.order,
  };
}

const ROW_TYPES = new Set(['judge', 'choice', 'text']);
const FILE_TYPES = new Set<string>(SHARED_EXAM_FILE_TYPES);

/** Làm sạch dữ liệu đề gửi lên trước khi lưu. */
export function sanitizeSharedExamInput(raw: unknown): SharedExamInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const fileId = String(r.fileId || '');
  if (!fileId) return null;
  const level = Math.min(9, Math.max(0, Math.round(Number(r.level) || 0))) as PersonalLevel;
  const version: HskVersion = level >= 7 ? '3.0' : r.version === '2.0' || r.version === '3.0' ? r.version : '';
  const rows: SheetRow[] = (Array.isArray(r.rows) ? r.rows : [])
    .slice(0, 40)
    .map((row: any) => ({
      from: Math.max(1, Math.min(200, Math.round(Number(row?.from) || 0))),
      to: Math.max(1, Math.min(200, Math.round(Number(row?.to) || 0))),
      type: ROW_TYPES.has(row?.type) ? row.type : 'choice',
      options: Math.max(0, Math.min(7, Math.round(Number(row?.options) || 0))),
      ...(row?.type === 'text' && row?.reviewOnly === true ? { reviewOnly: true } : {}),
    }))
    .filter((row) => row.to >= row.from);
  const finalRows = rows.length ? rows : defaultRowsForLevel(level || 1, version);
  const questions = expandRows(finalRows, { level, version });
  const answersIn = Array.isArray(r.answers) ? r.answers : [];
  const answers = questions.map((q) => normalizeSheetAnswer(q.type, answersIn[q.n - 1] as string | null));
  const fileType = String(r.fileType || '');
  return {
    name: String(r.name || '').trim().slice(0, 120) || 'Đề',
    level,
    version,
    fileId,
    fileName: String(r.fileName || '').slice(0, 160),
    fileType: FILE_TYPES.has(fileType) ? fileType : 'application/pdf',
    audioFileId: String(r.audioFileId || ''),
    audioName: String(r.audioName || '').slice(0, 160),
    rows: finalRows,
    answers,
  };
}
