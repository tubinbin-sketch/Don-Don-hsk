import { useNavigate } from 'react-router-dom';
import { studyChoice } from './home/studyChoice';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChartNoAxesColumn, ChevronDown, ChevronRight, ClipboardList, LogIn, Trophy, Users } from 'lucide-react';
import { PicturePreview } from './home/PicturePreview';
import { useSectionAnchor } from '../hooks/useSectionAnchor';
import './home/overview.css';
import { VocabSlide } from '../data/chineseData';
import { UserProfile } from './AuthModal';
import { pickDashboardMood } from './brand/pandaMood';
import { useJourney, writeJourney } from '../utils/journeyStore';
import { computeAchievements } from '../utils/achievements';
import { DayPlan } from './home/DayPlan';
import { PersonalPlan } from './home/PersonalPlan';
import { AchievementShelf } from './home/AchievementShelf';
import { StudyCalendar } from './home/StudyCalendar';
import { WelcomeCenter } from './home/WelcomeCenter';
import { LearningPathCard } from './home/LearningPathCard';
import { SmartReviewCard } from './home/SmartReviewCard';
import { StudyWeek, TodayPlanCard, StudyShortcuts, CityPreview } from './home/TodayPlanCard';
import { DailyTipCard } from './home/DailyTipCard';
import { StreakMilestoneCard } from './home/StreakMilestoneCard';
import { buildLearningPath, findNextUnlearned } from '../utils/dashboardSummary';
import { MobileDictSearch } from './home/MobileDictSearch';
import { DEFAULT_LEARNING_PROFILE, loadUserLearningProfile } from '../utils/learningRecommendationEngine';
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

import { resumeStep, steps } from '../utils/guidedStudy';

import { dueCardsByLevel } from '../utils/examPreparation';
import { dailyRunKey, dailyStages, readRun, runActivities, sessionReview } from '../utils/dailyRun';
import { readTutorProgress, tutorKey, tutorUpdated } from '../utils/tutorProgress';
import { soundReview } from '../utils/soundReview';

const PictureStudy = React.lazy(() => import('./home/PictureStudy'));
const ExamPlan = React.lazy(() => import('./home/ExamPlan'));
const DailySession = React.lazy(() => import('./home/DailySession'));
const DialogueStudio = React.lazy(() => import('./home/DialogueLesson'));
const PersonalTutor = React.lazy(() => import('./tutor/PersonalTutor'));

interface HomeDashboardProps {
  userProfile: UserProfile;
  slides: VocabSlide[];
  onAddSlides?: (slides: VocabSlide[]) => void;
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
  onPickSlide: (index: number, guided?: boolean) => void;
  /** Not signed in to a class: show "Tự học cá nhân" and allow a quick rename. */
  isSelfStudy?: boolean;
  /** Đã đăng nhập tài khoản (email, Google hoặc lớp học): chào theo tên. */
  isSignedIn?: boolean;
  onRenameSelf?: (name: string) => void;
  onJoinClass?: () => void;
}

/** Lời chào theo buổi, tiếng Việt và tiếng Trung. */
function greetingForNow(): { vi: string; zh: string; pinyin: string } {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return { vi: 'Chào buổi sáng', zh: '早上好', pinyin: 'zǎoshang hǎo' };
  if (h >= 11 && h < 14) return { vi: 'Chào buổi trưa', zh: '中午好', pinyin: 'zhōngwǔ hǎo' };
  if (h >= 14 && h < 18) return { vi: 'Chào buổi chiều', zh: '下午好', pinyin: 'xiàwǔ hǎo' };
  return { vi: 'Chào buổi tối', zh: '晚上好', pinyin: 'wǎnshang hǎo' };
}

/** Signed-in learners are greeted by their given name (last word in Vietnamese). */
function displayGreetingName(full: string, isSelfStudy: boolean): string {
  const clean = full.replace(/\s*\(.*?\)\s*/g, '').trim();
  if (!clean) return DEFAULT_SELF_STUDY_NAME;
  if (isSelfStudy) return clean;
  const parts = clean.split(/\s+/);
  return parts[parts.length - 1] || clean;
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
  onAddSlides,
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
}: HomeDashboardProps) {
  const greetingName = displayGreetingName(userProfile.name, isSelfStudy);
  const greeting = greetingForNow();
  const latestAssignment = useAppStoreSelector((st) => st.latestAssignment);
  const activeAssignment = useMemo(
    () => latestAssignment || getStoredAssignment(),
    [latestAssignment]
  );
  const hasRealAssignment = hasAssignmentQuestions(activeAssignment);
  const assignedCount = countAssignmentQuestions(activeAssignment);
  const assignedTitle = activeAssignment.sessionTitle || 'Bài tập được giao';
  const assignmentSubmitted = hasRealAssignment && isAssignmentSubmitted(activeAssignment.id);

  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const section = params.get('muc');
  const view = params.has('tranh') ? 'pictures'
    : section === 'buoi-hoc' ? 'daily' : section === 'hoi-thoai' ? 'dialogue'
    : section === 'gia-su' ? 'tutor' : section === 'tien-do' ? 'progress' : 'today';
  const previousView = React.useRef(view);
  useSectionAnchor('meo-hoc', view === 'pictures');
  // These views share a route. Changing cards inside the reader must not reset scroll.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (previousView.current !== view) {
      document.getElementById('studio')?.focus({ preventScroll: true });
      previousView.current = view;
    }
  }, [view]);
  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides)
  );

  const [dailyProgress, setDailyProgress] = useState<DailyStudyProgress>(() =>
    getDailyStudyProgress(slides)
  );

  useEffect(() => {
    setSrsRecords(loadStoredSrsRecords(slides));
  }, [slides, userProfile.studentCode, userProfile.name]);

  useEffect(() => {
    const syncSrs = () =>
      setSrsRecords(loadStoredSrsRecords(slides));
    const syncDaily = () => setDailyProgress(getDailyStudyProgress(slides));
    syncDaily();
    const refreshDay = () => {
      if (getLocalDayKey() !== dailyProgress.todayDate) syncDaily();
    };
    const refreshStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === dailyRunKey() || e.key === tutorKey() || e.key.includes('daily_study_progress')) syncDaily();
    };
    const timer = window.setInterval(refreshDay, 60_000);
    window.addEventListener('focus', refreshDay);
    window.addEventListener('storage', refreshStorage);
    window.addEventListener(tutorUpdated, syncDaily);
    window.addEventListener('hanu_srs_updated', syncSrs);
    window.addEventListener('hanu_daily_progress_updated', syncDaily);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshDay);
      window.removeEventListener('storage', refreshStorage);
      window.removeEventListener(tutorUpdated, syncDaily);
      window.removeEventListener('hanu_srs_updated', syncSrs);
      window.removeEventListener('hanu_daily_progress_updated', syncDaily);
    };
  }, [slides, userProfile.uid, userProfile.studentCode, dailyProgress.todayDate]);

  // Hồ sơ học (giờ nhắc giữ chuỗi, mục tiêu phút) do người học chọn trong Cài đặt;
  // đổi ở tab khác cũng cập nhật.
  const [learningProfile, setLearningProfile] = useState(() => loadUserLearningProfile());
  const streakReminderHour = learningProfile.streakReminderHour;
  useEffect(() => {
    const sync = () => setLearningProfile(loadUserLearningProfile());
    sync();
    window.addEventListener('dondon_learning_profile_updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('dondon_learning_profile_updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [userProfile.uid, userProfile.studentCode]);

  // Phút học thật hôm nay (đo bởi StudyTimeTracker, không ước lượng).
  const [minutesToday, setMinutesToday] = useState(() => studyMinutesToday());
  useEffect(() => {
    const sync = () => setMinutesToday(studyMinutesToday());
    sync();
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
  }, [userProfile.uid, userProfile.studentCode, dailyProgress.todayDate]);

  const currentIndex = slides[activeSlideIndex] ? activeSlideIndex : 0;
  const current = slides[currentIndex];

  const learnedCount = slides.filter((s) => s.learned).length;
  const mistakeList = useMemo(() => getMistakeNotebookList(srsRecords), [srsRecords]);
  const reviewedRecordCount = useMemo(
    () => Object.values(srsRecords).filter((r) => r.reviewCount > 0).length,
    [srsRecords]
  );
  const learningPath = useMemo(() => buildLearningPath(slides), [slides]);
  const firstLesson = currentIndex === 0 && learnedCount === 0 && dailyProgress.reviewedCountToday === 0;
  const nextLesson = useMemo(() => findNextUnlearned(slides, activeSlideIndex), [slides, activeSlideIndex]);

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

  const achievementStats = {
    streakDays: streakDaysCount,
    learnedWords: learnedCount,
    reviewedToday: dailyProgress.reviewedCountToday,
    dailyGoal: dailyProgress.dailyGoal,
    questsDone: completedQuestsCount,
    questsTotal: questItems.length,
  };

  const journey = useJourney();
  const earned = computeAchievements(achievementStats).filter(m => m.unlocked).map(m => m.id);
  useEffect(() => {
    if (earned.some(id => !journey.medals.includes(id))) writeJourney({ medals: earned });
  }, [journey, earned.join(',')]);

  const resume = current && !current.learned
    ? { slide: current, index: currentIndex }
    : nextLesson;
  const back = (
    <Link to="/" replace className="overview-back" data-testid="home-back">
      <ArrowLeft size={18} aria-hidden="true"/> Về tổng quan
    </Link>
  );

  const tutorHistory = readTutorProgress();
  const preferredLevel = tutorHistory.selected?.level ?? journey.plan?.level;
  const level = preferredLevel ?? (learningProfile.updatedAt === DEFAULT_LEARNING_PROFILE.updatedAt
    ? learningPath.currentLevel : null) ?? learningProfile.targetHskLevel;
  if (view === 'daily' || view === 'dialogue') {
    return <div className="overview overview-secondary" data-testid="home-dashboard">
      {back}
      <React.Suspense fallback={<p role="status">Đang chuẩn bị buổi học…</p>}>
        {view === 'daily'
          ? <DailySession key={dailyRunKey() + dailyProgress.todayDate + (tutorHistory.clearedAt ?? '')} level={level} slides={slides} records={srsRecords}/>
          : <DialogueStudio key={tutorKey()} level={level}/>}
      </React.Suspense>
    </div>;
  }

  if (view === 'tutor') {
    return (
      <div className="overview overview-secondary" data-testid="home-dashboard">
        {back}
        <React.Suspense fallback={<p role="status">Đang chuẩn bị bài ôn…</p>}>
          <PersonalTutor key={tutorKey()} quick={params.get('on') === 'nghe'} slides={slides} records={srsRecords}
            level={level}
            focus={journey.plan?.focus ?? learningProfile.focusSkills[0] ?? 'vocabulary'} />
        </React.Suspense>
      </div>
    );
  }

  if (view === 'pictures') {
    return (
      <div className="overview overview-secondary" data-testid="home-dashboard">
        <React.Suspense fallback={<p role="status">Đang mở tranh…</p>}>
          <PictureStudy back={back} slides={slides} onAddSlides={onAddSlides} />
        </React.Suspense>
        <details className="overview-more" id="meo-hoc">
          <summary>Chữ Hán và mẹo học hôm nay <ChevronDown size={18} aria-hidden="true" /></summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <DailyHanziCard />
            <DailyTipCard />
          </div>
        </details>
      </div>
    );
  }

  if (view === 'progress') {
    return (
      <div className="overview overview-secondary" data-testid="home-dashboard">
        {back}
        <div className="overview-heading">
          <h1>Tiến độ học tập</h1>
          <p>{dailyQuests.totalXp} XP tích lũy</p>
        </div>
        <PersonalPlan due={effectiveDueReviewCount} />
        <React.Suspense fallback={null}>
          <ExamPlan key={tutorKey()} today={dailyProgress.todayDate} level={level} dueByLevel={dueCardsByLevel(slides, srsRecords)}/>
        </React.Suspense>
        <div className="grid grid-cols-1 gap-4 *:min-w-0 lg:grid-cols-2" data-testid="home-progress-card">
          <LearningPathCard path={learningPath} next={resume} onPickSlide={onPickSlide} onOpenDictionary={onOpenDictionary}/>
          <SmartReviewCard dueCount={effectiveDueReviewCount} mistakes={mistakeList}
            reviewedRecords={reviewedRecordCount} onReview={onOpenFlashcard} />
          <StudyWeek activeDates={dailyProgress.activeDates} weeklyGoal={learningProfile.weeklyGoalDays}/>
          <div className="min-w-0 lg:col-span-2">
            <HskMasteryHeatmap
              slides={slides}
              studentId={userProfile.studentCode || userProfile.name}
              srsRecords={srsRecords}
              onPracticeWriting={onPracticeWriting}
              onOpenFlashcard={onOpenFlashcard}
              onPickSlide={onPickSlide}
            />
          </div>
          <StudyCalendar
            activeDates={dailyProgress.activeDates}
            frozenDates={dailyProgress.frozenDates}
            todayKey={dailyProgress.todayDate}
            footer={<StreakMilestoneCard streakDays={streakDaysCount} embedded />}
          />
          <AchievementShelf
            stats={achievementStats}
            studiedToday={(dailyProgress.activeDates ?? []).includes(dailyProgress.todayDate)}
            reminderHour={streakReminderHour}
            freezeCards={dailyProgress.freezeCards}
            onAction={a => a.id === 'daily-goal' ? onOpenFlashcard() : onContinueLesson()}
          />
        </div>
      </div>
    );
  }

  const pending = resumeStep(slides);
  const lesson = pending ? { slide: slides[pending.index], index: pending.index } : resume || (current ? { slide: current, index: currentIndex } : null);
  const run = readRun(slides, dailyProgress.todayDate);
  const stage = run ? runActivities(run) : null;
  const recap = run && !stage?.task ? sessionReview(run) : null;
  const paused = !!(stage?.task && run?.results.length);
  const dueSounds = soundReview(tutorHistory.sounds, dailyProgress.todayDate).due.length;
  const minutes = params.get('phut');
  const choice = lesson && studyChoice(minutes, run?.level ?? level, effectiveDueReviewCount, !!recap);
  const openDaily = () => setParams({ muc: 'buoi-hoc' });
  // A paused 15-minute session has a single resume button. A separate word
  // exercise remains accessible on the "Từ đang học" card below.
  const primaryAction = paused && stage && run
    ? { label: 'Học tiếp hôm nay', onClick: openDaily,
        // Both the second question and its feedback still belong to stage four.
        progress: stage.index + (stage.task?.type === 'speak' && run.turns?.length ? .5 : stage.cursor / stage.count),
        description: dailyStages[stage.index].title
          + (stage.count > 1 ? ' · Câu ' + (stage.cursor + 1) + '/' + stage.count
            : stage.task?.type === 'speak' && run.turns?.length ? ' · Lượt 2/2' : '') }
    : !recap && pending && lesson
    ? { label: 'Học tiếp hôm nay', onClick: () => onPickSlide(lesson.index, true),
        description: 'Tiếp tục bước ' + (pending.step + 1) + '/5 · ' + steps[pending.step] + ' với từ ' + lesson.slide.hanzi + '.' }
    : !lesson
    ? { label: 'Thêm từ mới', onClick: onOpenDictionary, description: 'Chọn từ đầu tiên để bắt đầu buổi học.' }
    : recap
    ? { label: 'Xem kết quả', progress: 5, onClick: openDaily,
        description: (recap.total ? 'Đúng ' + recap.correct + '/' + recap.total + ' câu. ' : '') +
          (recap.pending.length ? 'Còn ' + recap.pending.length + ' mục cần ôn.'
            : recap.items.length ? 'Bạn đã sửa hết lỗi!' : 'Đã hoàn thành buổi học.') }
    : { label: firstLesson ? 'Bắt đầu học' : 'Học tiếp hôm nay', minutes: 15,
        description: dueSounds ? 'Ôn lại ' + Math.min(dueSounds, 3) + ' âm bạn từng nhầm, rồi học từ mới.'
          : effectiveDueReviewCount ? 'Có ' + effectiveDueReviewCount + ' từ đến hạn ôn. Cùng ôn lại nhé!'
          : 'Cùng Don Don luyện nghe, nói và viết chữ Hán.',
        onClick: openDaily };

  return (
    <div className="overview" data-testid="home-dashboard">
      <MobileDictSearch includeTeacher={userProfile.role === 'teacher'} />
      {params.get('muc') === 'ke-hoach' && <DayPlan goal={learningProfile.dailyGoalMinutes} minutes={minutesToday}
        level={level}
        focus={journey.plan?.focus ?? learningProfile.focusSkills[0] ?? 'vocabulary'}
        due={effectiveDueReviewCount} close={() => setParams({}, { replace:true })}/>}
      <WelcomeCenter
        openPlan={() => setParams({ muc:'ke-hoach' }, { replace:true })}
        primaryAction={choice ? { ...choice, onClick: () => navigate(choice.path) } : primaryAction}
        durationPicker={lesson && <select className="study-duration" aria-label="Thời lượng buổi học"
          value={choice ? minutes! : '15'} onChange={event => {
            const next = new URLSearchParams(params);
            if (event.target.value === '15') next.delete('phut');
            else next.set('phut', event.target.value);
            setParams(next, { replace: true, preventScrollReset: true });
          }}>
          <option value="5">5 phút</option>
          <option value="15">{recap ? 'Kết quả' : pending && !paused ? 'Bài dở' : '15 phút'}</option>
          <option value="30">30 phút</option>
        </select>}
        activeDates={dailyProgress.activeDates}
        today={dailyProgress.todayDate}
        practiceWord={lesson ? () => onPickSlide(lesson.index, true) : undefined}
        shortcuts={<StudyShortcuts dueCount={effectiveDueReviewCount} hasMistakes={mistakeList.length > 0}/>}
        stepIndex={pending?.step ?? (resume ? 0 : undefined)}
        greeting={greeting}
        name={isSignedIn || userProfile.name !== DEFAULT_SELF_STUDY_NAME ? greetingName : ''}
        onRename={isSelfStudy ? onRenameSelf : undefined}
        mood={pandaMood}
        lesson={lesson ? { slide: lesson.slide, position: lesson.index + 1, total: slides.length } : undefined}
        currentLevel={learningPath.currentLevel}
        streakDays={streakDaysCount}
        freezeCards={dailyProgress.freezeCards}
        reviewedToday={dailyProgress.reviewedCountToday}
        dailyGoal={dailyProgress.dailyGoal}
        onSelectGoal={handleSelectDailyGoal}
        minutesToday={minutesToday}
        goalMinutes={learningProfile.dailyGoalMinutes}
        progressLink={
          <Link to="/?muc=tien-do" className="overview-progress" data-testid="home-progress-link" aria-label="Tiến độ học tập" title="Tiến độ học tập">
            <ChartNoAxesColumn size={16} aria-hidden="true"/> <span>Tiến độ</span> <ChevronRight size={14} aria-hidden="true"/>
          </Link>
        }
      >
        {hasRealAssignment && (
          <section data-testid="home-assignment-overview" className="overview-assignment" aria-label="Bài tập được giao">
            <button type="button" onClick={onOpenHomework} data-testid="home-homework-btn">
              <ClipboardList size={21}/>
              <span>
                <strong>{assignedTitle}</strong>
                <small>{activeAssignment.teacherName && activeAssignment.teacherName + ' · '}{assignedCount} câu · {assignmentSubmitted
                  ? 'Đã nộp' : activeAssignment.dueDate ? 'Hạn ' + formatDueDateVi(activeAssignment.dueDate) : 'Chưa nộp'}</small>
              </span>
              <span>{assignmentSubmitted ? 'Xem kết quả' : 'Làm bài'}</span><ChevronRight size={17}/>
            </button>
          </section>
        )}

        <TodayPlanCard extra={paused || !!recap} quests={questItems} xp={dailyQuests.xpEarnedToday} dueCount={effectiveDueReviewCount}
          onOpen={id => {
            if (id === 'flashcard_10') onOpenFlashcard();
            else if (id === 'writing_3') lesson ? onPracticeWriting(lesson.slide) : onContinueLesson();
            else onOpenShadowing();
          }}
        />
      </WelcomeCenter>
      <div className="overview-today" data-testid="home-today-zone">
        <PicturePreview />
        <CityPreview level={level}/>
      </div>
      <nav className="overview-links" aria-label="Lớp học và giới thiệu">
        {!isSelfStudy && <button type="button" onClick={onOpenLeaderboard}><Trophy size={17}/>Xếp hạng</button>}
        {isSelfStudy && onJoinClass && <button type="button" onClick={onJoinClass} data-testid="home-join-class-btn">
          <LogIn size={17}/>Tham gia lớp
        </button>}
        {!isSelfStudy && <span><Users size={17}/>Lớp {userProfile.classCode || 'của bạn'}
          {classroomStudentCount > 0 && ' · ' + classroomStudentCount + ' học viên'}
        </span>}
        <Link to="/gioi-thieu">Giới thiệu</Link>
      </nav>
    </div>
  );
}
