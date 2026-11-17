/**
 * Mô hình đề luyện thi HSK (khung 1–6) và cách chấm.
 *
 * Đề trong src/data/hskExams/ do nhóm 汉萌羊 HSK tự soạn theo cấu trúc đề HSK
 * (số phần, số câu, dạng câu), không chép từ đề thi thật. Phần nghe đọc bằng giọng
 * máy của trình duyệt từ `audioZh`.
 */
export type HskLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type HskSkill = 'listening' | 'reading' | 'writing';

export const HSK_LEVELS: HskLevel[] = [1, 2, 3, 4, 5, 6];

export const SKILL_LABELS: Record<HskSkill, string> = {
  listening: 'Nghe',
  reading: 'Đọc',
  writing: 'Viết',
};

/** Khóa hình minh họa (vẽ bằng icon trong giao diện, xem HskPicture). */
export type HskPictureKey = string;

export interface HskOption {
  id: string;
  /** Chữ Hán của phương án. Bỏ trống nếu phương án là hình. */
  zh?: string;
  pinyin?: string;
  picture?: HskPictureKey;
}

interface QuestionBase {
  id: string;
  skill: HskSkill;
  /** Câu nghe: lời đọc (chỉ hiện khi đã trả lời hoặc khi xem lại). */
  audioZh?: string;
  /** Câu đọc: đoạn văn hoặc câu hỏi chữ Hán hiện cho người học. */
  stemZh?: string;
  stemPinyin?: string;
  /** Câu hỏi đi kèm (ví dụ trong đoạn hội thoại nghe: 问：…). */
  questionZh?: string;
  picture?: HskPictureKey;
  /** Giải thích bằng tiếng Việt vì sao đáp án đúng. */
  explanationVi: string;
}

/** Đúng / sai (✓ / ✗). */
export interface HskJudgeQuestion extends QuestionBase {
  kind: 'judge';
  answer: boolean;
}

/** Chọn một phương án (chữ hoặc hình). */
export interface HskChoiceQuestion extends QuestionBase {
  kind: 'choice';
  options: HskOption[];
  answer: string;
}

/** Sắp xếp các cụm từ thành câu đúng. */
export interface HskOrderQuestion extends QuestionBase {
  kind: 'order';
  tokens: string[];
  /** Một hoặc vài câu đúng (đã nối, không dấu cách). */
  answers: string[];
}

/** Nhìn pinyin (và câu) để viết chữ Hán vào chỗ trống. */
export interface HskTypingQuestion extends QuestionBase {
  kind: 'typing';
  answers: string[];
}

export type HskQuestion = HskJudgeQuestion | HskChoiceQuestion | HskOrderQuestion | HskTypingQuestion;

export interface HskPart {
  id: string;
  title: string;
  instructionVi: string;
  questions: HskQuestion[];
}

export interface HskSection {
  skill: HskSkill;
  parts: HskPart[];
}

export interface HskExam {
  id: string;
  level: HskLevel;
  number: number;
  title: string;
  durationMin: number;
  /** Tổng điểm tối đa và điểm đạt theo thang của cấp (HSK 1–2: 200 và 120). */
  maxScore: number;
  passScore: number;
  sections: HskSection[];
  source: 'original' | 'teacher';
}

export type HskAnswer = boolean | string | string[] | undefined;

export function allQuestions(exam: Pick<HskExam, 'sections'>): HskQuestion[] {
  return exam.sections.flatMap((s) => s.parts.flatMap((p) => p.questions));
}

/** Bỏ dấu câu và khoảng trắng để so câu sắp xếp và câu viết chữ. */
export function normalizeHanzi(text: string): string {
  return text.replace(/[\s，。！？、；：,.!?;:“”"'‘’（）()]/g, '');
}

export function isAnswerCorrect(q: HskQuestion, answer: HskAnswer): boolean {
  if (answer === undefined) return false;
  switch (q.kind) {
    case 'judge':
      return answer === q.answer;
    case 'choice':
      return answer === q.answer;
    case 'order': {
      const built = Array.isArray(answer) ? answer.join('') : String(answer);
      return q.answers.some((a) => normalizeHanzi(a) === normalizeHanzi(built));
    }
    case 'typing':
      return typeof answer === 'string' && q.answers.some((a) => normalizeHanzi(a) === normalizeHanzi(answer));
  }
}

/** Đã trả lời đủ để chấm chưa (câu sắp xếp phải dùng hết các cụm). */
export function isAnswered(q: HskQuestion, answer: HskAnswer): boolean {
  if (answer === undefined) return false;
  if (q.kind === 'order') return Array.isArray(answer) && answer.length === q.tokens.length;
  if (q.kind === 'typing') return typeof answer === 'string' && answer.trim().length > 0;
  return true;
}

export interface SkillScore {
  skill: HskSkill;
  correct: number;
  total: number;
  /** Điểm quy đổi của phần này. */
  score: number;
  maxScore: number;
}

export interface ExamResult {
  correct: number;
  total: number;
  score: number;
  maxScore: number;
  passScore: number;
  passed: boolean;
  bySkill: SkillScore[];
}

/**
 * Chấm theo cách HSK quy đổi: mỗi kỹ năng chiếm phần điểm bằng nhau
 * (HSK 1–2: Nghe 100, Đọc 100), điểm phần = số câu đúng / số câu × điểm phần.
 */
export function scoreExam(exam: Pick<HskExam, 'sections' | 'maxScore' | 'passScore'>, answers: Record<string, HskAnswer>): ExamResult {
  const skills = Array.from(new Set(exam.sections.map((s) => s.skill)));
  const perSkillMax = skills.length > 0 ? exam.maxScore / skills.length : 0;
  const bySkill: SkillScore[] = skills.map((skill) => {
    const qs = exam.sections.filter((s) => s.skill === skill).flatMap((s) => s.parts.flatMap((p) => p.questions));
    const correct = qs.filter((q) => isAnswerCorrect(q, answers[q.id])).length;
    return {
      skill,
      correct,
      total: qs.length,
      score: qs.length ? Math.round((correct / qs.length) * perSkillMax) : 0,
      maxScore: Math.round(perSkillMax),
    };
  });
  const score = bySkill.reduce((sum, s) => sum + s.score, 0);
  const correct = bySkill.reduce((sum, s) => sum + s.correct, 0);
  const total = bySkill.reduce((sum, s) => sum + s.total, 0);
  return {
    correct,
    total,
    score,
    maxScore: exam.maxScore,
    passScore: exam.passScore,
    passed: score >= exam.passScore,
    bySkill,
  };
}

/** Bộ câu luyện một kỹ năng của một cấp: gom các phần cùng kỹ năng từ mọi đề. */
export function buildSkillPractice(exams: HskExam[], level: HskLevel, skill: HskSkill, extraParts: HskPart[] = []): HskExam | null {
  const parts = [
    ...exams
      .filter((e) => e.level === level)
      .flatMap((e) =>
        e.sections
          .filter((s) => s.skill === skill)
          .flatMap((s) => s.parts.map((p) => ({ ...p, id: `${e.id}-${p.id}`, title: `${e.title} · ${p.title}` })))
      ),
    ...extraParts,
  ];
  if (parts.length === 0) return null;
  return {
    id: `hsk${level}-${skill}`,
    level,
    number: 0,
    title: `Luyện ${SKILL_LABELS[skill].toLowerCase()} HSK ${level}`,
    durationMin: 0,
    maxScore: 100,
    passScore: 60,
    sections: [{ skill, parts }],
    source: 'original',
  };
}

/** Kiểm tra dữ liệu đề: mã câu không trùng, đáp án nằm trong phương án, có giải thích. */
export function validateExam(exam: HskExam): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const q of allQuestions(exam)) {
    if (ids.has(q.id)) problems.push(`${exam.id}: trùng mã câu ${q.id}`);
    ids.add(q.id);
    if (!q.explanationVi.trim()) problems.push(`${q.id}: thiếu giải thích`);
    if (q.skill === 'listening' && !q.audioZh) problems.push(`${q.id}: câu nghe thiếu lời đọc`);
    if (q.kind === 'choice' && !q.options.some((o) => o.id === q.answer)) {
      problems.push(`${q.id}: đáp án ${q.answer} không có trong phương án`);
    }
    if (q.kind === 'order') {
      const pool = q.tokens.join('');
      for (const a of q.answers) {
        if (normalizeHanzi(a).split('').sort().join('') !== normalizeHanzi(pool).split('').sort().join('')) {
          problems.push(`${q.id}: câu đúng không dùng đúng các cụm đã cho`);
        }
      }
    }
  }
  return problems;
}

const BEST_KEY = 'hanmengyang_hsk_exam_best_v1';

export function loadBestScores(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function saveBestScore(examId: string, score: number): void {
  try {
    const all = loadBestScores();
    if (!(examId in all) || score > all[examId]) {
      all[examId] = score;
      localStorage.setItem(BEST_KEY, JSON.stringify(all));
    }
  } catch {
    // Không lưu được thì chỉ không hiện điểm cao nhất.
  }
}
