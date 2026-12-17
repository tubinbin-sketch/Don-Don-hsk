import { progressKeys, learnerKey } from './learnerStorage';
import type { VocabSlide } from '../data/chineseData';
import type { SrsWordRecord, DailyStudyProgress } from './hskStudyHelpers';
import type { DailyQuestState } from './storageService';
import { normalizeReminderHour, STREAK_WARNING_HOUR } from './achievements';

export type LearningSkillKey =
  | 'vocabulary'
  | 'grammar'
  | 'reading'
  | 'listening'
  | 'speaking'
  | 'writing';

export interface UserLearningProfile {
  targetHskLevel: 1 | 2 | 3 | 4 | 5 | 6;
  dailyGoalMinutes: 5 | 10 | 15 | 20 | 30 | 45 | 60;
  weeklyGoalDays: 3 | 5 | 7;
  focusSkills: LearningSkillKey[];
  /** Giờ (0–23, giờ máy) bắt đầu nhắc giữ chuỗi nếu hôm nay chưa học. Mặc định 18. */
  streakReminderHour: number;
  /** Đã bật nhắc giữ chuỗi bằng thông báo trình duyệt (người học tự bật). */
  streakReminderNotify: boolean;
  updatedAt: string;
}

export interface QuizAttemptSummary {
  id: string;
  skill?: LearningSkillKey;
  score: number;
  maxScore: number;
  completedAt: string;
}

export interface LearningStatisticsSnapshot {
  totalStudyMinutes: number;
  wordsLearned: number;
  wordsMastered: number;
  dueReviewWords: number;
  lessonsCompleted: number;
  quizCount: number;
  averageQuizAccuracyPct: number | null;
  currentStreakDays: number;
  weeklyActiveDays: number;
  todayGoalPct: number;
  hasRealActivity: boolean;
}

export interface WeakWordInsight {
  slideId: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  hskLevel: number;
  reason: string;
  severity: 'high' | 'medium';
}

export interface WeakSkillInsight {
  skill: LearningSkillKey;
  label: string;
  accuracyPct: number;
  attempts: number;
  actionPath: string;
  actionLabel: string;
}

export interface WeaknessAnalysisResult {
  hasSufficientData: boolean;
  weakWords: WeakWordInsight[];
  weakSkills: WeakSkillInsight[];
  summaryNote: string;
}

export interface DailyLearningPlanItem {
  id: string;
  skill: LearningSkillKey;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  priority: 1 | 2 | 3;
  completed: boolean;
  actionPath: string;
  actionLabel: string;
}

export interface HskPathLevelProgress {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  hsk30BandLabel: string;
  totalDeckWords: number;
  learnedWords: number;
  masteredWords: number;
  completionPct: number;
  status: 'completed' | 'in_progress' | 'upcoming';
}

export interface DeterministicRecommendation {
  id: string;
  headline: string;
  reason: string;
  actionPath: string;
  actionLabel: string;
  priority: 'high' | 'medium' | 'low';
}

export const LEARNING_PROFILE_STORAGE_KEY = progressKeys.profile;

export const DEFAULT_LEARNING_PROFILE: UserLearningProfile = {
  targetHskLevel: 2,
  dailyGoalMinutes: 20,
  weeklyGoalDays: 5,
  focusSkills: ['vocabulary', 'listening', 'writing'],
  streakReminderHour: STREAK_WARNING_HOUR,
  streakReminderNotify: false,
  updatedAt: new Date(0).toISOString(),
};

const SKILL_META: Record<
  LearningSkillKey,
  { label: string; actionPath: string; actionLabel: string }
> = {
  vocabulary: {
    label: 'Từ vựng & Flashcard',
    actionPath: '/flashcard',
    actionLabel: 'Ôn Flashcard SRS',
  },
  grammar: {
    label: 'Ngữ pháp & Ghép câu',
    actionPath: '/luyen-tap/ghep-cau',
    actionLabel: 'Luyện ghép câu',
  },
  reading: {
    label: 'Đọc hiểu',
    actionPath: '/shadowing',
    actionLabel: 'Mở bài đọc hiểu',
  },
  listening: {
    label: 'Nghe hiểu',
    actionPath: '/shadowing',
    actionLabel: 'Luyện nghe Shadowing',
  },
  speaking: {
    label: 'Nói & Phát âm',
    actionPath: '/shadowing',
    actionLabel: 'Luyện nói Shadowing',
  },
  writing: {
    label: 'Viết chữ Hán',
    actionPath: '/viet-chu',
    actionLabel: 'Mở phòng luyện viết',
  },
};

const HSK30_BAND_MAP: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: 'HSK 3.0 · Sơ cấp 1',
  2: 'HSK 3.0 · Sơ cấp 2',
  3: 'HSK 3.0 · Sơ cấp 3',
  4: 'HSK 3.0 · Trung cấp 4',
  5: 'HSK 3.0 · Trung cấp 5',
  6: 'HSK 3.0 · Trung cấp 6',
};

export function normalizeLearningProfile(
  raw: Partial<UserLearningProfile> | null | undefined
): UserLearningProfile {
  const level = raw?.targetHskLevel;
  const targetHskLevel: 1 | 2 | 3 | 4 | 5 | 6 =
    level === 1 || level === 2 || level === 3 || level === 4 || level === 5 || level === 6
      ? level
      : DEFAULT_LEARNING_PROFILE.targetHskLevel;

  const mins = raw?.dailyGoalMinutes;
  const dailyGoalMinutes: 5 | 10 | 15 | 20 | 30 | 45 | 60 =
    mins === 5 || mins === 10 || mins === 15 || mins === 20 || mins === 30 || mins === 45 || mins === 60
      ? mins
      : DEFAULT_LEARNING_PROFILE.dailyGoalMinutes;

  const weekly = raw?.weeklyGoalDays;
  const weeklyGoalDays: 3 | 5 | 7 =
    weekly === 3 || weekly === 5 || weekly === 7
      ? weekly
      : DEFAULT_LEARNING_PROFILE.weeklyGoalDays;

  const validSkills = (Array.isArray(raw?.focusSkills) ? raw!.focusSkills : []).filter(
    (s): s is LearningSkillKey =>
      s === 'vocabulary' ||
      s === 'grammar' ||
      s === 'reading' ||
      s === 'listening' ||
      s === 'speaking' ||
      s === 'writing'
  );

  return {
    targetHskLevel,
    dailyGoalMinutes,
    weeklyGoalDays,
    focusSkills:
      validSkills.length > 0 ? Array.from(new Set(validSkills)) : DEFAULT_LEARNING_PROFILE.focusSkills,
    streakReminderHour: normalizeReminderHour(raw?.streakReminderHour),
    streakReminderNotify: raw?.streakReminderNotify === true,
    updatedAt: typeof raw?.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : new Date().toISOString(),
  };
}

export function loadUserLearningProfile(): UserLearningProfile {
  if (typeof window === 'undefined') return DEFAULT_LEARNING_PROFILE;
  try {
    const raw = window.localStorage.getItem(learnerKey(LEARNING_PROFILE_STORAGE_KEY));
    if (!raw) return DEFAULT_LEARNING_PROFILE;
    return normalizeLearningProfile(JSON.parse(raw) as Partial<UserLearningProfile>);
  } catch {
    return DEFAULT_LEARNING_PROFILE;
  }
}

export function saveUserLearningProfile(
  patch: Partial<UserLearningProfile>
): UserLearningProfile {
  const current = loadUserLearningProfile();
  const next = normalizeLearningProfile({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(learnerKey(LEARNING_PROFILE_STORAGE_KEY), JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('dondon_learning_profile_updated', { detail: next }));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

/**
 * Tính toàn bộ thống kê học tập từ dữ liệu thực (SRS, bài học, nhiệm vụ ngày, lịch sử bài kiểm tra).
 * Không bao giờ tạo số liệu ảo; khử trùng lặp quiz theo id để tránh đếm kép.
 */
function parseHskLevelNumber(raw: string | number | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(1, Math.min(6, Math.round(raw)));
  }
  const match = String(raw || '').match(/[1-6]/);
  return match ? Number(match[0]) : 1;
}

export function computeLearningStatistics(params: {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  dailyProgress: DailyStudyProgress;
  dailyQuests?: DailyQuestState | null;
  quizAttempts?: QuizAttemptSummary[];
  nowMs?: number;
}): LearningStatisticsSnapshot {
  const { slides, srsRecords, dailyProgress, dailyQuests, quizAttempts = [] } = params;
  const nowMs = params.nowMs ?? Date.now();

  let wordsLearned = 0;
  let wordsMastered = 0;
  let dueReviewWords = 0;
  let totalReviews = 0;

  for (const slide of slides) {
    const rec = srsRecords[slide.id];
    const reviews = rec?.reviewCount ?? 0;
    const intervalDays = rec?.intervalDays ?? 0;
    const isLearned = Boolean(slide.learned) || reviews > 0;
    if (isLearned) wordsLearned += 1;
    if (rec && (rec.rating === 'mastered' || (reviews >= 3 && intervalDays >= 7))) {
      wordsMastered += 1;
    }
    if (
      rec &&
      typeof rec.nextReviewTimestamp === 'number' &&
      rec.nextReviewTimestamp <= nowMs &&
      (reviews > 0 || rec.inMistakeBook)
    ) {
      dueReviewWords += 1;
    }
    if (rec) {
      totalReviews += Math.max(0, reviews);
    }
  }

  // Khử trùng lặp bài làm theo ID trước khi tính điểm trung bình
  const uniqueQuizMap = new Map<string, QuizAttemptSummary>();
  for (const attempt of quizAttempts) {
    if (!attempt?.id || attempt.maxScore <= 0) continue;
    uniqueQuizMap.set(attempt.id, attempt);
  }
  const dedupedQuizzes = Array.from(uniqueQuizMap.values());
  const quizCount = dedupedQuizzes.length;

  let averageQuizAccuracyPct: number | null = null;
  if (quizCount > 0) {
    const totalPct = dedupedQuizzes.reduce(
      (sum, q) => sum + Math.max(0, Math.min(100, (q.score / q.maxScore) * 100)),
      0
    );
    averageQuizAccuracyPct = Math.round(totalPct / quizCount);
  }

  // Số ngày có hoạt động trong 7 ngày gần nhất từ lịch sử thực (activeDates)
  const activeDates = Array.isArray(dailyProgress.activeDates) ? dailyProgress.activeDates : [];
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const weeklyActiveDays = activeDates.filter((key) => {
    const parsed = Date.parse(key);
    return !Number.isNaN(parsed) && parsed >= sevenDaysAgo;
  }).length;

  // Ước lượng phút học bảo thủ chỉ dựa trên hành động đã thực hiện (không bịa số)
  const reviewedToday = Math.max(0, dailyProgress.reviewedCountToday || 0);
  const completedActivitiesCount = Array.isArray(dailyProgress.completedActivitiesToday)
    ? dailyProgress.completedActivitiesToday.length
    : 0;
  const questActions = dailyQuests
    ? (dailyQuests.flashcardCount || 0) +
      (dailyQuests.writingCount || 0) * 2 +
      (dailyQuests.shadowingCount || 0) * 3
    : 0;
  const totalStudyMinutes = Math.round(
    Math.max(reviewedToday, totalReviews) * 0.5 +
      questActions * 0.5 +
      completedActivitiesCount * 3 +
      quizCount * 4
  );

  const lessonsCompleted = Math.floor(wordsLearned / 10);
  const goalTarget = Math.max(1, dailyProgress.dailyGoal || 10);
  const todayGoalPct = Math.min(100, Math.round((reviewedToday / goalTarget) * 100));

  const hasRealActivity =
    wordsLearned > 0 ||
    totalReviews > 0 ||
    quizCount > 0 ||
    reviewedToday > 0 ||
    completedActivitiesCount > 0 ||
    questActions > 0;

  return {
    totalStudyMinutes,
    wordsLearned,
    wordsMastered,
    dueReviewWords,
    lessonsCompleted,
    quizCount,
    averageQuizAccuracyPct,
    currentStreakDays: dailyProgress.streakDays || 0,
    weeklyActiveDays: Math.min(7, weeklyActiveDays),
    todayGoalPct,
    hasRealActivity,
  };
}

/**
 * Phân tích điểm yếu thuần xác định từ dữ liệu SRS (từ trong sổ lỗi / easeFactor thấp)
 * và kết quả bài kiểm tra theo kỹ năng. Không tạo cảnh báo giả khi chưa đủ dữ liệu.
 */
export function analyzeWeaknesses(params: {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  quizAttempts?: QuizAttemptSummary[];
}): WeaknessAnalysisResult {
  const { slides, srsRecords, quizAttempts = [] } = params;

  const weakWords: WeakWordInsight[] = [];
  for (const slide of slides) {
    const rec = srsRecords[slide.id];
    if (!rec) continue;
    const isMistake = Boolean(rec.inMistakeBook);
    const lowEase = rec.reviewCount > 0 && typeof rec.easeFactor === 'number' && rec.easeFactor < 2.1;
    const lapses = rec.lapses ?? 0;
    const repeatedWrong = lapses >= 2;

    if (isMistake || lowEase || repeatedWrong) {
      weakWords.push({
        slideId: slide.id,
        hanzi: slide.hanzi,
        pinyin: slide.pinyin,
        meaning: slide.meaning,
        hskLevel: parseHskLevelNumber(slide.hskLevel),
        reason: isMistake
          ? 'Đang nằm trong sổ từ hay quên'
          : repeatedWrong
          ? `Đã quên ${lapses} lần khi ôn`
          : 'Độ nhớ còn thấp, cần ôn lại sớm',
        severity: isMistake || repeatedWrong ? 'high' : 'medium',
      });
    }
  }

  weakWords.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
    return a.hskLevel - b.hskLevel;
  });

  // Tổng hợp độ chính xác theo từng kỹ năng từ các bài làm có gắn skill
  const skillBuckets = new Map<LearningSkillKey, { totalPct: number; count: number }>();
  for (const attempt of quizAttempts) {
    if (!attempt.skill || attempt.maxScore <= 0) continue;
    const pct = Math.max(0, Math.min(100, (attempt.score / attempt.maxScore) * 100));
    const current = skillBuckets.get(attempt.skill) || { totalPct: 0, count: 0 };
    current.totalPct += pct;
    current.count += 1;
    skillBuckets.set(attempt.skill, current);
  }

  const weakSkills: WeakSkillInsight[] = [];
  for (const [skill, bucket] of skillBuckets.entries()) {
    const accuracyPct = Math.round(bucket.totalPct / bucket.count);
    if (accuracyPct < 75) {
      const meta = SKILL_META[skill];
      weakSkills.push({
        skill,
        label: meta.label,
        accuracyPct,
        attempts: bucket.count,
        actionPath: meta.actionPath,
        actionLabel: meta.actionLabel,
      });
    }
  }
  weakSkills.sort((a, b) => a.accuracyPct - b.accuracyPct);

  const hasSufficientData = weakWords.length > 0 || weakSkills.length > 0;
  const summaryNote = hasSufficientData
    ? `Phát hiện ${weakWords.length} từ cần củng cố${
        weakSkills.length > 0 ? ` và ${weakSkills.length} kỹ năng dưới 75% độ chính xác` : ''
      }.`
    : 'Chưa ghi nhận điểm yếu nào. Hãy ôn Flashcard hoặc hoàn thành ít nhất một bài luyện tập để hệ thống phân tích chính xác.';

  return {
    hasSufficientData,
    weakWords: weakWords.slice(0, 6),
    weakSkills,
    summaryNote,
  };
}

/**
 * Xây dựng Kế hoạch học tập hôm nay có chọn lọc theo thời lượng mục tiêu (10–60 phút),
 * số từ đến hạn ôn SRS, bài tập lớp được giao và kỹ năng yếu — không ép buộc đủ 6 kỹ năng mỗi ngày.
 */
export function buildDailyLearningPlan(params: {
  profile: UserLearningProfile;
  stats: LearningStatisticsSnapshot;
  weaknesses: WeaknessAnalysisResult;
  dailyQuests?: DailyQuestState | null;
  hasPendingAssignment?: boolean;
}): DailyLearningPlanItem[] {
  const { profile, stats, weaknesses, dailyQuests, hasPendingAssignment = false } = params;
  const items: DailyLearningPlanItem[] = [];
  let remainingBudget: number = profile.dailyGoalMinutes;

  // 1. Ưu tiên cao nhất: Bài tập giáo viên giao (nếu đang có)
  if (hasPendingAssignment) {
    items.push({
      id: 'plan-assignment',
      skill: 'grammar',
      title: 'Hoàn thành bài tập lớp được giao',
      subtitle: 'Ưu tiên nộp đúng hạn để giáo viên và AI phản hồi chi tiết.',
      estimatedMinutes: Math.min(15, remainingBudget),
      priority: 1,
      completed: false,
      actionPath: '/bai-tap',
      actionLabel: 'Làm bài tập',
    });
    remainingBudget -= items[0].estimatedMinutes;
    if (!remainingBudget) return items;
  }

  // 2. Từ vựng SRS đến hạn hoặc học từ mới
  const vocabMinutes = Math.min(remainingBudget, profile.dailyGoalMinutes <= 10 ? 5 : 8);
  const targetWords = vocabMinutes <= 5 ? 5 : 10;
  const flashcardDone = (dailyQuests?.flashcardCount || 0) >= targetWords;
  items.push({
    id: 'plan-vocab-srs',
    skill: 'vocabulary',
    title:
      stats.dueReviewWords > 0
        ? `Ôn ${Math.min(stats.dueReviewWords, targetWords)} từ đến hạn SRS`
        : `Học ${targetWords} từ mới mục tiêu HSK ${profile.targetHskLevel}`,
    subtitle:
      weaknesses.weakWords.length > 0
        ? `Tập trung củng cố ${weaknesses.weakWords.length} từ hay quên trong sổ lỗi.`
        : 'Củng cố trí nhớ dài hạn theo thuật toán lặp lại ngắt quãng.',
    estimatedMinutes: vocabMinutes,
    priority: 1,
    completed: flashcardDone,
    actionPath: '/flashcard',
    actionLabel: flashcardDone ? 'Ôn thêm' : 'Ôn Flashcard',
  });
  remainingBudget -= vocabMinutes;

  // 3. Nếu mục tiêu >= 15 phút: thêm kỹ năng yếu nhất hoặc kỹ năng ưu tiên (viết / nghe nói)
  if (remainingBudget >= 5) {
    const weakestSkill = weaknesses.weakSkills[0];
    if (weakestSkill) {
      items.push({
        id: `plan-weak-${weakestSkill.skill}`,
        skill: weakestSkill.skill,
        title: `Củng cố ${weakestSkill.label}`,
        subtitle: `Độ chính xác gần đây ${weakestSkill.accuracyPct}% — luyện ngắn để nâng điểm.`,
        estimatedMinutes: Math.min(10, remainingBudget),
        priority: 2,
        completed: false,
        actionPath: weakestSkill.actionPath,
        actionLabel: weakestSkill.actionLabel,
      });
      remainingBudget -= Math.min(10, remainingBudget);
    } else if (profile.focusSkills.includes('writing') || items.length < 3) {
      const writingDone = (dailyQuests?.writingCount || 0) >= 3;
      items.push({
        id: 'plan-writing',
        skill: 'writing',
        title: 'Luyện viết 3 chữ Hán trên ô 米字格',
        subtitle: 'Ghi nhớ bộ thủ và đúng thứ tự nét viết chuẩn.',
        estimatedMinutes: 5,
        priority: 2,
        completed: writingDone,
        actionPath: '/viet-chu',
        actionLabel: writingDone ? 'Viết thêm' : 'Luyện viết',
      });
      remainingBudget -= 5;
    }
  }

  // 4. Nếu còn quỹ thời gian (>= 6 phút): thêm Shadowing nghe-nói
  if (remainingBudget >= 6 && items.length < 4) {
    const shadowDone = (dailyQuests?.shadowingCount || 0) >= 2;
    items.push({
      id: 'plan-shadowing',
      skill: 'listening',
      title: 'Luyện nghe & đọc đuổi 2 câu Shadowing',
      subtitle: 'Tăng phản xạ nghe hiểu và ngữ điệu câu tiếng Trung.',
      estimatedMinutes: Math.min(10, remainingBudget),
      priority: 3,
      completed: shadowDone,
      actionPath: '/shadowing',
      actionLabel: shadowDone ? 'Luyện thêm' : 'Mở Shadowing',
    });
  }

  return items;
}

/**
 * Lộ trình HSK 1–6 (sẵn sàng ánh xạ sang HSK 3.0) tính từ tiến độ thực của bộ bài học.
 */
export function buildHskLearningPath(params: {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  targetHskLevel: 1 | 2 | 3 | 4 | 5 | 6;
}): HskPathLevelProgress[] {
  const { slides, srsRecords, targetHskLevel } = params;
  const levels: Array<1 | 2 | 3 | 4 | 5 | 6> = [1, 2, 3, 4, 5, 6];

  return levels.map((level) => {
    const levelSlides = slides.filter((s) => parseHskLevelNumber(s.hskLevel) === level);
    const totalDeckWords = levelSlides.length;
    let learnedWords = 0;
    let masteredWords = 0;
    for (const s of levelSlides) {
      const rec = srsRecords[s.id];
      const reviews = rec?.reviewCount ?? 0;
      const intervalDays = rec?.intervalDays ?? 0;
      if (s.learned || reviews > 0) learnedWords += 1;
      if (rec && (rec.rating === 'mastered' || (reviews >= 3 && intervalDays >= 7))) {
        masteredWords += 1;
      }
    }
    const completionPct =
      totalDeckWords > 0 ? Math.round((learnedWords / totalDeckWords) * 100) : 0;

    const status: HskPathLevelProgress['status'] =
      completionPct >= 85
        ? 'completed'
        : level <= targetHskLevel || learnedWords > 0
        ? 'in_progress'
        : 'upcoming';

    return {
      level,
      hsk30BandLabel: HSK30_BAND_MAP[level],
      totalDeckWords,
      learnedWords,
      masteredWords,
      completionPct,
      status,
    };
  });
}

/**
 * Bộ gợi ý bước tiếp theo thuần xác định (Deterministic Recommendation Engine) —
 * hoạt động độc lập, không phụ thuộc AI và luôn kiểm thử được.
 */
export function generateDeterministicRecommendations(params: {
  profile: UserLearningProfile;
  stats: LearningStatisticsSnapshot;
  weaknesses: WeaknessAnalysisResult;
  hasPendingAssignment?: boolean;
}): DeterministicRecommendation[] {
  const { profile, stats, weaknesses, hasPendingAssignment = false } = params;
  const recs: DeterministicRecommendation[] = [];

  if (hasPendingAssignment) {
    recs.push({
      id: 'rec-assignment',
      headline: 'Bạn có bài tập lớp chưa nộp',
      reason: 'Hoàn thành bài tập giáo viên giao trước để nhận chấm điểm tự động và nhận xét.',
      actionPath: '/bai-tap',
      actionLabel: 'Mở bài tập ngay',
      priority: 'high',
    });
  }

  if (stats.dueReviewWords >= 5) {
    recs.push({
      id: 'rec-due-srs',
      headline: `Có ${stats.dueReviewWords} từ vựng đã đến lịch ôn SRS`,
      reason: 'Ôn ngay trước khi đường cong quên làm giảm độ ghi nhớ.',
      actionPath: '/flashcard',
      actionLabel: 'Ôn Flashcard SRS',
      priority: 'high',
    });
  }

  if (weaknesses.weakWords.length > 0) {
    const sampleHanzi = weaknesses.weakWords
      .slice(0, 3)
      .map((w) => w.hanzi)
      .join(' · ');
    recs.push({
      id: 'rec-weak-words',
      headline: `Ôn kỹ nhóm từ hay nhầm (${sampleHanzi})`,
      reason: 'Những từ này đang có số lần nhầm cao hoặc nằm trong sổ lỗi cá nhân.',
      actionPath: '/flashcard',
      actionLabel: 'Ôn sổ từ yếu',
      priority: 'medium',
    });
  }

  if (weaknesses.weakSkills.length > 0) {
    const first = weaknesses.weakSkills[0];
    recs.push({
      id: `rec-weak-skill-${first.skill}`,
      headline: `Cải thiện kỹ năng ${first.label}`,
      reason: `Độ chính xác trung bình hiện ở mức ${first.accuracyPct}% qua ${first.attempts} lượt luyện.`,
      actionPath: first.actionPath,
      actionLabel: first.actionLabel,
      priority: 'medium',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec-next-lesson',
      headline: `Tiếp tục lộ trình HSK ${profile.targetHskLevel}`,
      reason:
        stats.wordsLearned === 0
          ? 'Bắt đầu với bài học đầu tiên để xây dựng nền tảng từ vựng và thứ tự nét chữ Hán.'
          : 'Duy trì nhịp học đều đặn mỗi ngày để hoàn thành mục tiêu tuần.',
      actionPath: '/hoc',
      actionLabel: 'Vào bài học',
      priority: 'low',
    });
  }

  return recs.slice(0, 3);
}
