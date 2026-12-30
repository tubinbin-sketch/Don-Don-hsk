import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { VocabSlide } from '../../data/chineseData';
import {
  buildLearningHistorySnapshot,
  buildNextLearningSteps,
  getCanonicalHanzi,
  getCanonicalWordId,
  getWordLearningStatus,
  quickAddWordToPersonalFlashcards,
} from '../unifiedVocab';
import {
  buildReturnPath,
  clearLearningReturnContext,
  getLearningReturnContext,
  saveLearningReturnContext,
} from '../learningReturnContext';
import {
  buildScopedActiveSlideStorageKey,
  STORAGE_KEY_ACTIVE_SLIDE_ID,
} from '../../hooks/usePersistentSlideIndex';
import {
  getDailyStudyProgress,
  recordDailyWordReview,
  recordFlashcardReview,
  recordStudyActivity,
} from '../hskStudyHelpers';
import { loadStoredSrsRecords, saveStoredSrsRecords, mergeRemoteFirestoreSrsIntoLocal } from '../hskStudyHelpers';
import { repairAndUpgradeSlide } from '../chineseEngine';
import { requestedFlashcard, flashcardPath } from '../flashcardLink';
import { loadDailyQuests } from '../storageService';

class MemoryStorage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
}

const memLocal = new MemoryStorage();
const memSession = new MemoryStorage();

if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { value: memLocal, configurable: true });
}
if (typeof globalThis.sessionStorage === 'undefined') {
  Object.defineProperty(globalThis, 'sessionStorage', { value: memSession, configurable: true });
}

const SAMPLE_SLIDES: VocabSlide[] = [
  {
    id: 'slide-1',
    index: 0,
    hanzi: '学习',
    pinyin: 'xuéxí',
    hanViet: 'HỌC TẬP',
    meaning: 'học tập',
    hskLevel: 'HSK 1',
    partOfSpeech: 'Động từ',
    learned: true,
    usageNote: 'Dùng cho học tập hàng ngày.',
    illustrationKey: 'laoshi',
    characters: [],
    exampleHanzi: '我每天学习中文。',
    examplePinyin: 'Wǒ měitiān xuéxí Zhōngwén.',
    exampleMeaning: 'Tôi học tiếng Trung mỗi ngày.',
  },
  {
    id: 'slide-2',
    index: 1,
    hanzi: '词典',
    pinyin: 'cídiǎn',
    hanViet: 'TỪ ĐIỂN',
    meaning: 'từ điển',
    hskLevel: 'HSK 2',
    partOfSpeech: 'Danh từ',
    learned: false,
    usageNote: 'Công cụ tra cứu từ vựng.',
    illustrationKey: 'laoshi',
    characters: [],
    exampleHanzi: '这本词典很有用。',
    examplePinyin: 'Zhè běn cídiǎn hěn yǒuyòng.',
    exampleMeaning: 'Cuốn từ điển này rất hữu ích.',
  },
];

describe('Unified Vocabulary & Quick Add to Flashcards', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('normalizes Traditional and whitespace Hanzi into a single canonical wordId', () => {
    assert.equal(getCanonicalHanzi(' 詞典 '), '词典');
    assert.equal(getCanonicalWordId('詞典'), 'word:词典');
    assert.equal(getCanonicalWordId('词典'), getCanonicalWordId('詞典'));
  });

  it('computes unified word learning stages accurately across unseen, learning, due, and mastered', () => {
    const now = 1_700_000_000_000;
    const srsRecords = {
      'slide-1': {
        slideId: 'slide-1',
        hanzi: '学习',
        pinyin: 'xuéxí',
        hanViet: 'HỌC TẬP',
        meaning: 'học tập',
        hskLevel: 'HSK 1',
        rating: 'mastered' as const,
        intervalLabel: '4 ngày',
        reviewCount: 3,
        inMistakeBook: false,
        nextReviewTimestamp: now + 86_400_000,
        updatedAt: 'Hôm nay',
      },
      'slide-2': {
        slideId: 'slide-2',
        hanzi: '词典',
        pinyin: 'cídiǎn',
        hanViet: 'TỪ ĐIỂN',
        meaning: 'từ điển',
        hskLevel: 'HSK 2',
        rating: 'again' as const,
        intervalLabel: '10 phút',
        reviewCount: 1,
        inMistakeBook: true,
        nextReviewTimestamp: now - 10_000,
        updatedAt: 'Hôm nay',
      },
    };

    const mastered = getWordLearningStatus('学习', SAMPLE_SLIDES, srsRecords, now);
    assert.equal(mastered.stage, 'mastered');
    assert.equal(mastered.inDeck, true);
    assert.equal(mastered.inFlashcards, true);

    const due = getWordLearningStatus('詞典', SAMPLE_SLIDES, srsRecords, now);
    assert.equal(due.stage, 'due');
    assert.equal(due.inMistakeBook, true);

    const unseen = getWordLearningStatus('太阳', SAMPLE_SLIDES, srsRecords, now);
    assert.equal(unseen.stage, 'unseen');
    assert.equal(unseen.inDeck, false);
    assert.equal(unseen.inFlashcards, false);
  });

  it('keeps homographs separate in search, review, links, reload and remote undo', (t) => {
    if (typeof window === 'undefined') {
      Object.defineProperty(globalThis, 'window', { value: { localStorage, dispatchEvent: () => true }, configurable: true });
      t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
    }
    const deck: VocabSlide[] = [];
    const append = (batch: VocabSlide[]) => { deck.push(...batch); };
    const scope = 'HV-TONES';
    for (const [hanzi, first, second] of [
      ['好', ['hao3', 'hǎo', 'tốt'], ['hao4', 'hào', 'thích']],
      ['行', ['xing2', 'xíng', 'được'], ['hang2', 'háng', 'hàng']],
    ] as const) {
      const input = ([numericPinyin, pinyin, meaning]: readonly string[]) => ({ hanzi, numericPinyin, pinyin, meaning });
      const a = quickAddWordToPersonalFlashcards(input(first), deck, append, scope, 45);
      const records = loadStoredSrsRecords(deck, scope);
      const progress = { ...records[a.srsKey], easeFactor: 2.16, lapses: 2, reviewCount: 12, inMistakeBook: true };
      records[a.srsKey] = progress;
      saveStoredSrsRecords(records, scope);
      assert.equal(getWordLearningStatus(hanzi, deck, records, 50, second[1]).stage, 'unseen');
      const b = quickAddWordToPersonalFlashcards(input(second), deck, append, scope, 70);
      assert.notEqual(a.srsKey, b.srsKey);
      assert.equal(b.alreadyInDeck || b.alreadyInSrs, false);
      const duplicate = quickAddWordToPersonalFlashcards({ hanzi, pinyin: first[1] }, deck, append, scope, 80);
      assert.equal(duplicate.srsKey, a.srsKey);
      const after = loadStoredSrsRecords(deck, scope);
      assert.deepEqual(after[a.srsKey], progress);
      assert.equal(after[b.srsKey].reviewCount, 0);
      const reloaded = deck.map(repairAndUpgradeSlide);
      const params = new URL(flashcardPath(hanzi, second[1]), 'https://local.test').searchParams;
      const requested = requestedFlashcard(params, reloaded);
      assert.ok(requested);
      assert.equal(requested.pinyin, second[1]);
      assert.equal(requested.meaning, second[2]);
      assert.equal(getWordLearningStatus(hanzi, reloaded, after, 75, second[0]).inMistakeBook, false);
      const undo = { wordId: a.srsKey, hanzi, learned: false, intervalDays: 0, easeFactor: 2.5, repetitions: 0, dueAt: 0 };
      const remaining = mergeRemoteFirestoreSrsIntoLocal([requested], { id: undo }, scope);
      assert.deepEqual(remaining[b.srsKey], after[b.srsKey]);
      assert.equal(remaining[a.srsKey], undefined);
    }
    assert.equal(deck.length, 4);
  });

  it('quickAddWordToPersonalFlashcards adds a new word once and deduplicates repeat clicks', (t) => {
    // Exercise browser persistence instead of the stateless server fallback.
    if (typeof window === 'undefined') {
      Object.defineProperty(globalThis, 'window', { value: { localStorage, dispatchEvent: () => true }, configurable: true });
      t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
    }
    let deck = [...SAMPLE_SLIDES];
    const addedBatches: VocabSlide[][] = [];
    const onAddSlides = (incoming: VocabSlide[]) => {
      addedBatches.push(incoming);
      deck = [...deck, ...incoming];
    };

    const first = quickAddWordToPersonalFlashcards(
      {
        hanzi: '温暖',
        wordId: '温暖|wen1 nuan3',
        pinyin: 'wēnnuǎn',
        hanViet: 'ÔN NOÃN',
        meaning: 'ấm áp',
        hskLevel: 'HSK 3',
      },
      deck,
      onAddSlides,
      'HV-TEST',
      1_700_000_000_000
    );

    assert.equal(first.alreadyInDeck, false);
    assert.equal(first.srsKey, addedBatches[0][0].id);
    assert.equal(first.alreadyInSrs, false);
    assert.equal(addedBatches.length, 1);
    assert.equal(deck.filter((s) => s.hanzi === '温暖').length, 1);

    const second = quickAddWordToPersonalFlashcards(
      {
        hanzi: '溫暖', // Traditional form of 温暖
        pinyin: 'wēnnuǎn',
        meaning: 'ấm áp',
      },
      deck,
      onAddSlides,
      'HV-TEST',
      1_700_000_001_000
    );

    assert.equal(second.alreadyInDeck, true);
    assert.equal(second.alreadyInSrs, true);
    assert.equal(addedBatches.length, 1); // No duplicate slide added
    assert.equal(deck.filter((s) => getCanonicalHanzi(s.hanzi) === '温暖').length, 1);
  });
});

describe('Cross-Feature Return Context', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('saves, retrieves, and clears return context cleanly', () => {
    saveLearningReturnContext({
      route: '/shadowing',
      path: '/shadowing?che-do=passage&bai=jing-ye-si',
      itemId: 'jing-ye-si',
      sentenceIndex: 2,
      label: 'Bài luyện Shadowing',
      subtitle: 'Tra từ “明月”',
    });

    const ctx = getLearningReturnContext();
    assert.ok(ctx);
    assert.equal(ctx.route, '/shadowing');
    assert.equal(ctx.itemId, 'jing-ye-si');
    assert.equal(ctx.sentenceIndex, 2);
    assert.equal(ctx.path, '/shadowing?che-do=passage&bai=jing-ye-si&cau=2');
    assert.equal(ctx.label, 'Bài luyện Shadowing');
    assert.equal(ctx.subtitle, 'Tra từ “明月”');

    const videoPath = buildReturnPath({
      route: '/shadowing',
      path: '/shadowing?che-do=video',
      itemId: 'dQw4w9WgXcQ',
      sentenceIndex: 4,
      timestamp: 87.9,
    });
    assert.equal(videoPath, '/shadowing?che-do=video&video=dQw4w9WgXcQ&cau=4&t=87');

    const lessonPath = buildReturnPath({
      route: '/hoc',
      path: '/hoc',
      itemId: 'slide-2',
    });
    assert.equal(lessonPath, '/hoc?slide=slide-2');

    clearLearningReturnContext();
    assert.equal(getLearningReturnContext(), null);
  });
});

describe('Scoped Active Slide Recovery & Separated Study Progress Counters', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    if (typeof (globalThis as unknown as { window?: unknown }).window === 'undefined') {
      Object.defineProperty(globalThis, 'window', {
        value: {
          localStorage,
          sessionStorage,
          dispatchEvent: () => true,
        },
        configurable: true,
      });
    }
  });

  it('builds isolated localStorage keys per account and classroom while preserving legacy fallback key', () => {
    assert.equal(buildScopedActiveSlideStorageKey(''), STORAGE_KEY_ACTIVE_SLIDE_ID);
    assert.equal(
      buildScopedActiveSlideStorageKey('HV-001__class-A'),
      `${STORAGE_KEY_ACTIVE_SLIDE_ID}_hv-001__class-a`
    );
    assert.notEqual(
      buildScopedActiveSlideStorageKey('HV-001__class-A'),
      buildScopedActiveSlideStorageKey('HV-002__class-B')
    );
  });

  it('separates reviewedWordIdsToday from completedActivitiesToday and isolates flashcard quest', () => {
    const fixedDate = new Date('2026-06-15T10:00:00Z');

    // Non-vocab activities (homework, video, shadowing) go into completedActivitiesToday ONLY
    recordStudyActivity(SAMPLE_SLIDES, fixedDate, {
      id: 'assignment:hw-1',
      type: 'assignment',
    });
    recordStudyActivity(SAMPLE_SLIDES, fixedDate, {
      id: 'video:abc123:温暖',
      type: 'video',
    });
    recordStudyActivity(SAMPLE_SLIDES, fixedDate, {
      id: 'shadowing:s-1',
      type: 'shadowing',
    });
    // Duplicate activity ID should be deduplicated
    recordStudyActivity(SAMPLE_SLIDES, fixedDate, {
      id: 'shadowing:s-1',
      type: 'shadowing',
    });

    const afterActivities = getDailyStudyProgress(SAMPLE_SLIDES, fixedDate);
    assert.equal(afterActivities.reviewedCountToday, 0);
    assert.deepEqual(afterActivities.reviewedWordIdsToday, []);
    assert.equal(afterActivities.completedActivitiesToday?.length, 3);
    assert.equal(afterActivities.completedActivities?.length, 3);
    assert.equal(loadDailyQuests(fixedDate.getTime()).flashcardCount, 0);

    // Non-vocab prefixed IDs are rejected from reviewedWordIdsToday
    recordDailyWordReview('assignment:hw-1', SAMPLE_SLIDES, fixedDate);
    assert.equal(getDailyStudyProgress(SAMPLE_SLIDES, fixedDate).reviewedCountToday, 0);

    // Real vocab review deduplicates IDs and does NOT increment flashcard quest
    recordDailyWordReview('slide-1', SAMPLE_SLIDES, fixedDate);
    recordDailyWordReview('slide-1', SAMPLE_SLIDES, fixedDate);
    assert.deepEqual(getDailyStudyProgress(SAMPLE_SLIDES, fixedDate).reviewedWordIdsToday, ['slide-1']);
    assert.equal(loadDailyQuests(fixedDate.getTime()).flashcardCount, 0);

    // Only real Flashcard SRS rating increments flashcard quest
    recordFlashcardReview('slide-2', SAMPLE_SLIDES, fixedDate);
    const finalProgress = getDailyStudyProgress(SAMPLE_SLIDES, fixedDate);
    assert.deepEqual(finalProgress.reviewedWordIdsToday, ['slide-1', 'slide-2']);
    assert.equal(finalProgress.reviewedCountToday, 2);
    assert.equal(finalProgress.completedActivitiesToday?.length, 3);
    assert.equal(loadDailyQuests(fixedDate.getTime()).flashcardCount, 1);
  });
});

describe('Dashboard Next-Step Learning Guidance & Real History', () => {
  it('prioritizes due SRS, mistakes, and homework using 100% real data', () => {
    const srsRecords = {
      'slide-2': {
        slideId: 'slide-2',
        hanzi: '词典',
        pinyin: 'cídiǎn',
        hanViet: 'TỪ ĐIỂN',
        meaning: 'từ điển',
        hskLevel: 'HSK 2',
        rating: 'again' as const,
        intervalLabel: '10 phút',
        reviewCount: 1,
        inMistakeBook: true,
        nextReviewTimestamp: 1000,
        updatedAt: 'Hôm nay',
      },
    };
    const dailyProgress = {
      todayDate: '2026-05-01',
      lastActiveDate: '2026-05-01',
      reviewedCountToday: 4,
      dailyGoal: 10 as const,
      streakDays: 2,
      activeDates: ['2026-05-01'],
      frozenDates: [],
      freezeCards: 1,
      freezeUsedToday: false,
      reviewedWordIdsToday: ['slide-1'],
    };
    const dailyQuests = {
      dateKey: '2026-05-01',
      lastActiveDateKey: '2026-05-01',
      flashcardCount: 4,
      writingCount: 1,
      shadowingCount: 0,
      xpEarnedToday: 0,
      totalXp: 50,
      streakDays: 2,
      completedQuestIds: [],
      updatedAt: '2026-05-01T00:00:00.000Z',
    };

    const snapshot = buildLearningHistorySnapshot({
      slides: SAMPLE_SLIDES,
      srsRecords,
      dailyProgress,
      dailyQuests,
      dueReviewCount: 3,
    });
    assert.equal(snapshot.learnedWordsCount, 1);
    assert.equal(snapshot.totalDeckWordsCount, 2);
    assert.equal(snapshot.mistakeWordsCount, 1);
    assert.equal(snapshot.reviewedTodayCount, 4);
    assert.equal(snapshot.writingDoneToday, 1);
    assert.equal(snapshot.shadowingDoneToday, 0);

    const steps = buildNextLearningSteps({
      slides: SAMPLE_SLIDES,
      srsRecords,
      dailyProgress,
      dailyQuests,
      dueReviewCount: 3,
      pendingAssignmentCount: 1,
      currentSlideHanzi: '词典',
    });

    assert.equal(steps.length, 4);
    assert.equal(steps[0].id, 'due-srs');
    assert.equal(steps[1].id, 'mistakes');
    assert.equal(steps[2].id, 'homework');
    assert.equal(steps[3].id, 'writing-quest');
  });
});
