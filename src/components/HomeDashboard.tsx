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
  Layers,
  LogIn,
  Pencil,
  PenLine,
  PenTool,
  Search,
  Snowflake,
  Star,
  Target,
  Trophy,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { SkillKey } from './brand/skillAccent';

/** Nhiệm vụ → màu kỹ năng (mục không có trong bảng dùng màu nghe-nói). */
const QUEST_SKILL: Record<string, SkillKey> = { flashcard_10: 'vocab', writing_3: 'write' };
import { VocabSlide } from '../data/chineseData';
import { UserProfile } from './AuthModal';
import { speakChinese, subscribeSpeakingState } from '../utils/speech';
import { GlassIcon } from './ui/GlassIcon';
import { ChineseCultureLayer } from './brand/ChineseCultureLayer';
import { PandaMascot, WelcomeBannerArt, type WelcomeBannerPeriod } from './brand/PandaMascot';
import { pickDashboardMood } from './brand/pandaMood';
import { AchievementShelf } from './home/AchievementShelf';
import { StudyCalendar } from './home/StudyCalendar';
import { WelcomeCenter } from './home/WelcomeCenter';
import { LearningPathCard } from './home/LearningPathCard';
import { SmartReviewCard } from './home/SmartReviewCard';
import { PictureWordCard } from './home/PictureWordCard';
import { TodayPlanCard } from './home/TodayPlanCard';
import { DailyTipCard } from './home/DailyTipCard';
import { StreakMilestoneCard } from './home/StreakMilestoneCard';
import { buildLearningPath, buildTodayPlan, findNextUnlearned } from '../utils/dashboardSummary';
import { MobileDictSearch } from './home/MobileDictSearch';
import { loadUserLearningProfile } from '../utils/learningRecommendationEngine';
import { STUDY_TIME_EVENT, studyMinutesToday } from '../utils/studyTime';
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
import { loadFirebase } from '../firebaseClient';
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
  getMistakeNotebookList,
  loadStoredSrsRecords,
  setDailyStudyGoal,
  SrsWordRecord,
} from '../utils/hskStudyHelpers';
import { HskMasteryHeatmap } from './HskMasteryHeatmap';
import { DailyHanziCard } from './home/DailyHanziCard';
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
  onOpenLessonBuilder: () => void;
  onOpenClassroom: () => void;
  onPickSlide: (index: number) => void;
  onToggleLearned?: (slideId: string) => void;
  /** Not signed in to a class: show "Tự học cá nhân" and allow a quick rename. */
  isSelfStudy?: boolean;
  /** Đã đăng nhập tài khoản (email, Google hoặc lớp học): chào theo tên. */
  isSignedIn?: boolean;
  onRenameSelf?: (name: string) => void;
  onJoinClass?: () => void;
  onNavigatePath?: (path: string) => void;
}

/** Lời chào theo buổi, tiếng Việt và tiếng Trung. */
function greetingForNow(): { vi: string; zh: string; pinyin: string } {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return { vi: 'Chào buổi sáng', zh: '早上好', pinyin: 'zǎoshang hǎo' };
  if (h >= 11 && h < 14) return { vi: 'Chào buổi trưa', zh: '中午好', pinyin: 'zhōngwǔ hǎo' };
  if (h >= 14 && h < 18) return { vi: 'Chào buổi chiều', zh: '下午好', pinyin: 'xiàwǔ hǎo' };
  return { vi: 'Chào buổi tối', zh: '晚上好', pinyin: 'wǎnshang hǎo' };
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
  onPickSlide,
  isSelfStudy = false,
  isSignedIn = false,
  onRenameSelf,
  onJoinClass,
  onNavigatePath,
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
  const greeting = useMemo(() => greetingForNow(), []);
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

  // Hồ sơ học (giờ nhắc giữ chuỗi, mục tiêu phút) do người học chọn trong Cài đặt;
  // đổi ở tab khác cũng cập nhật.
  const [learningProfile, setLearningProfile] = useState(() => loadUserLearningProfile());
  const streakReminderHour = learningProfile.streakReminderHour;
  useEffect(() => {
    const sync = () => setLearningProfile(loadUserLearningProfile());
    window.addEventListener('dondon_learning_profile_updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('dondon_learning_profile_updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Phút học thật hôm nay (đo bởi StudyTimeTracker, không ước lượng).
  const [minutesToday, setMinutesToday] = useState(() => studyMinutesToday());
  useEffect(() => {
    const sync = () => setMinutesToday(studyMinutesToday());
    window.addEventListener(STUDY_TIME_EVENT, sync);
    window.addEventListener('storage', sync);
    // Qua nửa đêm thì về 0 dù không có sự kiện nào.
    const timer = window.setInterval(sync, 60_000);
    return () => {
      window.removeEventListener(STUDY_TIME_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.clearInterval(timer);
    };
  }, []);

  const [dailyQuests, setDailyQuests] = useState<DailyQuestState>(() => loadDailyQuests());
  const questItems = useMemo(() => getDailyQuestItems(dailyQuests), [dailyQuests]);
  const completedQuestsCount = useMemo(
    () => questItems.filter((q) => q.completed).length,
    [questItems]
  );

  useEffect(() => {
    let active = true;
    const todayKey = getLocalDayKey();
    void loadFirebase()
      .then((fb) => fb.fetchDailyQuestsFromFirestore(todayKey))
      .then((remote) => {
        if (!active || !remote) return;
        const merged = mergeRemoteDailyQuests({
          ...remote,
          completedQuestIds: remote.completedQuestIds as any,
        });
        setDailyQuests(merged);
      })
      .catch(() => {
        // Offline or Firebase not ready yet — keep local daily quests state.
      });

    const handleQuestUpdate = (evt: Event) => {
      const custom = evt as CustomEvent<{ state?: DailyQuestState; type?: string }>;
      const latest = custom.detail?.state || loadDailyQuests();
      setDailyQuests(latest);
      if (custom.detail?.type !== 'sync') {
        void loadFirebase()
          .then((fb) => fb.saveDailyQuestsToFirestore(latest))
          .catch(() => {});
      }
    };

    window.addEventListener(DAILY_QUESTS_EVENT, handleQuestUpdate);
    return () => {
      active = false;
      window.removeEventListener(DAILY_QUESTS_EVENT, handleQuestUpdate);
    };
  }, [userProfile.uid, userProfile.studentCode]);

  const current = slides[activeSlideIndex] || slides[0];

  const learnedCount = slides.filter((s) => s.learned).length;
  const mistakeList = useMemo(() => getMistakeNotebookList(srsRecords), [srsRecords]);
  const reviewedRecordCount = useMemo(
    () => Object.values(srsRecords).filter((r) => r.reviewCount > 0).length,
    [srsRecords]
  );
  const learningPath = useMemo(() => buildLearningPath(slides), [slides]);
  const nextLesson = useMemo(() => findNextUnlearned(slides, activeSlideIndex), [slides, activeSlideIndex]);

  const [dismissedDueBanner, setDismissedDueBanner] = useState(false);
  const effectiveDueReviewCount = useMemo(
    () =>
      typeof dueReviewCount === 'number'
        ? dueReviewCount
        : countDueReviewWords(slides, srsRecords),
    [dueReviewCount, slides, srsRecords]
  );

  const todayPlan = useMemo(
    () =>
      buildTodayPlan({
        reviewedToday: dailyProgress.reviewedCountToday,
        dailyGoal: dailyProgress.dailyGoal,
        dueCount: effectiveDueReviewCount,
        completedActivityTypes: (dailyProgress.completedActivitiesToday ?? []).map((a) => a.type),
      }),
    [dailyProgress, effectiveDueReviewCount]
  );
  const handleSelectDailyGoal = (goal: DailyGoalTarget) => {
    setDailyProgress(setDailyStudyGoal(goal, slides));
  };

  // Một nguồn chuỗi duy nhất (có thẻ đóng băng); nhiệm vụ đồng bộ đã được gộp vào đây.
  const streakDaysCount = dailyProgress.streakDays;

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
      desktopHidden: true,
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
    <div className="flex flex-col gap-6 lg:pb-6" data-testid="home-dashboard">
      {/* Thứ tự hiển thị: Lời chào → Học hôm nay (CTA + bản đồ HSK) → phần còn lại. */}
      <div className="-order-2">
      <WelcomeCenter
        primaryAction={{
          label: effectiveDueReviewCount > 0 ? `Ôn ${effectiveDueReviewCount} từ đến hạn` : 'Vào bài học',
          onClick: effectiveDueReviewCount > 0 ? onOpenFlashcard : onContinueLesson,
        }}
        greeting={greeting}
        name={greetingName}
        currentLevel={learningPath.currentLevel}
        streakDays={streakDaysCount}
        freezeCards={dailyProgress.freezeCards}
        reviewedToday={dailyProgress.reviewedCountToday}
        dailyGoal={dailyProgress.dailyGoal}
        onSelectGoal={handleSelectDailyGoal}
        minutesToday={minutesToday}
        goalMinutes={learningProfile.dailyGoalMinutes}
      />
      </div>
      <nav aria-label="Công cụ học nhanh" className="-order-2 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          { label: 'Tra từ điển', hanzi: '词', skill: 'vocab', open: onOpenDictionary },
          { label: 'Ôn flashcard', hanzi: '记', skill: 'read', open: onOpenFlashcard },
          { label: 'Luyện nghe', hanzi: '听', skill: 'listen', open: onOpenShadowing },
          { label: 'Làm bài tập', hanzi: '练', skill: 'exam', open: onOpenHomework },
        ].map(({ label, hanzi, skill, open }) => (
          <button key={skill} type="button" data-skill={skill} className="study-tool" onClick={open}>
            <span lang="zh-CN" aria-hidden="true" className="study-tool-glyph">{hanzi}</span>
            <span>{label}</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        ))}
      </nav>
      {/* Điện thoại: chỉ lời chào và thẻ ôn tập; điều hướng nằm ở thanh dưới đáy. */}
      <section className="-order-2 sm:hidden" data-testid="home-mobile-intro">
        <MobileDictSearch />
      </section>
      {/* =====================================================================
          1. WELCOME BANNER (CẢNH NỀN ĐA LỚP, CTA & ĐÔN ĐÔN TƯƠNG TÁC)
          ===================================================================== */}
      <section
        data-testid="home-welcome-banner"
        className="relative hidden sm:block lg:hidden overflow-hidden rounded-[28px] border border-[#c99a2e]/25 shadow-(--ds-shadow-card) animate-rise-in"
      >
        <WelcomeBannerArt period={bannerPeriod} className="absolute inset-0 h-full w-full" />
        <ChineseCultureLayer evening={isEveningBanner} />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5 px-5 py-6 sm:px-8 sm:py-7 lg:py-4">
          <div className={`min-w-0 flex-1 ${isEveningBanner ? 'text-white' : 'text-[#1A1A2E]'}`}>
            {isSignedIn ? (
              <p className="text-sm font-semibold opacity-85">
                {greeting.vi} · <span lang="zh-CN">{greeting.zh}</span>,
              </p>
            ) : (
              // Chưa đăng nhập: chào theo buổi bằng hai thứ tiếng, không gọi tên.
              <div data-testid="home-guest-greeting">
                <h2
                  className={`text-2xl font-extrabold sm:text-[30px] lg:text-2xl tracking-tight ${
                    isEveningBanner ? 'text-white' : 'text-[#1A1A2E]'
                  }`}
                >
                  {greeting.vi}!
                </h2>
                <p className="mt-0.5 text-lg font-semibold opacity-90">
                  <span lang="zh-CN" className="font-hanzi">{greeting.zh}！</span>{' '}
                  <span className="text-sm font-medium opacity-80">{greeting.pinyin}</span>
                </p>
              </div>
            )}
            {!isSignedIn ? null : isEditingName ? (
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
                  className={`truncate text-2xl font-extrabold sm:text-[30px] lg:text-2xl tracking-tight ${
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
                ? 'Tuyệt vời! Bạn đã hoàn thành trọn vẹn mục tiêu hôm nay.'
                : effectiveDueReviewCount > 0
                ? `Hôm nay bạn có ${effectiveDueReviewCount} từ cần ôn tập. Dành 5 phút ôn lại để giữ vững trí nhớ nhé!`
                : 'Mỗi ngày học thêm vài chữ Hán, hành trình HSK của bạn sẽ tiến rất xa.'}
            </p>

            {/* Nút hành động chính ngay dưới câu chào */}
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
        <div className="hidden sm:grid lg:hidden grid-cols-2 gap-2.5 sm:gap-3" data-testid="home-stat-cards">
          {statCards.map(({ desktopHidden, testId, icon: StatIcon, tint, hoverShadow, label, value, hint, onClick }, statIdx) => (
            <button
              key={testId}
              type="button"
              data-testid={testId}
              title={hint}
              onClick={onClick}
              style={{ '--stagger': statIdx + 1 } as React.CSSProperties}
              className={`${desktopHidden ? 'lg:hidden ' : ''}animate-rise-in group stat-card-interactive ${hoverShadow} flex items-center gap-2.5 sm:gap-3.5 rounded-2xl bg-surface border border-border p-3.5 sm:p-4 text-left shadow-(--ds-shadow-card) cursor-pointer`}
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
      <div className="-order-1 grid gap-4 lg:grid-cols-12 lg:gap-5 lg:items-stretch" data-testid="home-today-zone" data-layout="bento">
        {/* Hàng 1 — Học hôm nay + nhiệm vụ (trái) · Ôn tập, kho từ & chuỗi ngày (phải) */}
          <div className="min-w-0 flex flex-col gap-4 lg:col-span-7" data-bento="today-col">
          <div className="min-w-0 [&>*]:h-full" data-bento="today-plan">
          <TodayPlanCard
            items={todayPlan}
            resume={
              current && slides.length > 0 && !(activeSlideIndex === 0 && learnedCount === 0 && dailyProgress.reviewedCountToday === 0)
                ? {
                    hanzi: current.hanzi,
                    pinyin: current.pinyin,
                    meaning: current.meaning,
                    position: Math.min(activeSlideIndex, slides.length - 1) + 1,
                    total: slides.length,
                  }
                : null
            }
            next={nextLesson}
            activeDates={dailyProgress.activeDates}
            onContinue={onContinueLesson}
            onPickSlide={onPickSlide}
            onOpen={(id) => {
              if (id === 'srs') onOpenFlashcard();
              else if (id === 'writing' && current) onPracticeWriting(current);
              else if (id === 'shadowing') onOpenShadowing();
              else onContinueLesson();
            }}
          />
          </div>
        <section
          aria-labelledby="daily-quests-heading"
          data-testid="home-daily-quests-card"
          data-skill="exam"
          className="skill-card overflow-hidden rounded-2xl bg-surface border border-border p-5 shadow-(--ds-shadow-card) animate-rise-in"
          style={{ '--stagger': 6 } as React.CSSProperties}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <h3 id="daily-quests-heading" className="inline-flex items-center gap-2 text-[15px] font-semibold text-ink">
              <span className="skill-chip skill-card-icon h-7 w-7 !rounded-lg" aria-hidden="true">
                <Target className="h-4 w-4" />
              </span>
              Nhiệm vụ hôm nay
            </h3>
            <p data-testid="home-daily-quests-xp" className="text-xs text-ink-muted tabular-nums">
              {completedQuestsCount}/{questItems.length} xong · +{dailyQuests.xpEarnedToday} XP hôm nay · tổng {dailyQuests.totalXp} XP
            </p>
          </div>

          <ul className="mt-3 divide-y divide-border">
            {questItems.map((quest) => {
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
                <li key={quest.id} data-skill={QUEST_SKILL[quest.id] ?? 'listen'}>
                  <button
                    type="button"
                    data-testid={`daily-quest-${quest.id}`}
                    onClick={handleQuestAction}
                    className="group flex w-full items-center gap-3 py-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-lg"
                  >
                    <span
                      data-testid={`daily-quest-check-${quest.id}`}
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors ${
                        quest.completed
                          ? 'border-success bg-success text-surface'
                          : 'border-border-strong text-transparent group-hover:border-(--skill-fg)'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.6]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-sm font-medium ${
                          quest.completed ? 'text-ink-muted line-through decoration-border-strong' : 'text-ink'
                        }`}
                      >
                        {quest.title}
                      </span>
                      <span className="block truncate text-xs text-ink-muted">{quest.subtitle}</span>
                    </span>
                    <span className="hidden w-20 shrink-0 sm:block" aria-hidden="true">
                      <span className="block h-1 overflow-hidden rounded-full bg-surface-2">
                        <span
                          className={`block h-full rounded-full ${quest.completed ? 'bg-success' : 'bg-(--skill-fg)'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                    </span>
                    <span className="w-12 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                      {quest.current}/{quest.target}
                    </span>
                    <span className="hidden w-14 shrink-0 text-right text-xs font-medium tabular-nums text-gold sm:block">
                      +{quest.xpReward} XP
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>


        </section>
          </div>
          <div className="min-w-0 flex flex-col gap-4 lg:col-span-5" data-bento="review">
          <SmartReviewCard
            dueCount={effectiveDueReviewCount}
            mistakes={mistakeList}
            reviewedRecords={reviewedRecordCount}
            onReview={onOpenFlashcard}
          />
          <PictureWordCard />
          <section
            className="rounded-2xl bg-surface border border-border p-5 sm:p-6 flex flex-col gap-3 shadow-(--ds-shadow-card) animate-rise-in"
            style={{ '--stagger': 6 } as React.CSSProperties}
            data-bento="progress"
            aria-labelledby="progress-heading"
            data-testid="home-progress-card"
          >
            <h3 id="progress-heading" className="text-sm font-bold text-ink">
              Kho từ &amp; lớp học
            </h3>

            <dl className="grid grid-cols-2 divide-x divide-border text-sm">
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
          </div>

        {/* Hàng 2 — Bài tập giáo viên giao (chỉ khi có) */}
        {hasRealAssignment && (
        <section
          aria-labelledby="assignment-overview-heading"
          data-testid="home-assignment-overview"
          className="lg:col-span-12 rounded-3xl bg-surface border border-border p-5 sm:p-6 shadow-(--ds-shadow-card) space-y-4 animate-rise-in"
          style={{ '--stagger': 7 } as React.CSSProperties}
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
                className="inline-flex lg:hidden min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface-2/70 hover:bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors cursor-pointer"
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
        </section>
        )}

        {/* Hàng 3 — Lộ trình HSK */}
          <div className="min-w-0 lg:col-span-12" data-bento="path">
          <LearningPathCard
            path={learningPath}
            next={nextLesson}
            onPickSlide={onPickSlide}
            onOpenDictionary={onOpenDictionary}
          />
          </div>

        {/* Hàng 4 — Bản đồ thành thạo HSK (toàn chiều ngang) */}
          <div className="animate-rise-in lg:col-span-12" data-bento="mastery" style={{ '--stagger': 8 } as React.CSSProperties}>
          <HskMasteryHeatmap
            slides={slides}
            studentId={userProfile.studentCode || userProfile.name}
            srsRecords={srsRecords}
            onPracticeWriting={onPracticeWriting}
            onOpenFlashcard={onOpenFlashcard}
            onPickSlide={onPickSlide}
          />
          </div>

        {/* Hàng 5 — Lịch học · Thành tích */}
          <StudyCalendar
            activeDates={dailyProgress.activeDates}
            frozenDates={dailyProgress.frozenDates}
            todayKey={dailyProgress.todayDate}
            footer={<StreakMilestoneCard streakDays={streakDaysCount} embedded />}
            className="animate-rise-in [--stagger:7] lg:col-span-6"
          />
          <AchievementShelf
            stats={achievementStats}
            studiedToday={(dailyProgress.activeDates ?? []).includes(dailyProgress.todayDate)}
            reminderHour={streakReminderHour}
            freezeCards={dailyProgress.freezeCards}
            onAction={(a) => (a.id === 'daily-goal' ? onOpenFlashcard() : onContinueLesson())}
            className="animate-rise-in [--stagger:8] lg:col-span-6"
          />

        {/* Hàng 6 — Cảm hứng mỗi ngày */}
          <div className="min-w-0 grid gap-4 sm:grid-cols-2 lg:col-span-12" data-bento="daily">
            <DailyHanziCard />
            <DailyTipCard />
          </div>
      </div>

    </div>
  );
}
export default HomeDashboard;
