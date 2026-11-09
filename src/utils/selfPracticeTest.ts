/**
 * "Phòng luyện đề tự chọn": builds a 5–10 question test from the learner's own
 * vocabulary when no teacher assignment exists. The result has the same shape
 * as a teacher assignment, so the arena renders and grades it unchanged.
 */
import type { VocabSlide } from '../data/chineseData';
import type {
  EssayQ,
  MultipleChoiceQ,
  SentenceOrderingQ,
  UploadedAssignmentPackage,
} from './assignmentParser';
import type { SrsWordRecord } from './hskStudyHelpers';
import { compactChineseSentence } from './lessonInsights';

export type SelfPracticeKind = 'mc-pinyin' | 'mc-meaning' | 'fill-blank' | 'ordering' | 'translate';
export type SelfPracticeSource = 'all' | 'learning' | 'mistakes';

export const SELF_PRACTICE_KINDS: { id: SelfPracticeKind; label: string; hint: string }[] = [
  { id: 'mc-pinyin', label: 'Trắc nghiệm Pinyin', hint: 'Chọn cách đọc đúng' },
  { id: 'mc-meaning', label: 'Trắc nghiệm nghĩa', hint: 'Chọn nghĩa tiếng Việt' },
  { id: 'fill-blank', label: 'Điền từ', hint: 'Điền từ vào câu ví dụ' },
  { id: 'ordering', label: 'Sắp xếp câu', hint: 'Xếp chữ thành câu đúng' },
  { id: 'translate', label: 'Luyện dịch', hint: 'Dịch câu sang tiếng Trung' },
];

export const SELF_PRACTICE_ID_PREFIX = 'self-practice-';

export function isSelfPracticePackage(pkg: Pick<UploadedAssignmentPackage, 'id'> | null | undefined): boolean {
  return Boolean(pkg?.id?.startsWith(SELF_PRACTICE_ID_PREFIX));
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const KEYS = ['A', 'B', 'C', 'D'];

function tokensOf(slide: VocabSlide): string[] {
  return (slide.exampleHanzi || '').trim().split(/\s+/).filter(Boolean);
}

function canFill(slide: VocabSlide): boolean {
  return Boolean(slide.exampleHanzi && compactChineseSentence(slide.exampleHanzi).includes(slide.hanzi));
}

function canOrder(slide: VocabSlide): boolean {
  const t = tokensOf(slide);
  return t.length >= 3 && t.length <= 12;
}

export function selectPracticePool(
  slides: VocabSlide[],
  source: SelfPracticeSource,
  records: Record<string, SrsWordRecord> = {}
): VocabSlide[] {
  if (source === 'mistakes') {
    const hard = slides.filter((s) => records[s.id]?.inMistakeBook || ['forgot', 'again', 'hard'].includes(records[s.id]?.rating || ''));
    if (hard.length > 0) return hard;
  }
  if (source === 'learning') {
    const learning = slides.filter((s) => !s.learned);
    if (learning.length > 0) return learning;
  }
  return slides;
}

export function buildSelfPracticeTest(
  slides: VocabSlide[],
  options: {
    count: number;
    kinds: SelfPracticeKind[];
    source?: SelfPracticeSource;
    records?: Record<string, SrsWordRecord>;
    random?: () => number;
    now?: number;
  }
): UploadedAssignmentPackage {
  const random = options.random || Math.random;
  const kinds = options.kinds.length ? options.kinds : SELF_PRACTICE_KINDS.map((k) => k.id);
  const count = Math.max(1, Math.min(10, options.count));
  const pool = shuffle(selectPracticePool(slides, options.source || 'all', options.records), random);
  const distractorPool = slides.length >= 4 ? slides : pool;

  const mc: MultipleChoiceQ[] = [];
  const so: SentenceOrderingQ[] = [];
  const es: EssayQ[] = [];
  const used = new Set<string>();

  const pickDistractors = (slide: VocabSlide, field: (s: VocabSlide) => string) => {
    const seen = new Set([field(slide)]);
    const out: VocabSlide[] = [];
    for (const s of shuffle(distractorPool, random)) {
      const v = field(s);
      if (s.id === slide.id || !v || seen.has(v)) continue;
      seen.add(v);
      out.push(s);
      if (out.length === 3) break;
    }
    return out;
  };

  const makeMc = (slide: VocabSlide, kind: 'mc-pinyin' | 'mc-meaning' | 'fill-blank', n: number): MultipleChoiceQ | null => {
    const field = kind === 'mc-pinyin' ? (s: VocabSlide) => s.pinyin : kind === 'mc-meaning' ? (s: VocabSlide) => s.meaning : (s: VocabSlide) => s.hanzi;
    const distractors = pickDistractors(slide, field);
    if (distractors.length < 2) return null;
    const opts = shuffle(
      [{ label: field(slide), isCorrect: true }, ...distractors.map((d) => ({ label: field(d), isCorrect: false }))],
      random
    ).map((o, i) => ({ key: KEYS[i], label: o.label, isCorrect: o.isCorrect }));
    const base = {
      id: `${SELF_PRACTICE_ID_PREFIX}mc-${n}-${slide.id}`,
      targetWord: slide.hanzi,
      options: opts,
    };
    if (kind === 'fill-blank') {
      const sentence = compactChineseSentence(slide.exampleHanzi);
      return {
        ...base,
        type: 'fill-blank',
        prompt: 'Chọn từ điền vào chỗ trống',
        question: sentence.replace(slide.hanzi, '______'),
        pinyinSentence: slide.examplePinyin,
        explanation: `Câu đầy đủ: ${sentence} — ${slide.exampleMeaning} “${slide.hanzi}” (${slide.pinyin}) nghĩa là “${slide.meaning}”.`,
        grammarTip: distractors.map((d) => `${d.hanzi}: ${d.meaning}`).join(' · '),
      };
    }
    return {
      ...base,
      type: 'meaning',
      prompt: kind === 'mc-pinyin' ? 'Chọn cách đọc (pinyin) đúng' : 'Chọn nghĩa tiếng Việt đúng',
      question: slide.hanzi,
      pinyinSentence: kind === 'mc-meaning' ? slide.pinyin : undefined,
      explanation:
        kind === 'mc-pinyin'
          ? `“${slide.hanzi}” đọc là ${slide.pinyin}${slide.hanViet ? ` (Hán Việt: ${slide.hanViet})` : ''}, nghĩa là “${slide.meaning}”.`
          : `“${slide.hanzi}” (${slide.pinyin}) nghĩa là “${slide.meaning}”.${slide.usageNote ? ` ${slide.usageNote}` : ''}`,
      grammarTip:
        kind === 'mc-pinyin'
          ? `Các phương án khác: ${distractors.map((d) => `${d.pinyin} = ${d.hanzi}`).join(' · ')}`
          : `Các phương án khác: ${distractors.map((d) => `${d.meaning} = ${d.hanzi}`).join(' · ')}`,
    };
  };

  const makeOrdering = (slide: VocabSlide, n: number): SentenceOrderingQ => {
    const correct = tokensOf(slide);
    let shuffled = shuffle(correct, random);
    for (let tries = 0; tries < 5 && shuffled.join('') === correct.join(''); tries++) shuffled = shuffle(correct, random);
    if (shuffled.join('') === correct.join('')) shuffled = [...correct].reverse();
    return {
      id: `${SELF_PRACTICE_ID_PREFIX}so-${n}-${slide.id}`,
      targetWord: slide.hanzi,
      vietnameseMeaning: slide.exampleMeaning,
      pinyin: slide.examplePinyin,
      correctTokens: correct,
      tokensShuffled: shuffled,
      explanation: `Trật tự đúng: ${correct.join(' ')} — ${slide.exampleMeaning}`,
      modelSentence: correct.join(' '),
    };
  };

  const makeTranslate = (slide: VocabSlide, n: number): EssayQ => ({
    id: `${SELF_PRACTICE_ID_PREFIX}es-${n}-${slide.id}`,
    targetWord: slide.hanzi,
    pinyin: slide.pinyin,
    meaning: slide.meaning,
    suggestedPrompt: `Dịch sang tiếng Trung, dùng từ “${slide.hanzi}”: ${slide.exampleMeaning || slide.meaning}`,
    sampleSentence: compactChineseSentence(slide.exampleHanzi) || slide.hanzi,
    samplePinyin: slide.examplePinyin,
    sampleTranslation: slide.exampleMeaning,
    grammarFocus: `Từ khóa: ${slide.hanzi} (${slide.pinyin}) — ${slide.meaning}`,
  });

  let n = 0;
  let cursor = 0;
  let guard = 0;
  while (n < count && guard < count * 12 && pool.length > 0) {
    guard += 1;
    const kind = kinds[n % kinds.length];
    const slide = pool[cursor % pool.length];
    cursor += 1;
    const key = `${kind}:${slide.id}`;
    if (used.has(key) && cursor < pool.length * kinds.length) continue;
    let made = false;
    if ((kind === 'mc-pinyin' || kind === 'mc-meaning') && slide.pinyin && slide.meaning) {
      const q = makeMc(slide, kind, n);
      if (q) {
        mc.push(q);
        made = true;
      }
    } else if (kind === 'fill-blank' && canFill(slide)) {
      const q = makeMc(slide, 'fill-blank', n);
      if (q) {
        mc.push(q);
        made = true;
      }
    } else if (kind === 'ordering' && canOrder(slide)) {
      so.push(makeOrdering(slide, n));
      made = true;
    } else if (kind === 'translate' && slide.exampleHanzi && slide.exampleMeaning) {
      es.push(makeTranslate(slide, n));
      made = true;
    }
    if (!made) {
      // This word cannot make that kind of question: fall back to a meaning question.
      const q = slide.pinyin && slide.meaning ? makeMc(slide, 'mc-meaning', n) : null;
      if (!q) continue;
      mc.push(q);
    }
    used.add(key);
    n += 1;
  }

  const now = options.now ?? Date.now();
  const words = Array.from(new Set([...mc, ...so, ...es].map((q) => q.targetWord)));
  return {
    id: `${SELF_PRACTICE_ID_PREFIX}${now.toString(36)}`,
    fileName: '',
    fileType: 'pasted',
    sessionTitle: 'Luyện đề tự chọn HSK',
    sessionNumber: 0,
    uploadedAt: new Date(now).toISOString(),
    dueDate: '',
    teacherName: '',
    rawContent: words.join(', '),
    multipleChoiceList: mc,
    sentenceOrderingList: so,
    essayList: es,
  };
}

/** Suggested time for a test: ~45 s per choice, 75 s per ordering, 120 s per translation. */
export function suggestedTestSeconds(pkg: Pick<UploadedAssignmentPackage, 'multipleChoiceList' | 'sentenceOrderingList' | 'essayList'>): number {
  return Math.max(
    120,
    pkg.multipleChoiceList.length * 45 + pkg.sentenceOrderingList.length * 75 + pkg.essayList.length * 120
  );
}
