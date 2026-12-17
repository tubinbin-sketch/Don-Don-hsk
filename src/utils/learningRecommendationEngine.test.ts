import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { VocabSlide } from '../data/chineseData';
import type { DailyStudyProgress, SrsWordRecord } from './hskStudyHelpers';
import {
  analyzeWeaknesses,
  buildDailyLearningPlan,
  buildHskLearningPath,
  computeLearningStatistics,
  DEFAULT_LEARNING_PROFILE,
  generateDeterministicRecommendations,
} from './learningRecommendationEngine';

const sampleSlides: VocabSlide[] = [
  {
    id: 'w1',
    index: 1,
    hanzi: '学习',
    pinyin: 'xuéxí',
    hanViet: 'HỌC TẬP',
    meaning: 'học tập',
    partOfSpeech: 'Động từ',
    hskLevel: 'HSK 1',
    exampleHanzi: '我学习汉语。',
    examplePinyin: 'Wǒ xuéxí Hànyǔ.',
    exampleMeaning: 'Tôi học tiếng Trung.',
    usageNote: '',
    illustrationKey: 'laoshi',
    characters: [],
    learned: true,
  },
  {
    id: 'w2',
    index: 2,
    hanzi: '朋友',
    pinyin: 'péngyou',
    hanViet: 'BẰNG HỮU',
    meaning: 'bạn bè',
    partOfSpeech: 'Danh từ',
    hskLevel: 'HSK 1',
    exampleHanzi: '他是我的朋友。',
    examplePinyin: 'Tā shì wǒ de péngyou.',
    exampleMeaning: 'Anh ấy là bạn của tôi.',
    usageNote: '',
    illustrationKey: 'pengyou',
    characters: [],
    learned: false,
  },
  {
    id: 'w3',
    index: 3,
    hanzi: '准备',
    pinyin: 'zhǔnbèi',
    hanViet: 'CHUẨN BỊ',
    meaning: 'chuẩn bị',
    partOfSpeech: 'Động từ',
    hskLevel: 'HSK 2',
    exampleHanzi: '我准备考试。',
    examplePinyin: 'Wǒ zhǔnbèi kǎoshì.',
    exampleMeaning: 'Tôi chuẩn bị thi.',
    usageNote: '',
    illustrationKey: 'ting',
    characters: [],
    learned: false,
  },
];

const emptyDailyProgress: DailyStudyProgress = {
  todayDate: '2026-06-01',
  streakDays: 0,
  lastActiveDate: '',
  dailyGoal: 10,
  reviewedWordIdsToday: [],
  reviewedCountToday: 0,
  freezeCards: 0,
  activeDates: [],
  frozenDates: [],
};

describe('Intelligent Learning Dashboard Recommendation Engine (Prompt 04)', () => {
  it('returns zeroed statistics and honest empty weakness state when learner has no activity', () => {
    const stats = computeLearningStatistics({
      slides: sampleSlides.map((s) => ({ ...s, learned: false })),
      srsRecords: {},
      dailyProgress: emptyDailyProgress,
    });
    assert.equal(stats.hasRealActivity, false);
    assert.equal(stats.wordsLearned, 0);
    assert.equal(stats.totalStudyMinutes, 0);
    assert.equal(stats.averageQuizAccuracyPct, null);

    const weaknesses = analyzeWeaknesses({
      slides: sampleSlides,
      srsRecords: {},
    });
    assert.equal(weaknesses.hasSufficientData, false);
    assert.equal(weaknesses.weakWords.length, 0);
    assert.equal(weaknesses.weakSkills.length, 0);
  });

  it('deduplicates quiz attempts by id and computes real accuracy and weak skills', () => {
    const nowMs = Date.UTC(2026, 5, 1, 12, 0, 0);
    const srsRecords: Record<string, SrsWordRecord> = {
      w1: {
        slideId: 'w1',
        hanzi: '学习',
        pinyin: 'xuéxí',
        hanViet: 'HỌC TẬP',
        meaning: 'học tập',
        hskLevel: 'HSK 1',
        rating: 'good',
        intervalLabel: '14 ngày',
        reviewCount: 4,
        intervalDays: 14,
        easeFactor: 2.5,
        nextReviewTimestamp: nowMs + 86_400_000,
        updatedAt: '2026-06-01T08:00:00Z',
        inMistakeBook: false,
        lapses: 0,
      },
      w2: {
        slideId: 'w2',
        hanzi: '朋友',
        pinyin: 'péngyou',
        hanViet: 'BẰNG HỮU',
        meaning: 'bạn bè',
        hskLevel: 'HSK 1',
        rating: 'forgot',
        intervalLabel: '1 ngày',
        reviewCount: 1,
        intervalDays: 1,
        easeFactor: 1.8,
        nextReviewTimestamp: nowMs - 10_000,
        updatedAt: '2026-06-01T08:00:00Z',
        inMistakeBook: true,
        lapses: 3,
      },
    };

    const stats = computeLearningStatistics({
      slides: sampleSlides,
      srsRecords,
      dailyProgress: {
        ...emptyDailyProgress,
        reviewedCountToday: 5,
        streakDays: 3,
        activeDates: ['2026-06-01', '2026-05-31'],
      },
      quizAttempts: [
        { id: 'q1', skill: 'listening', score: 6, maxScore: 10, completedAt: '2026-06-01T08:00:00Z' },
        { id: 'q1', skill: 'listening', score: 6, maxScore: 10, completedAt: '2026-06-01T08:00:00Z' },
        { id: 'q2', skill: 'reading', score: 9, maxScore: 10, completedAt: '2026-06-01T09:00:00Z' },
      ],
      nowMs,
    });

    assert.equal(stats.quizCount, 2); // Deduplicated q1
    assert.equal(stats.averageQuizAccuracyPct, 75);
    assert.equal(stats.wordsMastered, 1);
    assert.equal(stats.dueReviewWords, 1);

    const weaknesses = analyzeWeaknesses({
      slides: sampleSlides,
      srsRecords,
      quizAttempts: [
        { id: 'q1', skill: 'listening', score: 6, maxScore: 10, completedAt: '2026-06-01T08:00:00Z' },
      ],
    });
    assert.equal(weaknesses.hasSufficientData, true);
    assert.equal(weaknesses.weakWords[0].hanzi, '朋友');
    assert.equal(weaknesses.weakSkills[0].skill, 'listening');
    assert.equal(weaknesses.weakSkills[0].accuracyPct, 60);
  });

  it('builds a flexible daily learning plan tailored to time budget and pending assignments', () => {
    const stats = computeLearningStatistics({
      slides: sampleSlides,
      srsRecords: {},
      dailyProgress: emptyDailyProgress,
    });
    const weaknesses = analyzeWeaknesses({ slides: sampleSlides, srsRecords: {} });

    for (const dailyGoalMinutes of [5, 10, 15, 20, 30, 45, 60] as const) {
      for (const hasPendingAssignment of [true, false]) {
        const plan = buildDailyLearningPlan({
          profile: { ...DEFAULT_LEARNING_PROFILE, dailyGoalMinutes }, stats, weaknesses, hasPendingAssignment,
        });
        assert.ok(plan.length && plan.reduce((total, step) => total + step.estimatedMinutes, 0) <= dailyGoalMinutes);
      }
    }

    const shortPlan = buildDailyLearningPlan({
      profile: { ...DEFAULT_LEARNING_PROFILE, dailyGoalMinutes: 10 },
      stats,
      weaknesses,
      hasPendingAssignment: false,
    });
    assert.ok(shortPlan.length <= 2, '10-minute plan should stay compact');

    const withAssignmentPlan = buildDailyLearningPlan({
      profile: { ...DEFAULT_LEARNING_PROFILE, dailyGoalMinutes: 30 },
      stats,
      weaknesses,
      hasPendingAssignment: true,
    });
    assert.equal(withAssignmentPlan[0].id, 'plan-assignment');

    const recs = generateDeterministicRecommendations({
      profile: DEFAULT_LEARNING_PROFILE,
      stats: { ...stats, dueReviewWords: 7 },
      weaknesses,
      hasPendingAssignment: true,
    });
    assert.equal(recs[0].id, 'rec-assignment');
    assert.equal(recs[1].id, 'rec-due-srs');
  });

  it('maps HSK 1-6 learning path with HSK 3.0 readiness labels', () => {
    const path = buildHskLearningPath({
      slides: sampleSlides,
      srsRecords: {},
      targetHskLevel: 2,
    });
    assert.equal(path.length, 6);
    assert.equal(path[0].hsk30BandLabel, 'HSK 3.0 · Sơ cấp 1');
    assert.equal(path[0].learnedWords, 1);
    assert.equal(path[0].totalDeckWords, 2);
  });
});
