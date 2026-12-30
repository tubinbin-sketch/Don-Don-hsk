import type { VocabSlide } from '../data/chineseData';
import { createCustomVocabSlide } from './chineseEngine';
import { normalizeTraditionalToSimplified } from './dictionarySearch';
import {
  loadStoredSrsRecords,
  saveStoredSrsRecords,
  type DailyStudyProgress,
  type SrsWordRecord,
} from './hskStudyHelpers';
import type { DailyQuestState } from './storageService';

import { pinyinReadingKey } from './pinyinSyllables';
import { buildStableWordId, normalizeNumericPinyin } from './dictionaryV2Types';

export type UnifiedMasteryStage = 'unseen' | 'learning' | 'due' | 'mastered';

export interface UnifiedWordInput {
  hanzi: string;
  /** Khóa ổn định `${giản thể}|${pinyin số}` dùng chung từ kho Từ điển v2. */
  wordId?: string;
  /** Pinyin số chuẩn hóa (vd: `dian4 nao3`) để tạo `wordId` ổn định. */
  numericPinyin?: string;
  pinyin?: string;
  hanViet?: string;
  meaning?: string;
  hskLevel?: string;
  partOfSpeech?: string;
  exampleHanzi?: string;
  examplePinyin?: string;
  exampleMeaning?: string;
  sourceLabel?: string;
}

export interface UnifiedWordStatus {
  /** Mã định danh từ vựng thống nhất trên toàn ứng dụng (chuẩn giản thể, không khoảng trắng). */
  wordId: string;
  canonicalHanzi: string;
  inDeck: boolean;
  deckSlide: VocabSlide | null;
  learned: boolean;
  inFlashcards: boolean;
  inMistakeBook: boolean;
  isDueNow: boolean;
  reviewCount: number;
  stage: UnifiedMasteryStage;
  stageLabel: string;
  srsRecord: SrsWordRecord | null;
}

export interface NextLearningStep {
  id: 'due-srs' | 'mistakes' | 'homework' | 'continue-lesson' | 'writing-quest' | 'shadowing-quest';
  title: string;
  description: string;
  actionLabel: string;
  count?: number;
  priority: number;
  target: 'flashcard' | 'lesson' | 'writing' | 'shadowing' | 'homework';
}

export interface LearningHistorySnapshot {
  learnedWordsCount: number;
  totalDeckWordsCount: number;
  reviewedTodayCount: number;
  mistakeWordsCount: number;
  dueReviewCount: number;
  masteredSrsCount: number;
  shadowingDoneToday: number;
  writingDoneToday: number;
  flashcardDoneToday: number;
}

/**
 * Chuẩn hóa chữ Hán (+ pinyin số nếu có) thành mã định danh từ vựng thống nhất (`wordId`)
 * dùng chung giữa Từ điển v2, Bài học, Flashcard SRS, Shadowing và Video.
 * - Khi có `numericPinyin`: trả về `${giản thể}|${pinyin số}` (chuẩn khóa v2).
 * - Khi chỉ có chữ Hán: giữ nguyên tương thích ngược `word:${giản thể}`.
 */
export function getCanonicalWordId(hanzi: string, numericPinyin?: string): string {
  const simplified = normalizeTraditionalToSimplified((hanzi || '').trim()).replace(/\s+/g, '');
  if (!simplified) return '';
  const pyn = normalizeNumericPinyin(numericPinyin || '');
  if (pyn) return buildStableWordId(simplified, pyn);
  return `word:${simplified}`;
}

export function getCanonicalHanzi(hanzi: string): string {
  return normalizeTraditionalToSimplified((hanzi || '').trim()).replace(/\s+/g, '');
}

// A legacy record may have no pinyin. A dictionary ID still identifies its
// reading, even when an older client overwrote the display pinyin on re-save.
function readingOf(id?: string, pinyin = '') {
  return pinyinReadingKey(id?.includes('|') ? id.split('|')[1] : pinyin);
}

function findDeckSlide(canonical: string, slides: VocabSlide[], reading: string) {
  return slides.find(slide => getCanonicalHanzi(slide.hanzi) === canonical &&
    (!reading || readingOf(slide.id, slide.pinyin) === reading)) ?? null;
}

export function findSrsRecordForHanzi(
  hanzi: string,
  slides: VocabSlide[],
  srsRecords: Record<string, SrsWordRecord>,
  stableWordId?: string,
  pinyin?: string
): SrsWordRecord | null {
  const canonical = getCanonicalHanzi(hanzi);
  if (!canonical) return null;
  const reading = readingOf(stableWordId, pinyin);
  const slide = findDeckSlide(canonical, slides, reading);
  // Prefer the key actually used by the review queue. Old imports can have a
  // different key from the dictionary, or no associated slide yet.
  for (const id of [slide?.id, stableWordId, getCanonicalWordId(canonical)]) {
    if (!id || !Object.hasOwn(srsRecords, id)) continue;
    const record = srsRecords[id];
    const stored = readingOf(id, record.pinyin);
    if (!reading || stored === reading || (!stored && id === slide?.id)) return record;
  }
  for (const [key, record] of Object.entries(srsRecords)) {
    if (getCanonicalHanzi(record.hanzi) !== canonical) continue;
    if (!reading || readingOf(key, record.pinyin) === reading) return record;
  }
  return null;
}

export function getWordLearningStatus(
  hanzi: string,
  slides: VocabSlide[],
  srsRecords: Record<string, SrsWordRecord>,
  nowMs: number = Date.now(),
  pinyin?: string
): UnifiedWordStatus {
  const canonicalHanzi = getCanonicalHanzi(hanzi);
  const wordId = getCanonicalWordId(canonicalHanzi);
  const deckSlide = findDeckSlide(canonicalHanzi, slides, readingOf(undefined, pinyin));
  const srsRecord = findSrsRecordForHanzi(canonicalHanzi, slides, srsRecords, undefined, pinyin);

  const inDeck = Boolean(deckSlide);
  const learned = Boolean(deckSlide?.learned);
  const inFlashcards = Boolean(srsRecord);
  const inMistakeBook = Boolean(srsRecord?.inMistakeBook);
  const reviewCount = srsRecord?.reviewCount || 0;
  const isDueNow = Boolean(
    srsRecord && typeof srsRecord.nextReviewTimestamp === 'number' && srsRecord.nextReviewTimestamp <= nowMs
  );

  let stage: UnifiedMasteryStage = 'unseen';
  let stageLabel = 'Chưa học';

  if (
    (srsRecord && (srsRecord.rating === 'mastered' || (srsRecord.rating === 'good' && reviewCount >= 2)) && !isDueNow) ||
    (learned && !inMistakeBook && !isDueNow)
  ) {
    stage = 'mastered';
    stageLabel = 'Đã thuộc';
  } else if (isDueNow || inMistakeBook) {
    stage = 'due';
    stageLabel = inMistakeBook ? 'Hay quên · Cần ôn' : 'Đến hạn ôn';
  } else if (inFlashcards || inDeck) {
    stage = 'learning';
    stageLabel = inFlashcards ? 'Đang ôn SRS' : 'Trong danh sách học';
  }

  return {
    wordId,
    canonicalHanzi,
    inDeck,
    deckSlide,
    learned,
    inFlashcards,
    inMistakeBook,
    isDueNow,
    reviewCount,
    stage,
    stageLabel,
    srsRecord,
  };
}

/**
 * Thêm nhanh một từ vào danh sách học cá nhân VÀ hàng đợi Flashcard SRS mà không tạo bản sao trùng lặp
 * và không buộc người học rời khỏi trang hiện tại.
 */
export function quickAddWordToPersonalFlashcards(
  input: UnifiedWordInput,
  slides: VocabSlide[],
  onAddSlides?: (newSlides: VocabSlide[]) => void,
  studentScope?: string,
  nowMs: number = Date.now()
): {
  slide: VocabSlide | null;
  alreadyInDeck: boolean;
  alreadyInSrs: boolean;
  srsKey: string;
} {
  const canonicalHanzi = getCanonicalHanzi(input.hanzi);
  if (!canonicalHanzi) {
    return { slide: null, alreadyInDeck: false, alreadyInSrs: false, srsKey: '' };
  }

  const stableId = input.wordId?.trim() ||
    (input.numericPinyin ? buildStableWordId(canonicalHanzi, input.numericPinyin) : '');
  const reading = readingOf(stableId, input.pinyin);
  const existingSlide = findDeckSlide(canonicalHanzi, slides, reading);
  const slideToUse =
    existingSlide ||
    createCustomVocabSlide(
      {
        hanzi: canonicalHanzi,
        pinyin: input.pinyin || '',
        hanViet: input.hanViet || '',
        meaning: input.meaning || canonicalHanzi,
        hskLevel: input.hskLevel || 'HSK 1',
        partOfSpeech: input.partOfSpeech || '',
        exampleHanzi: input.exampleHanzi,
        examplePinyin: input.examplePinyin,
        exampleMeaning: input.exampleMeaning,
      },
      slides.length + 1
    );

  if (!existingSlide && slideToUse) {
    // The review queue looks up records by slide ID, including words from the extended dictionary.
    if (stableId) slideToUse.id = stableId;
    onAddSlides?.([slideToUse]);
  }
  const srsRecords = loadStoredSrsRecords(slides, studentScope);
  const existingSrs = findSrsRecordForHanzi(canonicalHanzi, slides, srsRecords, stableId || undefined, input.pinyin);
  // Ưu tiên khóa slide bài học đang có; nếu là từ thêm từ Từ điển v2 có `wordId` ổn định thì dùng `wordId`
  const srsKey =
    existingSlide?.id ||
    stableId ||
    (onAddSlides && slideToUse?.id) ||
    existingSrs?.slideId ||
    slideToUse?.id ||
    getCanonicalWordId(canonicalHanzi);

  // Loại bỏ khóa trùng cũ nếu từ trước đây được lưu bằng khóa tạm (`shadow-srs-*` / `openquiz-video-*`)
  if (existingSrs && existingSrs.slideId !== srsKey && srsRecords[existingSrs.slideId]) {
    delete srsRecords[existingSrs.slideId];
  }

  srsRecords[srsKey] = {
    ...existingSrs,
    slideId: srsKey,
    hanzi: canonicalHanzi,
    pinyin: input.pinyin || slideToUse?.pinyin || existingSrs?.pinyin || '',
    hanViet: input.hanViet || slideToUse?.hanViet || existingSrs?.hanViet || '',
    meaning: input.meaning || slideToUse?.meaning || existingSrs?.meaning || canonicalHanzi,
    hskLevel: input.hskLevel || slideToUse?.hskLevel || existingSrs?.hskLevel || 'HSK 1',
    rating: existingSrs?.rating || 'good',
    intervalLabel: existingSrs?.intervalLabel || 'Sẵn sàng ôn ngay',
    reviewCount: existingSrs?.reviewCount || 0,
    inMistakeBook: existingSrs?.inMistakeBook ?? false,
    nextReviewTimestamp: existingSrs?.nextReviewTimestamp ?? nowMs,
    updatedAt: existingSrs?.updatedAt || input.sourceLabel || 'Thêm nhanh từ Từ điển',
  };

  saveStoredSrsRecords(srsRecords, studentScope);

  return {
    slide: slideToUse,
    alreadyInDeck: Boolean(existingSlide),
    alreadyInSrs: Boolean(existingSrs),
    srsKey,
  };
}

/**
 * Tổng hợp lịch sử học tập thực tế (không số liệu giả) và danh sách gợi ý bước học tiếp theo
 * dựa trên trạng thái SRS, sổ từ hay quên, bài tập và nhiệm vụ hôm nay.
 */
export function buildLearningHistorySnapshot(params: {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  dailyProgress: DailyStudyProgress;
  dailyQuests: DailyQuestState;
  dueReviewCount: number;
}): LearningHistorySnapshot {
  const { slides, srsRecords, dailyProgress, dailyQuests, dueReviewCount } = params;
  const srsList = Object.values(srsRecords);
  const mistakeWordsCount = srsList.filter((r) => r.inMistakeBook).length;
  const masteredSrsCount = srsList.filter(
    (r) => (r.rating === 'mastered' || (r.rating === 'good' && r.reviewCount >= 2)) && !r.inMistakeBook
  ).length;

  return {
    learnedWordsCount: slides.filter((s) => s.learned).length,
    totalDeckWordsCount: slides.length,
    reviewedTodayCount: dailyProgress.reviewedCountToday,
    mistakeWordsCount,
    dueReviewCount,
    masteredSrsCount,
    shadowingDoneToday: dailyQuests.shadowingCount,
    writingDoneToday: dailyQuests.writingCount,
    flashcardDoneToday: dailyQuests.flashcardCount,
  };
}

export function buildNextLearningSteps(params: {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  dailyProgress: DailyStudyProgress;
  dailyQuests: DailyQuestState;
  dueReviewCount: number;
  pendingAssignmentCount: number;
  currentSlideHanzi?: string;
}): NextLearningStep[] {
  const {
    slides,
    srsRecords,
    dailyQuests,
    dueReviewCount,
    pendingAssignmentCount,
    currentSlideHanzi,
  } = params;

  const steps: NextLearningStep[] = [];
  const mistakeCount = Object.values(srsRecords).filter((r) => r.inMistakeBook).length;
  const unlearnedCount = slides.filter((s) => !s.learned).length;

  if (dueReviewCount > 0) {
    steps.push({
      id: 'due-srs',
      title: `Bạn có ${dueReviewCount} từ đến hạn ôn SRS`,
      description: 'Ôn lại đúng thời điểm quên để khóa chặt trí nhớ dài hạn.',
      actionLabel: 'Ôn Flashcard',
      count: dueReviewCount,
      priority: 1,
      target: 'flashcard',
    });
  }

  if (mistakeCount > 0) {
    steps.push({
      id: 'mistakes',
      title: `${mistakeCount} từ trong Sổ từ hay quên`,
      description: 'Tập trung xử lý các từ dễ nhầm trước khi nạp thêm từ mới.',
      actionLabel: 'Ôn từ hay quên',
      count: mistakeCount,
      priority: 2,
      target: 'flashcard',
    });
  }

  if (pendingAssignmentCount > 0) {
    steps.push({
      id: 'homework',
      title: 'Có bài tập mới từ giáo viên chưa nộp',
      description: 'Hoàn thành bài kiểm tra để ghi nhận điểm và phát hiện từ còn yếu.',
      actionLabel: 'Làm bài tập',
      count: pendingAssignmentCount,
      priority: 3,
      target: 'homework',
    });
  }

  if (dailyQuests.writingCount < 3) {
    const remaining = Math.max(1, 3 - dailyQuests.writingCount);
    steps.push({
      id: 'writing-quest',
      title: `Còn ${remaining} chữ chưa luyện viết hôm nay`,
      description: currentSlideHanzi
        ? `Luyện thứ tự nét cho “${currentSlideHanzi}” trong ô 米字格.`
        : 'Rèn trí nhớ mặt chữ qua thứ tự nét chuẩn.',
      actionLabel: 'Luyện viết',
      count: remaining,
      priority: 4,
      target: 'writing',
    });
  }

  if (dailyQuests.shadowingCount < 2) {
    const remaining = Math.max(1, 2 - dailyQuests.shadowingCount);
    steps.push({
      id: 'shadowing-quest',
      title: `Chưa hoàn thành Shadowing hôm nay (còn ${remaining} câu)`,
      description: 'Nghe mẫu và nhại theo để luyện phản xạ phát âm và thanh điệu.',
      actionLabel: 'Luyện Shadowing',
      count: remaining,
      priority: 5,
      target: 'shadowing',
    });
  }

  if (unlearnedCount > 0) {
    steps.push({
      id: 'continue-lesson',
      title: `Còn ${unlearnedCount} từ chưa thuộc trong bài học`,
      description: currentSlideHanzi
        ? `Tiếp tục từ đang học: “${currentSlideHanzi}”.`
        : 'Mở bài học để xem chiết tự, ví dụ và phát âm.',
      actionLabel: 'Học tiếp',
      count: unlearnedCount,
      priority: 6,
      target: 'lesson',
    });
  }

  return steps.sort((a, b) => a.priority - b.priority).slice(0, 4);
}
