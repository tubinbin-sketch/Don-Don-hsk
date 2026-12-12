/**
 * Đề cá nhân: đề HSK người dùng tự tải lên (PDF/ảnh + MP3).
 * Bài làm dùng một phiếu trả lời theo số câu, giống phiếu tô đáp án khi thi HSK giấy.
 */
import { normalizeHanzi } from './hskExam';

/**
 * Dạng đề. HSK 2.0: đề cũ, 6 cấp. HSK 3.0: chuẩn mới, 9 cấp (cấp 7–9 thi chung một đề).
 * Hai dạng cùng có cấp 1–6, nên chỉ số cấp không đủ để biết dạng đề. '': chưa rõ.
 */
export type HskVersion = '2.0' | '3.0' | '';
/** Cấp của đề cá nhân: 1–9, 0 khi chưa rõ. */
export type PersonalLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const PERSONAL_LEVELS: PersonalLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const HSK_VERSIONS: Exclude<HskVersion, ''>[] = ['2.0', '3.0'];

/** Cấp 7–9 chỉ có ở HSK 3.0. */
export function normalizeVersion(version: unknown, level: number): HskVersion {
  if (level >= 7) return '3.0';
  return version === '2.0' || version === '3.0' ? version : '';
}

export type SheetQuestionType = 'judge' | 'choice' | 'text';

/** Một dải câu cùng kiểu, vd câu 1–5 là Đúng/Sai, câu 6–10 chọn A–C. */
export interface SheetRow {
  from: number;
  to: number;
  type: SheetQuestionType;
  /** Số phương án cho kiểu 'choice' (A, B, C… tối đa 7). */
  options: number;
  /** Câu tự đối chiếu với đáp án tham khảo, không tính vào điểm tự động. */
  reviewOnly?: boolean;
}

export interface SheetQuestion {
  n: number;
  type: SheetQuestionType;
  /** Các chữ cái phương án, vd ['A','B','C']. Rỗng với 'judge' và 'text'. */
  letters: string[];
  reviewOnly?: boolean;
}

export interface PersonalExam {
  id: string;
  /** Bộ đề: các đề tách ra từ cùng một lần tải lên. */
  collectionId: string;
  collectionName: string;
  name: string;
  /** 0 khi chưa rõ cấp. */
  level: PersonalLevel;
  /** Dạng đề HSK 2.0 / 3.0; thiếu ở đề lưu trước khi có phân loại. */
  version?: HskVersion;
  fileId: string;
  fileName: string;
  fileType: string;
  startPage: number;
  endPage: number;
  audioFileId?: string;
  audioName?: string;
  rows: SheetRow[];
  /** Đáp án theo số câu (chỉ số 0 là câu 1). null: chưa có đáp án cho câu đó. */
  answers: (string | null)[];
  createdAt: number;
  /** Thứ tự đề trong bộ đề, theo thứ tự trong file. */
  order?: number;
}

/**
 * Khóa cuốn sách trên kệ Đề cá nhân: một bộ đề tách thành nhiều sách khi có cả đề HSK 2.0 và HSK 3.0.
 */
export function personalBookKey(exam: Pick<PersonalExam, 'collectionId' | 'version'>): string {
  return `${exam.collectionId}~${exam.version || 'x'}`;
}

/** Kết quả AI đọc file: mỗi phần tử là một đề. */
export interface AnalyzedTest {
  title: string;
  level: PersonalLevel;
  version: HskVersion;
  startPage: number;
  endPage: number;
  rows: SheetRow[];
  answers: (string | null)[];
  audioFile: string;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
export const MAX_SHEET_QUESTIONS = 200;

export function expandRows(rows: SheetRow[], exam?: Pick<PersonalExam, 'level' | 'version'>): SheetQuestion[] {
  const byNumber = new Map<number, SheetQuestion>();
  for (const r of rows) {
    for (let n = r.from; n <= r.to && n <= MAX_SHEET_QUESTIONS; n++) {
      // CTI cấp 3: 61–65 viết chữ; 66–70 viết câu với đáp án tham khảo.
      const sentenceWriting = exam?.version === '3.0' && exam.level === 3 && n >= 66 && n <= 70;
      const type = sentenceWriting ? 'text' : r.type;
      byNumber.set(n, {
        n,
        type,
        letters: type === 'choice' ? LETTERS.slice(0, Math.min(7, Math.max(2, r.options))) : [],
        ...(sentenceWriting || (type === 'text' && r.reviewOnly) ? { reviewOnly: true } : {}),
      });
    }
  }
  return [...byNumber.values()].sort((a, b) => a.n - b.n);
}

/** Đưa một đáp án về dạng chuẩn: 'T'/'F' cho Đúng/Sai, chữ cái in hoa cho trắc nghiệm. */
export function normalizeSheetAnswer(type: SheetQuestionType, raw: string | null | undefined): string | null {
  const v = String(raw ?? '').trim();
  if (!v || v === '?') return null;
  if (type === 'judge') {
    if (/^(t|true|đ|d|đúng|dung|对|是|√|✓|✔|y|yes)$/i.test(v)) return 'T';
    if (/^(f|false|s|sai|错|不对|×|✗|✘|x|n|no)$/i.test(v)) return 'F';
    return null;
  }
  if (type === 'choice') {
    const m = v.toUpperCase().match(/^[A-G]$/);
    return m ? m[0] : null;
  }
  const text = normalizeHanzi(v);
  return text || null;
}

/**
 * Đọc đáp án giáo viên dán vào: "1.A 2.B 3 √", "1-A, 2-C" hoặc chuỗi liền "ABCAB".
 * Trả về mảng theo số câu, dài bằng số câu của phiếu.
 */
export function parseAnswerKeyText(text: string, questions: SheetQuestion[]): (string | null)[] {
  const count = questions.length ? questions[questions.length - 1].n : 0;
  const out: (string | null)[] = Array.from({ length: count }, () => null);
  const typeOf = new Map(questions.map((q) => [q.n, q.type]));
  const numbered = [...text.matchAll(/(\d{1,3})\s*[.、:：)\-–]?\s*([A-Ga-g]|√|✓|✔|×|✗|✘|对|错|[TtFf](?![a-z])|[^\s,;，；\d]+)/g)];
  if (numbered.length > 0) {
    for (const m of numbered) {
      const n = Number(m[1]);
      const type = typeOf.get(n);
      if (!type || n > count) continue;
      out[n - 1] = normalizeSheetAnswer(type, m[2]);
    }
    return out;
  }
  // Chuỗi liền như "ABCAB√×…": gán lần lượt từ câu 1.
  const tokens = [...text.replace(/[\s,;，；]/g, '')];
  questions.forEach((q, i) => {
    if (i < tokens.length) out[q.n - 1] = normalizeSheetAnswer(q.type, tokens[i]);
  });
  return out;
}

export interface SheetResult {
  correct: number;
  /** Số câu có đáp án để chấm. */
  gradable: number;
  total: number;
  /** Điểm quy về thang 100, chỉ tính trên các câu có đáp án. */
  percent: number;
  byNumber: Record<number, boolean | null>;
}

export function gradeSheet(
  questions: SheetQuestion[],
  answers: (string | null)[],
  responses: Record<number, string>
): SheetResult {
  let correct = 0;
  let gradable = 0;
  const byNumber: Record<number, boolean | null> = {};
  for (const q of questions) {
    const key = answers[q.n - 1] ?? null;
    if (key === null || q.reviewOnly) {
      byNumber[q.n] = null;
      continue;
    }
    gradable += 1;
    const given = normalizeSheetAnswer(q.type, responses[q.n]);
    const ok = given !== null && given === key;
    if (ok) correct += 1;
    byNumber[q.n] = ok;
  }
  return {
    correct,
    gradable,
    total: questions.length,
    percent: gradable ? Math.round((correct / gradable) * 100) : 0,
    byNumber,
  };
}

/**
 * Phiếu trả lời mặc định. HSK 3.0 cấp 1–3 theo đề mẫu phần thi viết của CTI:
 * https://www.chinesetest.cn/HSK (Sample Questions). Không kèm đáp án.
 * Các cấp HSK 3.0 chưa có mẫu trong ứng dụng dùng phiếu chung.
 */
export function defaultRowsForLevel(level: PersonalLevel, version: HskVersion = ''): SheetRow[] {
  const j = (from: number, to: number): SheetRow => ({ from, to, type: 'judge', options: 0 });
  const c = (from: number, to: number, options: number): SheetRow => ({ from, to, type: 'choice', options });
  const t = (from: number, to: number): SheetRow => ({ from, to, type: 'text', options: 0 });
  if (version === '3.0' || level >= 7) {
    switch (level) {
      case 1:
        return [c(1, 10, 3), c(11, 15, 6), c(16, 20, 3), c(21, 35, 6), c(36, 40, 3)];
      case 2:
        return [c(1, 5, 3), c(6, 15, 6), c(16, 25, 3), c(26, 45, 6), c(46, 50, 3), c(51, 55, 6), t(56, 60)];
      case 3:
        return [c(1, 10, 6), c(11, 30, 3), c(31, 50, 6), c(51, 60, 3), t(61, 65), { ...t(66, 70), reviewOnly: true }];
      default:
        return [c(1, 40, 4)];
    }
  }
  switch (level) {
    case 1:
      return [j(1, 5), c(6, 10, 3), c(11, 15, 6), c(16, 20, 3), j(21, 25), c(26, 30, 6), c(31, 35, 6), c(36, 40, 6)];
    case 2:
      return [j(1, 10), c(11, 20, 6), c(21, 35, 3), c(36, 45, 6), j(46, 50), c(51, 60, 6)];
    case 3:
      return [c(1, 10, 6), j(11, 20), c(21, 40, 3), c(41, 60, 6), c(61, 70, 3), t(71, 80)];
    case 4:
      return [j(1, 10), c(11, 45, 4), c(46, 55, 6), t(56, 65), c(66, 85, 4), t(86, 100)];
    case 5:
      return [c(1, 90, 4), t(91, 100)];
    case 6:
      return [c(1, 100, 4), t(101, 101)];
    default:
      return [c(1, 40, 4)];
  }
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Làm sạch kết quả AI trước khi dùng: giới hạn số đề, số câu, kiểu câu và độ dài chữ. */
export function sanitizeAnalysis(raw: unknown, pageCount = 999): AnalyzedTest[] {
  const list = Array.isArray((raw as { tests?: unknown })?.tests) ? (raw as { tests: unknown[] }).tests : [];
  return list.slice(0, 12).map((item, index) => {
    const t = (item || {}) as Record<string, unknown>;
    const level = clampInt(t.level, 0, 9, 0) as PersonalLevel;
    const version = normalizeVersion(t.version, level);
    const rows: SheetRow[] = (Array.isArray(t.rows) ? t.rows : [])
      .slice(0, 40)
      .map((r) => {
        const row = (r || {}) as Record<string, unknown>;
        const type: SheetQuestionType = row.type === 'judge' || row.type === 'text' ? row.type : 'choice';
        const from = clampInt(row.from, 1, MAX_SHEET_QUESTIONS, 1);
        return {
          from,
          to: clampInt(row.to, from, MAX_SHEET_QUESTIONS, from),
          type,
          options: type === 'choice' ? clampInt(row.options, 2, 7, 4) : 0,
        };
      })
      .filter((r) => r.to >= r.from);
    const finalRows = rows.length ? rows : defaultRowsForLevel(level, version);
    const questions = expandRows(finalRows, { level, version });
    const tokens = String(t.answers ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const count = questions.length ? questions[questions.length - 1].n : 0;
    const answers: (string | null)[] = Array.from({ length: count }, () => null);
    questions.forEach((q, i) => {
      answers[q.n - 1] = normalizeSheetAnswer(q.type, tokens[i]);
    });
    const startPage = clampInt(t.startPage, 1, pageCount, 1);
    return {
      title: String(t.title ?? '').trim().slice(0, 80) || `Đề số ${index + 1}`,
      level,
      version,
      startPage,
      endPage: clampInt(t.endPage, startPage, pageCount, startPage),
      rows: finalRows,
      answers,
      audioFile: String(t.audioFile ?? '').slice(0, 200),
    };
  });
}

/** Chọn file MP3 cho một đề: theo tên AI gợi ý, nếu không có thì theo số đề trong tên file. */
export function matchAudioFile(audioNames: string[], suggested: string, testIndex: number): string {
  if (suggested && audioNames.includes(suggested)) return suggested;
  if (audioNames.length === 1) return audioNames[0];
  const n = testIndex + 1;
  const byNumber = audioNames.find((name) => {
    const nums = name.replace(/\.[^.]+$/, '').match(/\d+/g) || [];
    return nums.length > 0 && Number(nums[nums.length - 1]) === n;
  });
  return byNumber || '';
}
