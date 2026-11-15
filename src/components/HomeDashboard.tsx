import { HSK_DICTIONARY_WORD_COUNT } from '../data/dictionary/meta';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  BellRing,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Flame,
  Layers,
  LogIn,
  Pencil,
  PenLine,
  PenTool,
  Search,
  Snowflake,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import { isDueRecord, isHardRecord } from './flashcard/FlashcardReviewStudio';
import { UserProfile } from './AuthModal';
import { speakChinese, subscribeSpeakingState } from '../utils/speech';
import { GlassIcon } from './ui/GlassIcon';
import { PandaMascot, WelcomeBannerArt, type WelcomeBannerPeriod } from './brand/PandaMascot';
import { pickDashboardMood } from './brand/pandaMood';
import { AchievementShelf } from './home/AchievementShelf';
import { StudyCalendar } from './home/StudyCalendar';
import {
  DAILY_QUESTS_EVENT,
  DailyQuestState,
  DEFAULT_SELF_STUDY_NAME,
  getDailyQuestItems,
  getLocalDayKey,
  isAssignmentSubmitted,
  loadDailyQuests,
  mergeRemoteDailyQuests,
} from '../utils/storageService';
import {
  fetchDailyQuestsFromFirestore,
  saveDailyQuestsToFirestore,
} from '../firebase';
import { useAppStoreSelector } from '../context/AppStoreContext';
import {
  countAssignmentQuestions,
  getStoredAssignment,
  hasAssignmentQuestions,
} from '../utils/assignmentParser';
import { Button, IconButton } from './ui';
import {
  countDueReviewWords,
  DailyGoalTarget,
  DailyStudyProgress,
  getDailyStudyProgress,
  loadStoredSrsRecords,
  setDailyStudyGoal,
  SrsWordRecord,
} from '../utils/hskStudyHelpers';
import { HskMasteryHeatmap } from './HskMasteryHeatmap';
import { MiZiGeBackdrop } from './ui/MiZiGe';

interface HomeDashboardProps {
  userProfile: UserProfile;
  slides: VocabSlide[];
  activeSlideIndex: number;
  dueReviewCount?: number;
  classroomStudentCount: number;
  onContinueLesson: () => void;
  onPracticeWriting: (slide: VocabSlide) => void;
  onOpenFlashcard: () => void;
  onOpenHomework: () => void;
  onOpenLeaderboard: () => void;
  onOpenShadowing: () => void;
  onOpenDictionary: () => void;
  onOpenPractice: () => void;
  onOpenLessonBuilder: () => void;
  onOpenClassroom: () => void;
  onPickSlide: (index: number) => void;
  onToggleLearned?: (slideId: string) => void;
  /** Not signed in to a class: show "Tự học cá nhân" and allow a quick rename. */
  isSelfStudy?: boolean;
  onRenameSelf?: (name: string) => void;
  onJoinClass?: () => void;
}

function greetingForNow(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Chào buổi sáng';
  if (h < 14) return 'Chào buổi trưa';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function bannerPeriodForNow(): WelcomeBannerPeriod {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 18) return 'afternoon';
  return 'evening';
}

/** Signed-in learners are greeted by their given name (last word in Vietnamese). */
function displayGreetingName(full: string, isSelfStudy: boolean): string {
  const clean = full.replace(/\s*\(.*?\)\s*/g, '').trim();
  if (!clean) return DEFAULT_SELF_STUDY_NAME;
  if (isSelfStudy) return clean;
  const parts = clean.split(/\s+/);
  return parts[parts.length - 1] || clean;
}

/** Circular progress for the daily goal. */
function ProgressRing({ value, max, size = 44 }: { value: number; max: number; size?: number }) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / Math.max(1, max));
  return (
    <span className="relative inline-grid place-items-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--token-surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={pct >= 1 ? 'var(--token-success)' : 'var(--token-primary)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold tabular-nums text-ink">
        {pct >= 1 ? <Check className="w-4 h-4 text-success" aria-hidden="true" /> : `${Math.round(pct * 100)}%`}
      </span>
    </span>
  );
}

function formatDueDateVi(value?: string): string {
  if (!value) return 'Chưa đặt hạn nộp';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

export function HomeDashboard({
  userProfile,
  slides,
  activeSlideIndex,
  dueReviewCount,
  classroomStudentCount,
  onContinueLesson,
  onPracticeWriting,
  onOpenFlashcard,
  onOpenHomework,
  onOpenLeaderboard,
  onOpenShadowing,
  onOpenDictionary,
  onOpenPractice,
  onPickSlide,
  isSelfStudy = false,
  onRenameSelf,
  onJoinClass,
}: HomeDashboardProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [playingExample, setPlayingExample] = useState(false);
  const [playingHeroHanzi, setPlayingHeroHanzi] = useState(false);
  const [pandaWaving, setPandaWaving] = useState(false);
  const [pandaQuoteIdx, setPandaQuoteIdx] = useState(0);

  useEffect(
    () =>
      subscribeSpeakingState((speaking) => {
        if (!speaking) {
          setPlayingExample(false);
          setPlayingHeroHanzi(false);
        }
      }),
    []
  );

  const bannerPeriod = useMemo(() => bannerPeriodForNow(), []);
  const isEveningBanner = bannerPeriod === 'evening';

  const greetingName = displayGreetingName(userProfile.name, isSelfStudy);
  const saveName = () => {
    onRenameSelf?.(nameDraft);
    setIsEditingName(false);
  };

  const latestAssignment = useAppStoreSelector((st) => st.latestAssignment);
  const activeAssignment = useMemo(
    () => latestAssignment || getStoredAssignment(),
    [latestAssignment]
  );
  const hasRealAssignment = hasAssignmentQuestions(activeAssignment);
  const assignedCount = countAssignmentQuestions(activeAssignment);
  const assignedTitle = activeAssignment.sessionTitle || 'Bài tập được giao';
  const assignmentSubmitted = hasRealAssignment && isAssignmentSubmitted(activeAssignment.id);
  const pendingAssignmentCount = hasRealAssignment && !assignmentSubmitted ? 1 : 0;

  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides, userProfile.studentCode || userProfile.name)
  );

  const [dailyProgress, setDailyProgress] = useState<DailyStudyProgress>(() =>
    getDailyStudyProgress(slides)
  );

  useEffect(() => {
    setSrsRecords(loadStoredSrsRecords(slides, userProfile.studentCode || userProfile.name));
  }, [slides, userProfile.studentCode, userProfile.name]);

  useEffect(() => {
    const syncSrs = () =>
      setSrsRecords(loadStoredSrsRecords(slides, userProfile.studentCode || userProfile.name));
    const syncDaily = () => setDailyProgress(getDailyStudyProgress(slides));
    window.addEventListener('hanu_srs_updated', syncSrs);
    window.addEventListener('hanu_daily_progress_updated', syncDaily);
    return () => {
      window.removeEventListener('hanu_srs_updated', syncSrs);
      window.removeEventListener('hanu_daily_progress_updated', syncDaily);
    };
  }, [slides, userProfile.studentCode, userProfile.name]);

  const [dailyQuests, setDailyQuests] = useState<DailyQuestState>(() => loadDailyQuests());
  const questItems = useMemo(() => getDailyQuestItems(dailyQuests), [dailyQuests]);
  const completedQuestsCount = useMemo(
    () => questItems.filter((q) => q.completed).length,
    [questItems]
  );

  useEffect(() => {
    let active = true;
    const todayKey = getLocalDayKey();
    void fetchDailyQuestsFromFirestore(todayKey).then((remote) => {
      if (!active || !remote) return;
      const merged = mergeRemoteDailyQuests({
        ...remote,
        completedQuestIds: remote.completedQuestIds as any,
      });
      setDailyQuests(merged);
    });

    const handleQuestUpdate = (evt: Event) => {
      const custom = evt as CustomEvent<{ state?: DailyQuestState; type?: string }>;
      const latest = custom.detail?.state || loadDailyQuests();
      setDailyQuests(latest);
      if (custom.detail?.type !== 'sync') {
        void saveDailyQuestsToFirestore(latest);
      }
    };

    window.addEventListener(DAILY_QUESTS_EVENT, handleQuestUpdate);
    return () => {
      active = false;
      window.removeEventListener(DAILY_QUESTS_EVENT, handleQuestUpdate);
    };
  }, [userProfile.studentCode]);

  const current = slides[activeSlideIndex] || slides[0];

  const todayTasks = useMemo(() => {
    const now = Date.now();
    const due = slides.filter((slide) => isDueRecord(srsRecords[slide.id], now)).length;
    const hard = slides.filter((slide) => isHardRecord(srsRecords[slide.id])).length;
    const neverStudied = slides.filter((slide) => !srsRecords[slide.id] && !slide.learned).length;
    const list: Array<{
      id: string;
      icon: LucideIcon;
      label: string;
      hint: string;
      count: number;
      actionLabel: string;
      onClick: () => void;
    }> = [];
    if (pendingAssignmentCount > 0) {
      list.push({
        id: 'homework',
        icon: PenTool,
        label: 'Bài tập được giao',
        hint: assignedTitle,
        count: assignedCount,
        actionLabel: 'Làm bài',
        onClick: onOpenHomework,
      });
    }
    if (due > 0) {
      list.push({
        id: 'due',
        icon: Layers,
        label: 'Từ đến hạn ôn',
        hint: 'Ôn đúng hạn để nhớ lâu',
        count: due,
        actionLabel: 'Ôn ngay',
        onClick: onOpenFlashcard,
      });
    }
    if (hard > 0) {
      list.push({
        id: 'hard',
        icon: Flame,
        label: 'Từ hay quên',
        hint: 'Những từ bạn từng chấm Quên hoặc Khó',
        count: hard,
        actionLabel: 'Củng cố',
        onClick: onOpenFlashcard,
      });
    }
    if (list.length === 0 && neverStudied > 0) {
      list.push({
        id: 'new',
        icon: BookOpen,
        label: 'Từ mới chưa học',
        hint: 'Bắt đầu từ bài học hôm nay',
        count: neverStudied,
        actionLabel: 'Học ngay',
        onClick: onContinueLesson,
      });
    }
    return list;
  }, [
    slides,
    srsRecords,
    pendingAssignmentCount,
    assignedCount,
    assignedTitle,
    onOpenHomework,
    onOpenFlashcard,
    onContinueLesson,
  ]);

  const learnedCount = slides.filter((s) => s.learned).length;
  const total = slides.length || 1;
  const percent = Math.round((learnedCount / total) * 100);
  const remainingCount = Math.max(0, slides.length - learnedCount);

  const [dismissedDueBanner, setDismissedDueBanner] = useState(false);
  const effectiveDueReviewCount = useMemo(
    () =>
      typeof dueReviewCount === 'number'
        ? dueReviewCount
        : countDueReviewWords(slides, srsRecords),
    [dueReviewCount, slides, srsRecords]
  );

  const handleSelectDailyGoal = (goal: DailyGoalTarget) => {
    setDailyProgress(setDailyStudyGoal(goal, slides));
  };

  const streakDaysCount = Math.max(dailyProgress.streakDays, dailyQuests.streakDays);

  // Linh vật phản ứng theo tiến độ thật trong ngày, không phải ngẫu nhiên.
  const pandaMood = pickDashboardMood({
    reviewedToday: dailyProgress.reviewedCountToday,
    dailyGoal: dailyProgress.dailyGoal,
    questsDone: completedQuestsCount,
    questsTotal: questItems.length,
    streakDays: streakDaysCount,
  });

  // Bong bóng thoại tương tác của Đôn Đôn dựa trên tiến độ thực
  const pandaQuotes = useMemo(
    () => [
      effectiveDueReviewCount > 0
        ? `Ôn ${effectiveDueReviewCount} từ chỉ mất 2 phút thôi!`
        : `Cố lên nhé! Hôm nay chinh phục thêm từ mới nào!`,
      `Hôm nay viết chữ "${current?.hanzi || 'Hán'}" trong ô 米字格 nào!`,
      streakDaysCount > 0
        ? `Chuỗi ${streakDaysCount} ngày học liên tiếp rồi, giữ lửa nhé!`
        : `Cùng Đôn Đôn mở chuỗi ngày học đầu tiên hôm nay nhé!`,
      `Chạm vào chữ Hán bất kỳ để nghe phát âm chuẩn Bắc Kinh nha!`,
    ],
    [effectiveDueReviewCount, current?.hanzi, streakDaysCount]
  );

  const activePandaQuote = pandaQuotes[pandaQuoteIdx % pandaQuotes.length];

  const handleInteractPanda = () => {
    setPandaWaving(true);
    setPandaQuoteIdx((prev) => (prev + 1) % pandaQuotes.length);
  };

  const achievementStats = {
    streakDays: streakDaysCount,
    learnedWords: learnedCount,
    reviewedToday: dailyProgress.reviewedCountToday,
    dailyGoal: dailyProgress.dailyGoal,
    questsDone: completedQuestsCount,
    questsTotal: questItems.length,
  };

  /**
   * 2. Study Overview — 4 Stat Cards (dữ liệu thật 100%):
   *    - Số từ cần ôn hôm nay
   *    - Số từ đã thuộc
   *    - Chuỗi ngày học
   *    - Bài tập chưa hoàn thành
   */
  const statCards = [
    {
      testId: 'home-stat-today',
      icon: CalendarCheck,
      tint: 'bg-tint-blue text-tint-blue-fg',
      hoverShadow: 'stat-card-blue',
      label: 'Cần ôn hôm nay',
      hint: `Đã ôn ${dailyProgress.reviewedCountToday}/${dailyProgress.dailyGoal} từ mục tiêu hôm nay`,
      value: `${effectiveDueReviewCount} từ`,
      onClick: onOpenFlashcard,
    },
    {
      testId: 'home-stat-learned',
      icon: Star,
      tint: 'bg-tint-green text-tint-green-fg',
      hoverShadow: 'stat-card-green',
      label: 'Số từ đã thuộc',
      hint: 'Số từ đã đánh dấu thuộc trong bộ từ hiện tại',
      value: `${learnedCount}/${slides.length} từ`,
      onClick: onContinueLesson,
    },
    {
      testId: 'home-stat-streak',
      icon: Target,
      tint: 'bg-tint-violet text-tint-violet-fg',
      hoverShadow: 'stat-card-violet',
      label: 'Chuỗi ngày học',
      hint: 'Số ngày học liên tiếp',
      value: streakDaysCount > 0 ? `${streakDaysCount} ngày` : 'Chưa có',
      onClick: onContinueLesson,
    },
    {
      testId: 'home-stat-level',
      icon: ClipboardList,
      tint: 'bg-tint-amber text-tint-amber-fg',
      hoverShadow: 'stat-card-amber',
      label: 'Bài tập chưa xong',
      hint: hasRealAssignment ? assignedTitle : 'Chưa có bài tập mới từ giáo viên',
      value: pendingAssignmentCount > 0 ? `${pendingAssignmentCount} bài (${assignedCount} câu)` : '0 bài',
      onClick: onOpenHomework,
    },
  ];

  return (
    <div className="space-y-6 lg:pb-6" data-testid="home-dashboard">
      {/* =====================================================================
          1. WELCOME BANNER (CẢNH NỀN ĐA LỚP, HUY HIỆU STREAK/XP, CTA & ĐÔN ĐÔN TƯƠNG TÁC)
          ===================================================================== */}
      <section
        data-testid="home-welcome-banner"
        className="relative overflow-hidden rounded-3xl border border-primary/20 shadow-(--ds-shadow-card) animate-rise-in"
      >
        <WelcomeBannerArt period={bannerPeriod} className="absolute inset-0 h-full w-full" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5 px-5 py-6 sm:px-8 sm:py-7">
          <div className={`min-w-0 flex-1 ${isEveningBanner ? 'text-white' : 'text-[#1A1A2E]'}`}>
            <p className="text-sm font-semibold opacity-85">{greetingForNow()},</p>
            {isEditingName ? (
              <form
                className="mt-1 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveName();
                }}
              >
                <input
                  autoFocus
                  value={nameDraft}
                  maxLength={40}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Escape' && setIsEditingName(false)}
                  aria-label="Tên hiển thị của bạn"
                  placeholder="Nhập tên của bạn"
                  data-testid="home-name-input"
                  className="h-11 w-56 max-w-full rounded-xl border border-[#1A1A2E]/15 bg-white px-3 text-lg font-semibold text-[#1A1A2E]"
                />
                <button
                  type="submit"
                  aria-label="Lưu tên"
                  className="w-11 h-11 rounded-xl bg-primary text-on-primary grid place-items-center cursor-pointer active:scale-95 transition"
                >
                  <Check className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Hủy đổi tên"
                  onClick={() => setIsEditingName(false)}
                  className={`grid h-11 w-11 cursor-pointer place-items-center rounded-xl ${
                    isEveningBanner ? 'text-white/80 hover:bg-white/15' : 'text-[#1A1A2E]/70 hover:bg-white/60'
                  }`}
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <h2
                  data-testid="home-greeting-name"
                  className={`truncate text-2xl font-extrabold sm:text-[30px] tracking-tight ${
                    isEveningBanner ? 'text-white' : 'text-[#1A1A2E]'
                  }`}
                >
                  {greetingName}
                </h2>
                {isSelfStudy && onRenameSelf && (
                  <button
                    type="button"
                    data-testid="home-edit-name-btn"
                    onClick={() => {
                      setNameDraft(userProfile.name === DEFAULT_SELF_STUDY_NAME ? '' : userProfile.name);
                      setIsEditingName(true);
                    }}
                    aria-label="Đổi tên hiển thị"
                    title="Đổi tên hiển thị"
                    className={`grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl transition-colors ${
                      isEveningBanner
                        ? 'text-white/70 hover:bg-white/15 hover:text-white'
                        : 'text-[#1A1A2E]/55 hover:bg-white/50 hover:text-[#1A1A2E]'
                    }`}
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            <p className="mt-1 text-sm font-medium opacity-90 max-w-xl leading-relaxed">
              {completedQuestsCount === questItems.length
                ? 'Tuyệt vời! Bạn đã hoàn thành trọn vẹn mục tiêu hôm nay cùng Đôn Đôn.'
                : effectiveDueReviewCount > 0
                ? `Hôm nay bạn có ${effectiveDueReviewCount} từ cần ôn tập. Dành 5 phút cùng Đôn Đôn giữ vững trí nhớ nhé!`
                : 'Mỗi ngày học thêm vài chữ Hán, hành trình HSK của bạn sẽ tiến rất xa.'}
            </p>

            {/* Huy hiệu Streak + XP hiện tại & Nút CTA nổi bật ngay dưới câu chào */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="home-banner-cta-btn"
                onClick={effectiveDueReviewCount > 0 ? onOpenFlashcard : onContinueLesson}
                className="cta-pulse-glow tap-feedback inline-flex min-h-10 items-center gap-2 rounded-2xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-on-primary hover:bg-primary-hover transition-colors cursor-pointer"
              >
                {effectiveDueReviewCount > 0 ? (
                  <>
                    <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Bắt đầu ôn ngay ({effectiveDueReviewCount} từ)</span>
                  </>
                ) : (
                  <>
                    <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Học tiếp ngay ({current?.hanzi || 'HSK'})</span>
                  </>
                )}
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <span
                data-testid="home-banner-streak-chip"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-2xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-orange-400/40 px-3 py-1.5 text-xs font-extrabold text-[#1A1A2E] dark:text-amber-200 shadow-xs tabular-nums"
              >
                <Flame className="w-4 h-4 text-orange-500 flame-flicker shrink-0" aria-hidden="true" />
                <span>{streakDaysCount} ngày Streak</span>
              </span>

              <span
                data-testid="home-banner-xp-chip"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-2xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-violet-400/35 px-3 py-1.5 text-xs font-extrabold text-[#1A1A2E] dark:text-violet-200 shadow-xs tabular-nums"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                <span>{dailyQuests.totalXp} XP</span>
                {dailyQuests.xpEarnedToday > 0 && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    (+{dailyQuests.xpEarnedToday})
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Tương tác linh vật Đôn Đôn: nhún thở, chớp mắt, vẫy tay & đổi bong bóng thoại khi hover/click */}
          <div className="relative flex items-center sm:flex-col sm:items-end justify-end gap-2 shrink-0 self-end sm:self-center">
            <div
              key={pandaQuoteIdx}
              data-testid="home-panda-speech-bubble"
              className="panda-speech-bubble relative max-w-[215px] sm:max-w-[230px] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-primary/25 px-3.5 py-2 text-xs font-bold text-[#1A1A2E] dark:text-slate-100 shadow-md"
            >
              <span className="block leading-snug">{activePandaQuote}</span>
              <span
                aria-hidden="true"
                className="hidden sm:block absolute -bottom-1.5 right-10 w-3 h-3 rotate-45 bg-white/95 dark:bg-slate-900/95 border-r border-b border-primary/25"
              />
            </div>

            <button
              type="button"
              data-testid="home-panda-interactive"
              onClick={handleInteractPanda}
              onMouseEnter={() => setPandaWaving(true)}
              onMouseLeave={() => setPandaWaving(false)}
              aria-label="Trò chuyện cùng linh vật Đôn Đôn"
              title="Bấm vào Đôn Đôn để xem lời nhắn khích lệ mới!"
              className={`panda-interactive-trigger group relative rounded-2xl p-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                pandaWaving ? 'panda-wave-active' : ''
              }`}
            >
              <PandaMascot
                mood={pandaMood}
                animated
                waving={pandaWaving}
                className="h-24 w-24 shrink-0 drop-shadow-md sm:h-32 sm:w-32 transition-transform duration-300 group-hover:scale-105"
              />
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. STUDY OVERVIEW — 4 STAT CARDS
          ===================================================================== */}
      <section aria-label="Tổng quan chỉ số học tập" className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4" data-testid="home-stat-cards">
          {statCards.map(({ testId, icon: StatIcon, tint, hoverShadow, label, value, hint, onClick }) => (
            <button
              key={testId}
              type="button"
              data-testid={testId}
              title={hint}
              onClick={onClick}
              className={`group stat-card-interactive ${hoverShadow} flex items-center gap-2.5 sm:gap-3.5 rounded-2xl bg-surface border border-border p-3.5 sm:p-4 text-left shadow-(--ds-shadow-card) cursor-pointer`}
            >
              <span
                className={`grid h-10 w-10 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-xl sm:rounded-2xl ${tint} shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6`}
              >
                <StatIcon className="h-5 w-5 sm:h-5.5 sm:w-5.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] sm:text-xs font-semibold leading-tight text-ink-muted">
                  {label}
                </span>
                <span className="block truncate text-lg sm:text-xl font-extrabold tracking-tight leading-tight text-ink tabular-nums mt-0.5">
                  {value}
                </span>
              </span>
            </button>
          ))}
        </div>

        {/* Due Review Reminder Banner when dueReviewCount > 20 */}
        {effectiveDueReviewCount > 20 && !dismissedDueBanner && (
          <div
            role="status"
            aria-live="polite"
            data-testid="home-due-review-banner"
            className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-rise-in"
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <GlassIcon icon={BellRing} tone="gold" filled size="md" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  Bạn đang có{' '}
                  <span
                    data-testid="home-due-review-banner-count"
                    className="text-primary font-bold tabular-nums"
                  >
                    {effectiveDueReviewCount} từ
                  </span>{' '}
                  đến hạn cần ôn tập!
                </p>
                <p className="text-xs text-ink-muted mt-0.5">
                  Số từ cần ôn đã vượt mốc 20 từ — hãy thực hiện ngay một phiên Flashcard để tránh quên từ.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <Button
                variant="primary"
                icon={Layers}
                data-testid="home-due-review-banner-cta"
                onClick={onOpenFlashcard}
              >
                Ôn Flashcard ngay
              </Button>
              <IconButton
                label="Ẩn thông báo nhắc ôn tập"
                icon={X}
                data-testid="home-due-review-banner-dismiss"
                onClick={() => setDismissedDueBanner(true)}
              />
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          3. KHU LÀM VIỆC — hai cột.
          Trước đây mọi khối đều chiếm trọn chiều ngang, nên trên màn hình lớn
          phải cuộn rất dài trong khi hai bên bỏ trống. Giờ chia theo vai trò:
          cột trái là việc cần làm hôm nay, cột phải là tiến độ để liếc qua.
          Dưới 1280px vẫn xếp chồng một cột như cũ.
          ===================================================================== */}
      <div className="grid gap-4 xl:grid-cols-12 xl:items-start">
        {/* ---------- Cột hành động ---------- */}
        <div className="min-w-0 space-y-4 xl:col-span-8">
          {current && (
            <section
              className="rounded-2xl bg-surface border border-border p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-(--ds-shadow-card) animate-rise-in"
              style={{ '--stagger': 1 } as React.CSSProperties}
              aria-labelledby="continue-heading"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Hoạt động gần nhất
                  </span>
                  <h3 id="continue-heading" className="text-base sm:text-lg font-bold text-ink mt-0.5">
                    Tiếp tục bài học đang dở
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-surface-2 text-xs font-semibold text-ink-muted tabular-nums">
                  Từ {activeSlideIndex + 1}/{slides.length} · {current.hskLevel}
                  {current.partOfSpeech ? ` · ${current.partOfSpeech}` : ''}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
                {/* Compact Hanzi MiZiGe character grid with sparkle accents */}
                <button
                  type="button"
                  onClick={() => {
                    setPlayingHeroHanzi(true);
                    speakChinese(current.hanzi);
                  }}
                  title={`Chạm để nghe phát âm ${current.hanzi}`}
                  aria-label={`Nghe phát âm ${current.hanzi}`}
                  data-testid="home-hero-hanzi"
                  className="shrink-0 self-start sm:self-center flex items-center gap-2.5 cursor-pointer group"
                >
                  {Array.from(current.hanzi)
                    .slice(0, 4)
                    .map((ch, i, arr) => {
                      const size = arr.length === 1 ? 104 : arr.length === 2 ? 88 : 64;
                      return (
                        <span
                          key={`${ch}-${i}`}
                          className="hanzi-sparkle-tile relative inline-block shrink-0 rounded-2xl bg-gradient-to-br from-surface via-surface-2 to-primary-soft/35 border border-primary/25 overflow-hidden shadow-xs"
                          style={{ width: size, height: size }}
                        >
                          <MiZiGeBackdrop />
                          {/* Đốm sáng lấp lánh nhẹ quanh ô chữ Hán */}
                          <span
                            aria-hidden="true"
                            className="hanzi-sparkle-dot absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400/85 shadow-[0_0_6px_rgba(251,191,36,0.85)]"
                            style={
                              {
                                '--sparkle-dur': '2.8s',
                                '--sparkle-delay': `${i * 0.4}s`,
                              } as React.CSSProperties
                            }
                          />
                          <span
                            aria-hidden="true"
                            className="hanzi-sparkle-dot absolute bottom-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-primary/75"
                            style={
                              {
                                '--sparkle-dur': '3.4s',
                                '--sparkle-delay': `${i * 0.4 + 0.9}s`,
                              } as React.CSSProperties
                            }
                          />
                          <span
                            lang="zh-CN"
                            className="absolute inset-0 grid place-items-center font-hanzi font-semibold leading-none text-ink group-hover:text-primary transition-colors"
                            style={{ fontSize: Math.round(size * 0.66) }}
                          >
                            {ch}
                          </span>
                        </span>
                      );
                    })}
                </button>

                {/* Pinyin, Han-Viet, Meaning & Example */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-xl sm:text-2xl font-bold text-primary">
                      {current.pinyin}
                    </span>
                    {current.hanViet && (
                      <span className="text-xs sm:text-sm font-semibold uppercase tracking-wide text-gold">
                        【{current.hanViet}】
                      </span>
                    )}
                  </div>
                  <p className="text-base sm:text-lg font-semibold text-ink">{current.meaning}</p>
                  {current.exampleHanzi && (
                    <div className="flex items-start gap-2 pt-0.5">
                      <p className="text-sm text-ink-muted leading-relaxed flex-1">
                        <span lang="zh-CN" className="font-hanzi text-ink">
                          {current.exampleHanzi.replace(/([\u3400-\u9fff，。！？])\s+(?=[\u3400-\u9fff，。！？])/g, '$1')}
                        </span>
                        {current.exampleMeaning && <span> — {current.exampleMeaning}</span>}
                      </p>
                      <button
                        type="button"
                        data-testid="home-continue-example-speak-btn"
                        onClick={() => {
                          setPlayingExample(true);
                          speakChinese(current.exampleHanzi);
                        }}
                        aria-label={`Nghe câu ví dụ: ${current.exampleHanzi}`}
                        aria-pressed={playingExample}
                        title={`Nghe câu ví dụ: ${current.exampleHanzi}`}
                        className={`relative shrink-0 w-10 h-10 rounded-full grid place-items-center transition-colors cursor-pointer ${
                          playingExample
                            ? 'bg-primary text-on-primary audio-wave'
                            : 'bg-primary-soft text-primary hover:bg-primary hover:text-on-primary'
                        }`}
                      >
                        {playingExample && <span className="audio-wave-ring" aria-hidden="true" />}
                        {playingExample ? (
                          <AudioLines className="w-4 h-4 animate-pulse" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-border grid grid-cols-3 gap-2.5">
                <Button
                  variant="primary"
                  size="lg"
                  icon={BookOpen}
                  block
                  data-testid="home-continue-btn"
                  onClick={onContinueLesson}
                  className="flex-col sm:flex-row !px-2 sm:!px-3 !gap-1 sm:!gap-2 !text-sm"
                >
                  Tiếp tục học
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  icon={PenLine}
                  block
                  data-testid="home-practice-writing-btn"
                  onClick={() => onPracticeWriting(current)}
                  className="flex-col sm:flex-row !px-2 sm:!px-3 !gap-1 sm:!gap-2 !text-sm"
                >
                  Luyện viết
                </Button>
                <div className="relative">
                  {playingHeroHanzi && <span className="audio-wave-ring rounded-2xl" aria-hidden="true" />}
                  <Button
                    variant="secondary"
                    size="lg"
                    icon={playingHeroHanzi ? AudioLines : Volume2}
                    block
                    data-testid="home-pronounce-btn"
                    onClick={() => {
                      setPlayingHeroHanzi(true);
                      speakChinese(current.hanzi);
                    }}
                    aria-label={`Phát âm ${current.hanzi}`}
                    className={`flex-col sm:flex-row !px-2 sm:!px-3 !gap-1 sm:!gap-2 !text-sm ${
                      playingHeroHanzi ? 'border-primary text-primary bg-primary-soft/60' : ''
                    }`}
                  >
                    {playingHeroHanzi ? 'Đang phát...' : 'Phát âm'}
                  </Button>
                </div>
              </div>
            </section>
          )}

        <section
          aria-labelledby="daily-quests-heading"
          data-testid="home-daily-quests-card"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 shadow-(--ds-shadow-card) space-y-5 animate-rise-in"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-tint-amber text-tint-amber-fg flex items-center justify-center shrink-0">
                <Flame className="w-6 h-6 flame-flicker" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="daily-quests-heading"
                    className="text-base sm:text-lg font-bold text-ink tracking-tight"
                  >
                    Kế hoạch học hôm nay &amp; Chuỗi ngày học
                  </h3>
                  <span
                    data-testid="home-daily-streak-days"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold tabular-nums"
                  >
                    {streakDaysCount} ngày liên tiếp
                  </span>
                  <span
                    data-testid="home-streak-freeze-badge"
                    title={
                      dailyProgress.freezeUsedToday
                        ? 'Đã tự động dùng 1 Thẻ Băng để bảo vệ chuỗi ngày học hôm qua!'
                        : `Thẻ băng giữ chuỗi: ${dailyProgress.freezeCards ?? 1}/2`
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-300 border border-sky-400/25 tabular-nums"
                  >
                    <Snowflake className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {dailyProgress.freezeCards ?? 1}/2 thẻ băng
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Hoàn thành 3 nhiệm vụ hàng ngày để giữ lửa chuỗi Streak và tích lũy điểm kinh nghiệm XP
                </p>
              </div>
            </div>

            {/* Daily Goal Target Selector + XP Counter */}
            <div
              data-testid="home-daily-goal-widget"
              className="flex flex-wrap items-center gap-2.5"
            >
              <div
                data-testid="home-daily-quests-xp"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary-soft text-primary text-xs font-bold tabular-nums"
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>+{dailyQuests.xpEarnedToday} XP hôm nay</span>
                <span className="opacity-60">·</span>
                <span>Tổng {dailyQuests.totalXp} XP</span>
              </div>

              <div className="inline-flex items-center gap-2 rounded-xl bg-surface-2 border border-border px-2.5 py-1">
                <ProgressRing value={dailyProgress.reviewedCountToday} max={dailyProgress.dailyGoal} size={32} />
                <div className="leading-tight">
                  <span className="block text-[10px] text-ink-muted">Mục tiêu/ngày</span>
                  <span className="block text-xs font-bold text-ink tabular-nums" data-testid="home-daily-goal-text">
                    {dailyProgress.reviewedCountToday}/{dailyProgress.dailyGoal} từ
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Mục tiêu số từ mỗi ngày"
                  className="flex items-center p-0.5 rounded-lg bg-surface ml-1"
                >
                  {([5, 10, 20] as const).map((goalOption) => {
                    const isSelected = dailyProgress.dailyGoal === goalOption;
                    return (
                      <button
                        key={goalOption}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-label={`${goalOption} từ mỗi ngày`}
                        data-testid={`daily-goal-btn-${goalOption}`}
                        onClick={() => handleSelectDailyGoal(goalOption)}
                        className={`h-7 min-w-7 px-1.5 rounded-md text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                          isSelected ? 'bg-primary text-on-primary shadow-xs' : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {goalOption}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 3 Daily Quests with completion status & start buttons */}
          <div className="grid gap-3 sm:grid-cols-3">
            {questItems.map((quest, idx) => {
              const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));
              const handleQuestAction = () => {
                if (quest.id === 'flashcard_10') onOpenFlashcard();
                else if (quest.id === 'writing_3') {
                  if (current) onPracticeWriting(current);
                  else onContinueLesson();
                } else {
                  onOpenShadowing();
                }
              };
              return (
                <div
                  key={quest.id}
                  data-testid={`daily-quest-${quest.id}`}
                  onClick={handleQuestAction}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleQuestAction();
                    }
                  }}
                  className={`group lift-on-hover relative rounded-2xl border p-4 transition cursor-pointer flex flex-col justify-between gap-3 ${
                    quest.completed
                      ? 'bg-emerald-500/10 border-emerald-500/35 hover:bg-emerald-500/15'
                      : 'bg-surface-2/50 border-border hover:border-primary/40 hover:bg-surface-2'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        data-testid={`daily-quest-check-${quest.id}`}
                        className={`relative mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold transition ${
                          quest.completed
                            ? 'celebrate-pop bg-emerald-500 text-white shadow-xs'
                            : 'bg-surface border border-border text-ink-muted group-hover:border-primary/40'
                        }`}
                      >
                        {quest.completed ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                            <span
                              aria-hidden="true"
                              className="confetti-sparkle-particle !bg-amber-400"
                              style={{ '--tx': '-10px', '--ty': '-10px', '--rot': '-25deg' } as React.CSSProperties}
                            />
                            <span
                              aria-hidden="true"
                              className="confetti-sparkle-particle !bg-emerald-400"
                              style={{ '--tx': '10px', '--ty': '-8px', '--rot': '30deg' } as React.CSSProperties}
                            />
                          </>
                        ) : (
                          idx + 1
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-bold leading-snug ${
                            quest.completed
                              ? 'text-emerald-800 dark:text-emerald-200 line-through decoration-emerald-500/60'
                              : 'text-ink'
                          }`}
                        >
                          {quest.title}
                        </p>
                        <p className="text-xs text-ink-muted mt-0.5 line-clamp-1">
                          {quest.subtitle}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                        quest.completed
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      +{quest.xpReward} XP
                    </span>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-xs font-medium tabular-nums">
                      <span className={quest.completed ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-ink-muted'}>
                        {quest.completed ? 'Đã hoàn thành ✓' : `Tiến độ: ${quest.current}/${quest.target}`}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold text-primary group-hover:translate-x-0.5 transition-transform">
                        {quest.completed ? 'Ôn thêm' : 'Bắt đầu'}
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-surface overflow-hidden">
                      <div
                        className={`progress-shimmer h-full rounded-full transition-all duration-300 ${
                          quest.completed ? 'bg-emerald-500' : 'bg-primary'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Priority Actionable Items for Today (home-today-tasks) */}
          <div
            data-testid="home-today-tasks"
            className="pt-3 border-t border-border space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 id="today-heading" className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Ưu tiên cần xử lý ngay ({completedQuestsCount}/3 nhiệm vụ hoàn tất)
              </h4>
            </div>

            {todayTasks.length === 0 ? (
              <div
                data-testid="home-today-empty"
                className="rounded-2xl border border-dashed border-border bg-surface-2/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">Bạn đã hoàn thành hết các mục cần ôn gấp hôm nay!</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Bạn có thể tra cứu từ mới trong từ điển hoặc luyện phản xạ tại trung tâm Luyện tập.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="home-today-empty-dictionary-btn"
                    onClick={onOpenDictionary}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    Tra từ mới
                  </button>
                  <button
                    type="button"
                    data-testid="home-today-empty-shadowing-btn"
                    onClick={onOpenPractice}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
                    Mở phòng luyện tập
                  </button>
                </div>
              </div>
            ) : (
              <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {todayTasks.map((task) => {
                  const Icon = task.icon;
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        data-testid={`home-today-${task.id}-btn`}
                        onClick={task.onClick}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-surface-2/60 p-3 text-left hover:bg-surface-2 hover:border-primary/40 transition-colors cursor-pointer"
                      >
                        <GlassIcon icon={Icon} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-ink">{task.label}</span>
                          <span className="block truncate text-xs text-ink-muted">{task.hint}</span>
                        </span>
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary tabular-nums">
                          {task.count} · {task.actionLabel}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section
          aria-labelledby="assignment-overview-heading"
          data-testid="home-assignment-overview"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 shadow-(--ds-shadow-card) space-y-4 animate-rise-in"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-tint-rose text-tint-rose-fg shrink-0">
                <PenTool className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 id="assignment-overview-heading" className="text-base sm:text-lg font-bold text-ink">
                  Bài tập được giao
                </h3>
                <p className="text-xs text-ink-muted">
                  Theo dõi bài tập mới từ giáo viên, hạn nộp và trạng thái hoàn thành
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="home-leaderboard-btn"
                onClick={onOpenLeaderboard}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface-2/70 hover:bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                Bảng xếp hạng
              </button>
              <button
                type="button"
                data-testid="home-homework-btn"
                onClick={onOpenHomework}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-primary hover:bg-primary-hover px-3.5 text-xs font-semibold text-on-primary transition-colors cursor-pointer"
              >
                <span>Xem tất cả</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {hasRealAssignment ? (
            <div className="rounded-2xl border border-border bg-surface-2/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      assignmentSubmitted
                        ? 'bg-success-soft text-success'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {assignmentSubmitted ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Đã nộp bài
                      </>
                    ) : (
                      'Chưa làm'
                    )}
                  </span>
                  <span className="text-xs font-medium text-ink-muted">
                    Giáo viên: <strong className="text-ink">{activeAssignment.teacherName || 'Giáo viên lớp'}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                    <CalendarClock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    Hạn nộp: {formatDueDateVi(activeAssignment.dueDate)}
                  </span>
                </div>
                <h4 className="text-base font-bold text-ink truncate">{assignedTitle}</h4>
                <p className="text-xs text-ink-muted">
                  Tổng cộng <strong className="text-ink tabular-nums">{assignedCount} câu hỏi</strong> (Trắc nghiệm, sắp xếp câu &amp; đặt câu HSK)
                </p>
              </div>

              <Button
                variant={assignmentSubmitted ? 'secondary' : 'primary'}
                icon={PenTool}
                onClick={onOpenHomework}
                className="shrink-0"
              >
                {assignmentSubmitted ? 'Xem kết quả bài làm' : 'Bắt đầu làm bài'}
              </Button>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-surface-2/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">Hiện chưa có bài tập bắt buộc từ giáo viên</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  Bạn có thể mở trang Bài tập để tự tạo đề kiểm tra 5–10 câu từ bộ từ vựng đang học.
                </p>
              </div>
              <Button variant="secondary" icon={PenTool} onClick={onOpenHomework} className="shrink-0">
                Tự luyện đề
              </Button>
            </div>
          )}
        </section>

          <section aria-label="Hành trình chinh phục HSK 1 đến HSK 6">
            <HskMasteryHeatmap
              slides={slides}
              studentId={userProfile.studentCode || userProfile.name}
              srsRecords={srsRecords}
              onPracticeWriting={onPracticeWriting}
              onOpenFlashcard={onOpenFlashcard}
              onPickSlide={onPickSlide}
            />
          </section>
        </div>

        {/* ---------- Cột tiến độ ---------- */}
        <aside className="min-w-0 space-y-4 xl:col-span-4" aria-label="Tiến độ học tập">
          <section
            className="rounded-2xl bg-surface border border-border p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-(--ds-shadow-card) animate-rise-in"
            style={{ '--stagger': 2 } as React.CSSProperties}
            aria-labelledby="progress-heading"
            data-testid="home-progress-card"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 id="progress-heading" className="text-sm font-bold text-ink">
                  Tiến độ bài học hiện tại
                </h3>
                <span className="text-xs text-ink-subtle tabular-nums">
                  Còn {remainingCount} từ chưa thuộc
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl font-extrabold tabular-nums text-ink">
                    {learnedCount}
                  </span>
                  <span className="text-sm sm:text-base text-ink-muted tabular-nums">
                    / {slides.length} từ
                  </span>
                </div>
                <span
                  data-testid="vocab-progress-ring"
                  className="text-lg font-bold tabular-nums text-primary"
                >
                  {percent}%
                </span>
              </div>

              <p className="text-xs text-ink-muted leading-normal">
                {learnedCount === slides.length
                  ? 'Tuyệt vời! Bạn đã hoàn thành toàn bộ bộ từ bài học.'
                  : 'Hoàn thành từng từ qua bài học, luyện viết và Flashcard'}
              </p>

              <div
                className="h-2.5 w-full rounded-full bg-surface-2 overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label="Tỷ lệ từ đã thuộc"
              >
                <div
                  className="progress-shimmer h-full rounded-full bg-primary transition-all duration-300 ease-out"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            <dl className="pt-4 border-t border-border grid grid-cols-2 divide-x divide-border text-sm">
              <div className="pr-3">
                <dt className="text-ink-muted text-xs">Kho từ HSK 1–6</dt>
                <dd className="mt-1">
                  <button
                    type="button"
                    data-testid="home-dictionary-count-btn"
                    onClick={onOpenDictionary}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline cursor-pointer tabular-nums"
                  >
                    <Search className="w-4 h-4" aria-hidden="true" />
                    {HSK_DICTIONARY_WORD_COUNT.toLocaleString('vi-VN')} từ
                  </button>
                </dd>
              </div>
              <div className="pl-3 min-w-0">
                {isSelfStudy ? (
                  <>
                    <dt className="text-ink-muted text-xs">Tự học cá nhân</dt>
                    <dd className="mt-1">
                      <button
                        type="button"
                        data-testid="home-join-class-btn"
                        onClick={onJoinClass}
                        className="inline-flex items-center gap-1 min-h-8 text-sm font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Tham gia lớp
                      </button>
                    </dd>
                  </>
                ) : (
                  <>
                    <dt className="text-ink-muted text-xs truncate">
                      Lớp {userProfile.classCode || 'của bạn'}
                    </dt>
                    <dd className="font-semibold text-ink tabular-nums mt-1 inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                      {classroomStudentCount > 0 ? `${classroomStudentCount} học viên` : 'Đang đồng bộ'}
                    </dd>
                  </>
                )}
              </div>
            </dl>
          </section>
          <StudyCalendar
            activeDates={dailyProgress.activeDates}
            frozenDates={dailyProgress.frozenDates}
            todayKey={dailyProgress.todayDate}
            className="animate-rise-in"
          />
          <AchievementShelf
            stats={achievementStats}
            currentHskLabel={current?.hskLevel}
            className="animate-rise-in"
          />
        </aside>
      </div>
    </div>
  );
}
export default HomeDashboard;
