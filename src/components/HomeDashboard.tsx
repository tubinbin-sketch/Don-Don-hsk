import { HSK_DICTIONARY_WORD_COUNT } from '../data/dictionary/meta';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  BellRing,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronRight,
  Flame,
  GraduationCap,
  Layers,
  BookOpenCheck,
  Puzzle,
  Snowflake,
  Trophy,
  LogIn,
  Pencil,
  PenLine,
  PenTool,
  Presentation,
  Search,
  Star,
  Target,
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
import { PandaMascot, WelcomeBannerArt } from './brand/PandaMascot';
import { pickDashboardMood } from './brand/pandaMood';
import { AchievementShelf } from './home/AchievementShelf';
import { StudyCalendar } from './home/StudyCalendar';
import {
  DAILY_QUESTS_EVENT,
  DailyQuestState,
  DEFAULT_SELF_STUDY_NAME,
  getDailyQuestItems,
  getLocalDayKey,
  loadDailyQuests,
  mergeRemoteDailyQuests,
} from '../utils/storageService';
import {
  fetchDailyQuestsFromFirestore,
  saveDailyQuestsToFirestore,
} from '../firebase';
import { Dialog } from './ui/Dialog';
import { useAppStoreSelector } from '../context/AppStoreContext';
import { countAssignmentQuestions, getStoredAssignment } from '../utils/assignmentParser';
import { Button, IconButton } from './ui';
import {
  countDueReviewWords,
  DailyGoalTarget,
  DailyStudyProgress,
  extractUnlearnedPosCategories,
  filterUnlearnedSlides,
  normalizePrimaryPartOfSpeech,
  getDailyStudyProgress,
  loadStoredSrsRecords,
  recordDailyWordReview,
  setDailyStudyGoal,
  SrsWordRecord,
} from '../utils/hskStudyHelpers';
import { HskMasteryHeatmap } from './HskMasteryHeatmap';
import {
  PronunciationPracticeButton,
  PronunciationResultBanner,
  usePronunciationPractice,
} from './PronunciationPracticeWidget';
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

/** Tông pastel luân phiên cho các ô công cụ, theo đúng thứ tự trong lưới. */
const TOOL_TINTS = [
  'bg-tint-blue text-tint-blue-fg',
  'bg-tint-green text-tint-green-fg',
  'bg-tint-amber text-tint-amber-fg',
  'bg-tint-violet text-tint-violet-fg',
  'bg-tint-rose text-tint-rose-fg',
  'bg-tint-teal text-tint-teal-fg',
];

function greetingForNow(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Chào buổi sáng';
  if (h < 14) return 'Chào buổi trưa';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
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

/** Faint 米字格 grid behind the featured character. */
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
  onOpenLessonBuilder,
  onOpenClassroom,
  onPickSlide,
  onToggleLearned,
  isSelfStudy = false,
  onRenameSelf,
  onJoinClass,
}: HomeDashboardProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [playingExample, setPlayingExample] = useState(false);
  useEffect(() => subscribeSpeakingState((speaking) => !speaking && setPlayingExample(false)), []);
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
  const assignedCount = countAssignmentQuestions(activeAssignment);
  const assignedTitle = activeAssignment.sessionTitle || 'Bài tập';
  const [previewWord, setPreviewWord] = useState<{ slide: VocabSlide; index: number } | null>(null);
  const [unlearnedSearchQuery, setUnlearnedSearchQuery] = useState('');
  const [unlearnedFilter, setUnlearnedFilter] = useState<string>('all');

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
  /**
   * Việc cần làm hôm nay: gom từ đến hạn ôn, từ hay quên và bài tập được giao
   * vào một chỗ, để trang Tổng quan trả lời được câu "giờ học gì" ngay.
   */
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
      onClick: () => void;
    }> = [];
    if (assignedCount > 0) {
      list.push({
        id: 'homework',
        icon: PenTool,
        label: 'Bài tập được giao',
        hint: assignedTitle,
        count: assignedCount,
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
        onClick: onContinueLesson,
      });
    }
    return list;
  }, [
    slides,
    srsRecords,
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
  const isTeacher = userProfile.role === 'teacher';

  const [dismissedDueBanner, setDismissedDueBanner] = useState(false);
  const effectiveDueReviewCount = useMemo(
    () =>
      typeof dueReviewCount === 'number'
        ? dueReviewCount
        : countDueReviewWords(slides, srsRecords),
    [dueReviewCount, slides, srsRecords]
  );

  const posCategories = useMemo(() => extractUnlearnedPosCategories(slides), [slides]);

  const filteredUnlearned = useMemo(
    () =>
      filterUnlearnedSlides(slides, srsRecords, {
        query: unlearnedSearchQuery,
        filter: unlearnedFilter,
      }),
    [slides, srsRecords, unlearnedSearchQuery, unlearnedFilter]
  );

  const displayedUnlearned = useMemo(() => {
    // Words that need attention first: hay quên → đang học → chưa học.
    const rank = (w: { isHard: boolean; isNew: boolean }) => (w.isHard ? 0 : w.isNew ? 2 : 1);
    const sorted = [...filteredUnlearned].sort((a, b) => rank(a) - rank(b) || a.i - b.i);
    return sorted.slice(0, unlearnedSearchQuery.trim() || unlearnedFilter !== 'all' ? 12 : 8);
  }, [filteredUnlearned, unlearnedSearchQuery, unlearnedFilter]);

  const activePreviewSlide = previewWord
    ? slides[previewWord.index] || previewWord.slide
    : null;

  const popupPronunciation = usePronunciationPractice(
    activePreviewSlide?.hanzi || '',
    activePreviewSlide?.pinyin || '',
    activePreviewSlide?.id
  );

  const dailyGoalPercent = Math.min(
    100,
    Math.round((dailyProgress.reviewedCountToday / Math.max(1, dailyProgress.dailyGoal)) * 100)
  );

  const handleSelectDailyGoal = (goal: DailyGoalTarget) => {
    setDailyProgress(setDailyStudyGoal(goal, slides));
  };

  const chipCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const ids = ['all', 'hard', 'new', ...posCategories.map((pos) => `pos:${pos}`)];
    ids.forEach((id) => {
      counts[id] = filterUnlearnedSlides(slides, srsRecords, { query: unlearnedSearchQuery, filter: id }).length;
    });
    return counts;
  }, [slides, srsRecords, unlearnedSearchQuery, posCategories]);

  // Linh vật phản ứng theo tiến độ thật trong ngày, không phải ngẫu nhiên.
  const pandaMood = pickDashboardMood({
    reviewedToday: dailyProgress.reviewedCountToday,
    dailyGoal: dailyProgress.dailyGoal,
    questsDone: completedQuestsCount,
    questsTotal: questItems.length,
    streakDays: dailyProgress.streakDays,
  });

  const achievementStats = {
    streakDays: Math.max(dailyProgress.streakDays, dailyQuests.streakDays),
    learnedWords: learnedCount,
    reviewedToday: dailyProgress.reviewedCountToday,
    dailyGoal: dailyProgress.dailyGoal,
    questsDone: completedQuestsCount,
    questsTotal: questItems.length,
  };

  /**
   * Bốn thẻ thống kê trên đầu trang. Mọi số đều lấy từ tiến độ thật của người
   * học — không có mục nào dựng số mẫu.
   */
  const statCards = [
    {
      testId: 'home-stat-today',
      icon: CalendarCheck,
      tint: 'bg-tint-blue text-tint-blue-fg',
      label: 'Ôn hôm nay',
      hint: 'Số từ đã ôn trong ngày so với mục tiêu',
      value: `${dailyProgress.reviewedCountToday}/${dailyProgress.dailyGoal} từ`,
    },
    {
      testId: 'home-stat-learned',
      icon: Star,
      tint: 'bg-tint-green text-tint-green-fg',
      label: 'Đã thuộc',
      hint: 'Số từ đã đánh dấu thuộc trong bộ từ hiện tại',
      value: `${learnedCount} từ`,
    },
    {
      testId: 'home-stat-streak',
      icon: Target,
      tint: 'bg-tint-violet text-tint-violet-fg',
      label: 'Chuỗi ngày',
      hint: 'Số ngày học liên tiếp',
      value: dailyProgress.streakDays > 0 ? `${dailyProgress.streakDays} ngày` : 'Chưa có',
    },
    {
      testId: 'home-stat-level',
      icon: Trophy,
      tint: 'bg-tint-amber text-tint-amber-fg',
      label: 'Cấp độ',
      hint: 'Cấp HSK của từ đang học',
      value: current?.hskLevel ?? 'HSK 1',
    },
  ];

  return (
    <div className="space-y-5 lg:pb-4" data-testid="home-dashboard">
      {/* Banner chào mừng: linh vật Đôn Đôn trên nền trời, mái đình và hoa đào */}
      <section
        data-testid="home-welcome-banner"
        className="relative overflow-hidden rounded-3xl animate-rise-in"
      >
        <WelcomeBannerArt className="absolute inset-0 h-full w-full" />
        <div className="relative flex items-center justify-between gap-3 px-5 py-6 sm:px-8 sm:py-8">
          <div className="min-w-0 text-[#1A1A2E]">
            <p className="text-sm font-medium opacity-80">{greetingForNow()},</p>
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
                className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl text-[#1A1A2E]/70 hover:bg-white/60"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
              <h2
                data-testid="home-greeting-name"
                className="truncate text-2xl font-extrabold text-[#1A1A2E] sm:text-[30px]"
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
                  className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl text-[#1A1A2E]/55 transition-colors hover:bg-white/50 hover:text-[#1A1A2E]"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
            <p className="mt-1 text-sm font-medium opacity-80">
              Học tiếng Trung mỗi ngày, tiến bộ từng ngày.
            </p>
          </div>
          <PandaMascot
            mood={pandaMood}
            animated
            className="h-24 w-24 shrink-0 drop-shadow-sm sm:h-36 sm:w-36"
          />
        </div>
      </section>

      {/* Bốn thẻ thống kê — số thật từ tiến độ của người học */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" data-testid="home-stat-cards">
        {statCards.map(({ testId, icon: StatIcon, tint, label, value, hint }) => (
          <div
            key={testId}
            data-testid={testId}
            title={hint}
            className="lift-on-hover flex items-center gap-3 rounded-2xl bg-surface border border-border p-3.5 shadow-(--ds-shadow-card)"
          >
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tint}`}>
              <StatIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-ink-muted">{label}</span>
              <span className="block truncate text-lg font-extrabold leading-tight text-ink">
                {value}
              </span>
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between animate-rise-in">
        <div
          data-testid="home-daily-goal-widget"
          className="liquid-glass-bar rounded-2xl px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 sm:gap-4 w-full lg:w-auto"
        >
          <div data-testid="home-daily-streak-badge" className="flex items-center gap-2 min-w-0" title="Chuỗi ngày học liên tiếp & Thẻ băng giữ chuỗi">
            <GlassIcon
              icon={Flame}
              tone={dailyProgress.streakDays > 0 ? 'gold' : 'ink'}
              filled={dailyProgress.streakDays > 0}
              size="sm"
            />
            <div className="leading-tight">
              <span className="block text-[11px] text-ink-muted whitespace-nowrap">Chuỗi ngày</span>
              <div className="flex items-center gap-1.5">
                <span className="block text-sm font-semibold text-ink tabular-nums whitespace-nowrap">
                  {dailyProgress.streakDays > 0 ? `${dailyProgress.streakDays} ngày` : 'Chưa có'}
                </span>
                <span
                  data-testid="home-streak-freeze-badge"
                  title={
                    dailyProgress.freezeUsedToday
                      ? 'Đã tự động dùng 1 Thẻ Băng để bảo vệ chuỗi ngày học hôm qua!'
                      : `Thẻ băng giữ chuỗi: ${dailyProgress.freezeCards ?? 1}/2 (nhận +1 thẻ mỗi 7 ngày liên tiếp)`
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400 border border-sky-400/25 tabular-nums"
                >
                  <Snowflake className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {dailyProgress.freezeCards ?? 1}/2
                </span>
              </div>
            </div>
          </div>

          <span className="h-9 w-px bg-border shrink-0" aria-hidden="true" />

          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={dailyProgress.dailyGoal}
              aria-valuenow={Math.min(dailyProgress.reviewedCountToday, dailyProgress.dailyGoal)}
              aria-label="Tiến độ mục tiêu từ vựng hôm nay"
            >
              <ProgressRing value={dailyProgress.reviewedCountToday} max={dailyProgress.dailyGoal} size={40} />
            </span>
            <div className="leading-tight">
              <span className="block text-[11px] text-ink-muted whitespace-nowrap">Hôm nay</span>
              <span className="block text-sm font-semibold text-ink tabular-nums whitespace-nowrap" data-testid="home-daily-goal-text">
                {dailyProgress.reviewedCountToday}/{dailyProgress.dailyGoal} từ
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Mục tiêu số từ mỗi ngày"
              className="flex items-center p-0.5 rounded-xl bg-surface-2 ml-0.5 shrink-0"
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
                    className={`min-h-9 min-w-8 sm:min-w-9 px-1.5 sm:px-2 rounded-[10px] text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                      isSelected ? 'bg-primary text-on-primary shadow-sm' : 'text-ink-muted hover:text-ink'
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

      {/* Due Review Reminder Banner / Toast when dueReviewCount > 20 */}
      {effectiveDueReviewCount > 20 && !dismissedDueBanner && (
        <div
          role="status"
          aria-live="polite"
          data-testid="home-due-review-banner"
          className="liquid-glass-card rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-rise-in"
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

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Continue lesson — single card surface, no nested card wrappers */}
        {current && (
          <section
            className="lg:col-span-2 rounded-2xl bg-surface border border-border p-5 sm:p-6 flex flex-col justify-between gap-5 animate-rise-in"
            style={{ '--stagger': 1 } as React.CSSProperties}
            aria-labelledby="continue-heading"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 id="continue-heading" className="text-sm font-semibold text-ink-muted whitespace-nowrap">
                Tiếp tục bài học
              </h3>
              <span className="text-xs text-ink-subtle tabular-nums">
                Từ {activeSlideIndex + 1}/{slides.length} · {current.hskLevel}
                {current.partOfSpeech ? ` · ${current.partOfSpeech}` : ''}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
              {/* Compact Hanzi MiZiGe character grid directly inside section */}
              <button
                type="button"
                onClick={() => speakChinese(current.hanzi)}
                title={`Chạm để nghe phát âm ${current.hanzi}`}
                aria-label={`Nghe phát âm ${current.hanzi}`}
                data-testid="home-hero-hanzi"
                className="shrink-0 self-start sm:self-center flex items-center gap-2.5 cursor-pointer group"
              >
                {Array.from(current.hanzi)
                  .slice(0, 4)
                  .map((ch, i, arr) => {
                    const size = arr.length === 1 ? 108 : arr.length === 2 ? 92 : 66;
                    return (
                      <span
                        key={`${ch}-${i}`}
                        className="relative inline-block shrink-0 rounded-2xl liquid-glass-card overflow-hidden group-hover:-translate-y-0.5 transition-transform"
                        style={{ width: size, height: size }}
                      >
                        <MiZiGeBackdrop />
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
                  <span className="text-xl sm:text-2xl font-semibold text-primary">
                    {current.pinyin}
                  </span>
                  {current.hanViet && (
                    <span className="text-sm text-ink-subtle">Hán Việt: {current.hanViet}</span>
                  )}
                </div>
                <p className="text-base sm:text-lg font-medium text-ink">{current.meaning}</p>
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
                      className={`relative shrink-0 w-11 h-11 rounded-full grid place-items-center transition-colors cursor-pointer ${
                        playingExample
                          ? 'bg-primary text-on-primary audio-wave'
                          : 'bg-primary-soft text-primary hover:bg-primary hover:text-on-primary'
                      }`}
                    >
                      {playingExample ? (
                        <AudioLines className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-5 h-5" aria-hidden="true" />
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
                Học tiếp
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
              <Button
                variant="secondary"
                size="lg"
                icon={Volume2}
                block
                data-testid="home-pronounce-btn"
                onClick={() => speakChinese(current.hanzi)}
                aria-label={`Phát âm ${current.hanzi}`}
                className="flex-col sm:flex-row !px-2 sm:!px-3 !gap-1 sm:!gap-2 !text-sm"
              >
                Phát âm
              </Button>
            </div>
          </section>
        )}

        {/* Vocabulary Deck Progress — single card layer, no duplicate 12%, separated progress bar */}
        <section
          className="rounded-2xl bg-surface border border-border p-5 sm:p-6 flex flex-col justify-between gap-4 animate-rise-in"
          style={{ '--stagger': 2 } as React.CSSProperties}
          aria-labelledby="progress-heading"
          data-testid="home-progress-card"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="progress-heading" className="text-sm font-semibold text-ink-muted">
                Tiến độ bộ từ
              </h3>
              <span className="text-xs text-ink-subtle tabular-nums">
                Còn {remainingCount} từ cần ôn
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-semibold tabular-nums text-ink">
                  {learnedCount}
                </span>
                <span className="text-sm sm:text-base text-ink-muted tabular-nums">
                  / {slides.length} từ đã thuộc
                </span>
              </div>
              <span
                data-testid="vocab-progress-ring"
                className="text-lg font-semibold tabular-nums text-primary"
              >
                {percent}%
              </span>
            </div>

            <p className="text-xs text-ink-muted leading-normal">
              {learnedCount === slides.length
                ? 'Tuyệt vời! Bạn đã hoàn thành toàn bộ bộ từ.'
                : 'Tiến độ tích lũy bộ từ vựng bài học hiện tại'}
            </p>

            <div
              className="h-2 w-full bg-surface-2 overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label="Tỷ lệ từ đã thuộc"
            >
              <div
                className="h-full w-full bg-primary origin-left transition-transform duration-200 ease-out"
                style={{ transform: `scaleX(${percent / 100})` }}
              />
            </div>
          </div>

          <dl className="pt-4 border-t border-border grid grid-cols-2 divide-x divide-border text-sm">
            <div className="pr-3">
              <dt className="text-ink-muted text-xs">Kho từ HSK 1–6 &amp; mở rộng</dt>
              <dd className="mt-0.5">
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
                  <dd className="mt-0.5">
                    <button
                      type="button"
                      data-testid="home-join-class-btn"
                      onClick={onJoinClass}
                      className="inline-flex items-center gap-1 min-h-9 -my-1.5 text-sm font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap"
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
                  <dd className="font-semibold text-ink tabular-nums mt-0.5 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                    {classroomStudentCount > 0 ? `${classroomStudentCount} học viên` : 'Đang đồng bộ'}
                  </dd>
                </>
              )}
            </div>
          </dl>
        </section>
      </div>

      {/* Daily Streak & 3 Daily Quests Card (Synced with localStorage + Firestore) */}
      <section
        aria-labelledby="daily-quests-heading"
        data-testid="home-daily-quests-card"
        className="liquid-glass-card rounded-3xl p-4 sm:p-6 border border-primary/15 shadow-sm animate-rise-in"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/70">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500/20 via-orange-500/15 to-rose-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 shadow-inner">
              <Flame className="w-6 h-6 text-amber-500" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="daily-quests-heading"
                  className="text-base sm:text-lg font-bold text-ink tracking-tight"
                >
                  Chuỗi ngày học
                </h3>
                <span
                  data-testid="home-daily-streak-days"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold tabular-nums"
                >
                  {Math.max(dailyProgress.streakDays, dailyQuests.streakDays)} ngày liên tiếp
                </span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                Hoàn thành 3 nhiệm vụ hàng ngày để giữ lửa chuỗi Streak và nhận thưởng XP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <div
              data-testid="home-daily-quests-xp"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/25 text-primary text-xs font-bold tabular-nums"
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>+{dailyQuests.xpEarnedToday} XP hôm nay</span>
              <span className="text-ink-subtle">·</span>
              <span>Tổng {dailyQuests.totalXp} XP</span>
            </div>
            <span className="inline-flex items-center px-2.5 py-1.5 rounded-xl bg-surface-2 border border-border text-xs font-semibold text-ink tabular-nums">
              {completedQuestsCount}/3 hoàn thành
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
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
                className={`group relative rounded-2xl border p-3.5 transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                  quest.completed
                    ? 'bg-emerald-500/10 border-emerald-500/35 hover:bg-emerald-500/15'
                    : 'bg-surface/90 border-border hover:border-primary/40 hover:bg-surface-2/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      data-testid={`daily-quest-check-${quest.id}`}
                      className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold transition ${
                        quest.completed
                          ? 'bg-emerald-500 text-white shadow-sm'
                          : 'bg-surface-2 border border-border text-ink-muted group-hover:border-primary/40'
                      }`}
                    >
                      {quest.completed ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-xs sm:text-sm font-semibold leading-snug ${
                          quest.completed
                            ? 'text-emerald-800 dark:text-emerald-200 line-through decoration-emerald-500/60'
                            : 'text-ink'
                        }`}
                      >
                        {quest.title}
                      </p>
                      <p className="text-[11px] text-ink-muted mt-0.5 line-clamp-1">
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

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-medium tabular-nums">
                    <span className={quest.completed ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-ink-muted'}>
                      {quest.completed ? 'Đã hoàn thành ✓' : 'Tiến độ'}
                    </span>
                    <span className="font-bold text-ink">
                      {quest.current}/{quest.target}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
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
      </section>

      {/* HSK 1-6 Vocabulary Mastery Heatmap */}
      <HskMasteryHeatmap
        slides={slides}
        studentId={userProfile.studentCode || userProfile.name}
        srsRecords={srsRecords}
        onPracticeWriting={onPracticeWriting}
        onOpenFlashcard={onOpenFlashcard}
        onPickSlide={onPickSlide}
      />

      {/* Quick actions */}
      <div className="grid gap-4 lg:grid-cols-2">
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
      </div>

      {/* Việc hôm nay — đặt trên "Học gì tiếp theo" vì đây là câu trả lời trực tiếp
          cho "giờ mình học gì". Chưa có việc nào thì nói rõ là chưa có. */}
      <section
        aria-labelledby="today-heading"
        data-testid="home-today-tasks"
        className="liquid-glass-card rounded-3xl p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 id="today-heading" className="text-base font-semibold text-ink">
            Hôm nay cần làm
          </h3>
          <span className="text-xs text-ink-muted tabular-nums">
            Mục tiêu: {dailyProgress.reviewedCountToday}/{dailyProgress.dailyGoal} từ
          </span>
        </div>

        {todayTasks.length === 0 ? (
          <div
            data-testid="home-today-empty"
            className="mt-3 rounded-2xl border border-dashed border-border bg-surface/60 p-4 text-center"
          >
            <p className="text-sm font-medium text-ink">Chưa có việc nào cần làm hôm nay.</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Giáo viên chưa giao bài và chưa có từ nào tới hạn ôn. Bạn có thể tra một từ mới hoặc
              luyện phát âm cho vui tay.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                data-testid="home-today-empty-dictionary-btn"
                onClick={onOpenDictionary}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Tra một từ mới
              </button>
              <button
                type="button"
                data-testid="home-today-empty-shadowing-btn"
                onClick={onOpenShadowing}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
              >
                <AudioLines className="h-4 w-4" aria-hidden="true" />
                Luyện phát âm
              </button>
            </div>
          </div>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {todayTasks.map((task) => {
              const Icon = task.icon;
              return (
                <li key={task.id}>
                  <button
                    type="button"
                    data-testid={`home-today-${task.id}-btn`}
                    onClick={task.onClick}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left hover:bg-surface-2 cursor-pointer"
                  >
                    <GlassIcon icon={Icon} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{task.label}</span>
                      <span className="block truncate text-xs text-ink-muted">{task.hint}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-sm font-semibold text-primary tabular-nums">
                      {task.count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="practice-heading"
        className="animate-rise-in"
        style={{ '--stagger': 3 } as React.CSSProperties}
      >
        <h3 id="practice-heading" className="mb-3 flex items-center gap-2 text-base font-bold text-ink">
          <Zap className="h-4.5 w-4.5 text-highlight" aria-hidden="true" />
          Công cụ học tập nhanh
        </h3>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: BookOpenCheck,
              title: 'Tra từ',
              body: 'Tra chữ Hán, pinyin, Hán Việt rồi lưu vào bộ từ',
              onClick: onOpenDictionary,
              testId: 'home-dictionary-btn',
            },
            {
              icon: Layers,
              title: 'Ôn flashcard',
              body: 'Lặp lại ngắt quãng, tự chấm nhớ / quên',
              onClick: onOpenFlashcard,
              testId: 'home-flashcard-btn',
            },
            {
              icon: AudioLines,
              title: 'Shadowing',
              body: 'Nghe câu mẫu, bài thơ, video rồi đọc theo',
              onClick: onOpenShadowing,
              testId: 'home-shadowing-btn',
            },
            {
              icon: Puzzle,
              title: 'Luyện tập',
              body: 'Ghép câu và trắc nghiệm nhanh, không tính điểm lớp',
              onClick: onOpenPractice,
              testId: 'home-practice-btn',
            },
            {
              icon: PenTool,
              title: 'Bài tập',
              body: assignedCount > 0
                ? `${assignedCount} câu · ${assignedTitle}`
                : 'Tự tạo đề luyện từ bộ từ của bạn',
              onClick: onOpenHomework,
              testId: 'home-homework-btn',
            },
            {
              icon: Trophy,
              title: 'Bảng xếp hạng',
              body: 'Xem thứ hạng trong lớp',
              onClick: onOpenLeaderboard,
              testId: 'home-leaderboard-btn',
            },
          ].map(({ icon: Icon, title, body, onClick, testId }, index) => (
            <button
              key={title}
              type="button"
              data-testid={testId}
              onClick={onClick}
              className="group lift-on-hover tap-feedback flex cursor-pointer items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left shadow-(--ds-shadow-card) hover:border-border-strong"
            >
              <span
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${TOOL_TINTS[index % TOOL_TINTS.length]}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{body}</span>
              </span>
              <ChevronRight className="hidden w-4 h-4 shrink-0 text-ink-subtle transition-colors group-hover:text-primary sm:block" />
            </button>
          ))}
        </div>
      </section>

      {/* Words to review — uniform cards with Hanzi focal point, Pinyin + Vietnamese secondary */}
      {remainingCount > 0 && (
        <section
          aria-labelledby="review-heading"
          className="animate-rise-in space-y-3.5"
          style={{ '--stagger': 4 } as React.CSSProperties}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 id="review-heading" className="text-base font-semibold text-ink">
                Từ chưa thuộc{' '}
                <span className="text-xs font-normal text-ink-muted tabular-nums">
                  ({filteredUnlearned.length}/{remainingCount} từ)
                </span>
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Bấm vào thẻ từ để xem nhanh Pinyin, nghĩa, ví dụ, luyện đọc thử hoặc mở trong Bài học
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFlashcard}
              className="min-h-9 px-2 text-sm font-medium text-primary hover:underline cursor-pointer shrink-0"
            >
              Ôn tất cả
            </button>
          </div>

          {/* Flat Filter & Quick Search Toolbar (no nested card wrapper) */}
          <div
            data-testid="home-unlearned-toolbar"
            className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0"
          >
            <div className="relative sm:w-60 shrink-0">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="home-unlearned-search-input"
                value={unlearnedSearchQuery}
                onChange={(e) => setUnlearnedSearchQuery(e.target.value)}
                placeholder="Tìm chữ Hán, Pinyin, nghĩa..."
                aria-label="Tìm nhanh trong danh sách từ chưa thuộc"
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface border border-border focus:border-primary focus:outline-none text-sm text-ink placeholder:text-ink-subtle"
              />
              {unlearnedSearchQuery && (
                <button
                  type="button"
                  onClick={() => setUnlearnedSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full grid place-items-center text-ink-subtle hover:text-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className="min-w-0 flex-1 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 pr-6 chip-rail"
              role="group"
              aria-label="Bộ lọc từ chưa thuộc"
              data-testid="home-unlearned-chip-rail"
            >
              {[
                { id: 'all', label: 'Tất cả', testId: 'unlearned-filter-all' },
                { id: 'hard', label: 'Hay quên / Từ khó', testId: 'unlearned-filter-hard' },
                { id: 'new', label: 'Chưa học lần nào', testId: 'unlearned-filter-new' },
                ...posCategories.map((pos) => ({
                  id: `pos:${pos}`,
                  label: pos,
                  testId: `unlearned-filter-pos-${pos}`,
                })),
              ].map((chip) => {
                const active = unlearnedFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    data-testid={chip.testId}
                    onClick={() => setUnlearnedFilter(chip.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 h-9 pl-3 pr-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary text-on-primary border-transparent font-semibold'
                        : 'bg-surface text-ink-muted border-border hover:text-ink hover:bg-surface-2'
                    }`}
                  >
                    {chip.label}
                    <span
                      className={`min-w-6 h-6 px-1.5 rounded-full grid place-items-center text-[11px] font-semibold tabular-nums ${
                        active ? 'bg-on-primary/20 text-on-primary' : 'bg-surface-2 text-ink-muted'
                      }`}
                    >
                      {chipCounts[chip.id] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {displayedUnlearned.length === 0 ? (
            <div
              data-testid="home-unlearned-empty-state"
              className="rounded-2xl bg-surface border border-border p-6 text-center space-y-2"
            >
              <p className="text-sm text-ink-muted">
                Không tìm thấy từ chưa thuộc nào khớp với bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={() => {
                  setUnlearnedSearchQuery('');
                  setUnlearnedFilter('all');
                }}
                className="inline-flex items-center h-9 px-3.5 rounded-xl bg-surface-2 hover:bg-primary-soft text-xs font-medium text-primary transition-colors cursor-pointer"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          ) : (
            <>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted" aria-hidden="true">
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-accent" />Hay quên</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-highlight" />Đang học</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-ink-subtle/60" />Chưa học</span>
            </p>
            <ul className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">
              {displayedUnlearned.map(({ s, i, isHard, isNew }) => {
                const status = isHard
                  ? { dot: 'bg-accent', label: 'Hay quên' }
                  : isNew
                  ? { dot: 'bg-ink-subtle/60', label: 'Chưa học' }
                  : { dot: 'bg-highlight', label: 'Đang học' };
                const pos = normalizePrimaryPartOfSpeech(s.partOfSpeech);
                return (
                  <li
                    key={s.id}
                    className="group relative rounded-2xl liquid-glass-card hover:-translate-y-0.5 transition-transform"
                  >
                    <button
                      type="button"
                      data-testid={`home-unlearned-word-${s.hanzi}`}
                      onClick={() => {
                        setPreviewWord({ slide: s, index: i });
                        speakChinese(s.hanzi);
                      }}
                      title={`${s.hanzi} (${s.pinyin}) — ${s.meaning}`}
                      aria-label={`${s.hanzi}, ${s.pinyin}, ${s.meaning}. ${status.label}. Xem chi tiết`}
                      className="w-full min-h-[132px] flex flex-col text-left p-4 pr-12 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          lang="zh-CN"
                          className="font-hanzi text-[28px] font-semibold text-ink leading-none group-hover:text-primary transition-colors"
                        >
                          {s.hanzi}
                        </span>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${status.dot}`} aria-hidden="true" />
                      </span>
                      <span className="mt-2 block text-sm font-semibold text-primary leading-snug">{s.pinyin}</span>
                      <span className="mt-1 block text-xs text-ink-muted leading-snug line-clamp-2">{s.meaning}</span>
                      {pos && (
                        <span className="mt-auto pt-2">
                          <span className="inline-block px-1.5 py-0.5 rounded-md bg-surface-2 text-[10px] font-medium text-ink-muted">
                            {pos}
                          </span>
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid={`home-unlearned-speak-${s.hanzi}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        speakChinese(s.hanzi);
                      }}
                      aria-label={`Nghe phát âm ${s.hanzi}`}
                      title={`Nghe phát âm ${s.hanzi}`}
                      className="absolute top-2 right-2 w-10 h-10 rounded-full grid place-items-center cursor-pointer active:scale-90 transition"
                    >
                      <GlassIcon icon={Volume2} size="sm" />
                    </button>
                  </li>
                );
              })}
            </ul>
            </>
          )}
        </section>
      )}

      {isTeacher && (
        <section
          aria-labelledby="teach-heading"
          className="animate-rise-in"
          style={{ '--stagger': 5 } as React.CSSProperties}
        >
          <h3 id="teach-heading" className="text-base font-semibold text-ink mb-3">
            Giảng dạy
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onOpenLessonBuilder}
              className="text-left flex items-center gap-3.5 rounded-2xl bg-surface border border-border hover:border-border-strong p-4 transition-colors cursor-pointer"
            >
              <GlassIcon icon={Presentation} size="md" tone="ink" />
              <span>
                <span className="block text-sm font-semibold text-ink">Soạn bài giảng</span>
                <span className="block text-xs text-ink-muted mt-0.5">Thêm từ, sắp xếp slide, trình chiếu</span>
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenClassroom}
              className="text-left flex items-center gap-3.5 rounded-2xl bg-surface border border-border hover:border-border-strong p-4 transition-colors cursor-pointer"
            >
              <GlassIcon icon={GraduationCap} size="md" tone="ink" />
              <span>
                <span className="block text-sm font-semibold text-ink">Quản lý lớp</span>
                <span className="block text-xs text-ink-muted mt-0.5">
                  {classroomStudentCount} học viên · giao bài, chấm điểm
                </span>
              </span>
            </button>
          </div>
        </section>
      )}

      {/* Quick Word Detail Popup for "Từ chưa thuộc" */}
      <Dialog
        isOpen={Boolean(activePreviewSlide && previewWord)}
        onClose={() => setPreviewWord(null)}
        title={activePreviewSlide ? `Chi tiết từ vựng ${activePreviewSlide.hanzi}` : 'Chi tiết từ vựng'}
        maxWidthClass="max-w-lg"
        testId="home-word-detail-dialog"
      >
        {activePreviewSlide && previewWord && (
          <div className="rounded-3xl bg-surface border border-border shadow-xl p-5 sm:p-6 space-y-4 text-ink">
            <div className="flex items-start justify-between gap-3">
              <div className="text-xs text-ink-subtle">
                Từ số {previewWord.index + 1}/{slides.length} · {activePreviewSlide.hskLevel}
                {activePreviewSlide.partOfSpeech ? ` · ${activePreviewSlide.partOfSpeech}` : ''}
              </div>
              <button
                type="button"
                onClick={() => setPreviewWord(null)}
                aria-label="Đóng cửa sổ chi tiết từ"
                className="w-9 h-9 rounded-full grid place-items-center text-ink-muted hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={() => speakChinese(activePreviewSlide.hanzi)}
                className="shrink-0 self-start flex items-center gap-1.5 cursor-pointer"
              >
                {Array.from(activePreviewSlide.hanzi)
                  .slice(0, 4)
                  .map((ch, idx, arr) => {
                    const size = arr.length === 1 ? 84 : arr.length === 2 ? 72 : 56;
                    return (
                      <span
                        key={`${ch}-${idx}`}
                        className="relative inline-block shrink-0"
                        style={{ width: size, height: size }}
                      >
                        <MiZiGeBackdrop />
                        <span
                          className="absolute inset-0 grid place-items-center font-hanzi leading-none text-ink"
                          style={{ fontSize: Math.round(size * 0.68) }}
                        >
                          {ch}
                        </span>
                      </span>
                    );
                  })}
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span
                    className="text-2xl font-semibold text-primary"
                    data-testid="home-word-detail-pinyin"
                  >
                    {activePreviewSlide.pinyin}
                  </span>
                  {activePreviewSlide.hanViet && (
                    <span className="text-sm text-ink-subtle">
                      Hán Việt: {activePreviewSlide.hanViet}
                    </span>
                  )}
                </div>
                <p
                  className="text-lg font-semibold text-ink"
                  data-testid="home-word-detail-meaning"
                >
                  {activePreviewSlide.meaning}
                </p>
                {activePreviewSlide.usageNote && (
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {activePreviewSlide.usageNote}
                  </p>
                )}
              </div>
            </div>

            {activePreviewSlide.exampleHanzi && (
              <div className="pt-3 border-t border-border space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-subtle">Câu ví dụ</span>
                  <button
                    type="button"
                    onClick={() => speakChinese(activePreviewSlide.exampleHanzi)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe câu
                  </button>
                </div>
                <p className="font-hanzi text-base sm:text-lg text-ink">
                  {activePreviewSlide.exampleHanzi}
                </p>
                {activePreviewSlide.examplePinyin && (
                  <p className="text-xs text-primary">{activePreviewSlide.examplePinyin}</p>
                )}
                {activePreviewSlide.exampleMeaning && (
                  <p className="text-sm text-ink-muted">{activePreviewSlide.exampleMeaning}</p>
                )}
              </div>
            )}

            {/* Speech Recognition Pronunciation Result inside Popup */}
            <PronunciationResultBanner
              result={popupPronunciation.result}
              error={popupPronunciation.error}
              targetHanzi={activePreviewSlide.hanzi}
              onRetry={popupPronunciation.startOrStopPractice}
              onClose={popupPronunciation.clearResult}
              testId="popup-pronunciation-result"
            />

            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="home-word-detail-open-lesson-btn"
                  onClick={() => {
                    const targetIdx = previewWord.index;
                    recordDailyWordReview(activePreviewSlide.id, slides);
                    setPreviewWord(null);
                    onPickSlide(targetIdx);
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Mở trong Bài học</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetSlide = activePreviewSlide;
                    recordDailyWordReview(activePreviewSlide.id, slides);
                    setPreviewWord(null);
                    onPracticeWriting(targetSlide);
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-border-strong bg-surface hover:bg-surface-2 text-ink text-sm font-medium transition-colors cursor-pointer"
                >
                  <PenLine className="w-4 h-4" />
                  <span>Luyện viết</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => speakChinese(activePreviewSlide.hanzi)}
                  aria-label={`Phát âm ${activePreviewSlide.hanzi}`}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border bg-surface hover:bg-surface-2 text-ink text-sm font-medium transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-primary" />
                  <span>Phát âm</span>
                </button>
                <PronunciationPracticeButton
                  isRecording={popupPronunciation.isRecording}
                  onClick={() => popupPronunciation.startOrStopPractice()}
                  testId="popup-pronounce-practice-btn"
                />
                {onToggleLearned && (
                  <button
                    type="button"
                    data-testid="home-word-detail-toggle-learned-btn"
                    onClick={() => {
                      recordDailyWordReview(activePreviewSlide.id, slides);
                      onToggleLearned(activePreviewSlide.id);
                      setPreviewWord(null);
                    }}
                    className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border bg-surface hover:bg-surface-2 text-ink text-sm font-medium transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-success" />
                    <span>{activePreviewSlide.learned ? 'Bỏ đánh dấu' : 'Đã thuộc'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
