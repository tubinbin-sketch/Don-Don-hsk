import {
  defaultRowsForLevel,
  expandRows,
  normalizeSheetAnswer,
  type HskVersion,
  type PersonalExam,
  type PersonalLevel,
  type SheetRow,
} from './personalExam';

/** File đề hoặc file nghe tối đa 30 MB mỗi file. */
export const CLASS_EXAM_MAX_FILE_BYTES = 30 * 1024 * 1024;
export const CLASS_EXAM_MAX_TESTS = 30;

/** Một đề của lớp, lưu ở classes/{classId}/classExams/{id}. */
export interface ClassExam {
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
  createdAt: string;
}

export type ClassExamInput = Omit<ClassExam, 'id' | 'collectionId' | 'collectionName' | 'order' | 'createdAt'>;

/** Đưa đề của lớp về dạng đề cá nhân để dùng chung màn làm bài. */
export function classExamAsPersonal(exam: ClassExam): PersonalExam {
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

/** Làm sạch dữ liệu đề giáo viên gửi lên trước khi lưu. */
export function sanitizeClassExamInput(raw: unknown): ClassExamInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const level = Math.min(9, Math.max(0, Math.round(Number(r.level) || 0))) as PersonalLevel;
  const version: HskVersion = r.version === '2.0' || r.version === '3.0' ? r.version : '';
  const rows: SheetRow[] = (Array.isArray(r.rows) ? r.rows : [])
    .slice(0, 40)
    .map((row: any) => ({
      from: Math.max(1, Math.min(200, Math.round(Number(row?.from) || 0))),
      to: Math.max(1, Math.min(200, Math.round(Number(row?.to) || 0))),
      type: ROW_TYPES.has(row?.type) ? row.type : 'choice',
      options: Math.max(0, Math.min(7, Math.round(Number(row?.options) || 0))),
    }))
    .filter((row) => row.to >= row.from);
  const finalRows = rows.length ? rows : defaultRowsForLevel(level || 1, version);
  const questions = expandRows(finalRows);
  const answersIn = Array.isArray(r.answers) ? r.answers : [];
  const answers = questions.map((q) => normalizeSheetAnswer(q.type, answersIn[q.n - 1] as string | null));
  const fileId = String(r.fileId || '');
  if (!fileId) return null;
  return {
    name: String(r.name || '').trim().slice(0, 120) || 'Đề',
    level,
    version,
    fileId,
    fileName: String(r.fileName || '').slice(0, 160),
    fileType: r.fileType === 'application/pdf' ? 'application/pdf' : 'application/pdf',
    audioFileId: String(r.audioFileId || ''),
    audioName: String(r.audioName || '').slice(0, 160),
    rows: finalRows,
    answers,
  };
}

/** Số đề trong tên file: số cuối cùng trong tên, vd "HSK1-de-03.pdf" → 3, "（一级）10.mp3" → 10. */
export function testNumberFromFileName(name: string): number | null {
  const base = name.replace(/\.[^.]+$/, '');
  const matches = base.match(/\d+/g);
  if (!matches) return null;
  const n = Number(matches[matches.length - 1]);
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : null;
}

export interface MatchedTest {
  number: number;
  pdf: File;
  audio?: File;
}

/** Ghép file đề với file nghe cùng số. File đề không có số được xếp theo thứ tự tên. */
export function matchExamFiles(files: File[]): { tests: MatchedTest[]; unmatchedAudio: File[] } {
  const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  const audios = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg)$/i.test(f.name));
  const byNumber = new Map<number, File>();
  audios.forEach((a) => {
    const n = testNumberFromFileName(a.name);
    if (n !== null && !byNumber.has(n)) byNumber.set(n, a);
  });
  const used = new Set<File>();
  const sorted = [...pdfs].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const tests = sorted.map((pdf, index) => {
    const number = testNumberFromFileName(pdf.name) ?? index + 1;
    const audio = byNumber.get(number);
    if (audio) used.add(audio);
    return { number, pdf, audio };
  });
  tests.sort((a, b) => a.number - b.number);
  return { tests, unmatchedAudio: audios.filter((a) => !used.has(a)) };
}

export interface ClassExamPreset {
  id: string;
  label: string;
  collectionName: string;
  level: PersonalLevel;
  version: HskVersion;
  testName: (n: number) => string;
  /** Đáp án theo số đề: 40 ký hiệu cách nhau bởi dấu cách, T/F cho Đúng/Sai. */
  answers: Record<number, string>;
}

/** Đáp án bộ 新汉语水平考试模拟试题集 HSK 一级 (10 đề), đọc từ phần 答案 của sách. */
export const CLASS_EXAM_PRESETS: ClassExamPreset[] = [
  {
    id: 'hsk1-moni-10',
    label: '新汉语水平考试模拟试题集 HSK 一级 (10 đề)',
    collectionName: 'HSK 一级 模拟试卷 1–10',
    level: 1,
    version: '2.0',
    testName: (n) => `模拟试卷 ${n}`,
    answers: {
      1: 'F T T F F A B A B C F C A D E A B C B A F F T F T E F D C A D B F A E D A C F B',
      2: 'F F F T F C B A A B C E F B A B C B C B T F F T T F A B E D C A E F B F A B C D',
      3: 'T T F F F A B B A B C D A F B B A C C A F T T F F D A C F B F E B A D C A D F B',
      4: 'F T F F T C A B B B D A F B E A B C B A F T F T F B E C F A E D A F B C A D F B',
      5: 'F F T F T B C B B B E A F B C B B C A C F T F F T B C A D E E D F A C D A C F B',
      6: 'T T F F F A C B C A C A B D E B B A C A T F T F F D B E A F D F A C E D B F A C',
      7: 'F F T F F A C B A C D A F C B C B A B C F T F T T D A F B C C D F A B B D F A C',
      8: 'F F F T T A C B B C B D F A E A B A C B F F T T T C A B D E D F B E A B A D F C',
      9: 'F F T F T A C C B C A E F B C C B B B A F F F T T C F E A D D F C A E A D B F C',
      10: 'F T F T F A A B A C C F A E D B B A A C F F T T F D A E B F D E B A C C D F B A',
    },
  },
];

/** Đáp án của một đề theo bộ có sẵn, dạng mảng theo số câu. */
export function presetAnswers(preset: ClassExamPreset | undefined, n: number): (string | null)[] {
  const text = preset?.answers[n];
  if (!text) return [];
  return text.split(/\s+/).map((v) => v || null);
}
