import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ChartNoAxesColumn, ChevronRight, ClipboardList, LogIn, Search, Trophy, Users, Volume2 } from 'lucide-react';
import { dailyPictureIndex, PICTURE_WORDS } from '../data/pictureWords';
import { speakChinese } from '../utils/speech';
import { ProgressiveImage } from './ProgressiveImage';
import './home/overview.css';
import { VocabSlide } from '../data/chineseData';
import { UserProfile } from './AuthModal';
import { pickDashboardMood } from './brand/pandaMood';
import { useJourney, writeJourney } from '../utils/journeyStore';
import { computeAchievements } from '../utils/achievements';
import { PersonalPlan } from './home/PersonalPlan';
import { AchievementShelf } from './home/AchievementShelf';
import { StudyCalendar } from './home/StudyCalendar';
import { WelcomeCenter } from './home/WelcomeCenter';
import { LearningPathCard } from './home/LearningPathCard';
import { SmartReviewCard } from './home/SmartReviewCard';
import { PictureWordCard } from './home/PictureWordCard';
import { StudyWeek, TodayPlanCard } from './home/TodayPlanCard';
import { DailyTipCard } from './home/DailyTipCard';
import { StreakMilestoneCard } from './home/StreakMilestoneCard';
import { buildLearningPath, findNextUnlearned } from '../utils/dashboardSummary';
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
  const greeting = useMemo(() => greetingForNow(), []);
  const latestAssignment = useAppStoreSelector((st) => st.latestAssignment);
  const activeAssignment = useMemo(
    () => latestAssignment || getStoredAssignment(),
    [latestAssignment]
  );
  const hasRealAssignment = hasAssignmentQuestions(activeAssignment);
  const assignedCount = countAssignmentQuestions(activeAssignment);
  const assignedTitle = activeAssignment.sessionTitle || 'Bài tập được giao';
  const assignmentSubmitted = hasRealAssignment && isAssignmentSubmitted(activeAssignment.id);

  const [params] = useSearchParams();
  const view = params.has('tranh') ? 'pictures' : params.get('muc') === 'tien-do' ? 'progress' : 'today';
  const previousView = React.useRef(view);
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

  if (view === 'pictures') {
    return (
      <div className="overview overview-secondary" data-testid="home-dashboard">
        {back}
        <div id="home-pictures">
          <PictureWordCard wide slides={slides} onAddSlides={onAddSlides} />
        </div>
        <details className="overview-more">
          <summary>Chữ Hán và mẹo học hôm nay</summary>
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
        <div className="grid gap-4 lg:grid-cols-2" data-testid="home-progress-card">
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

  const word = PICTURE_WORDS[dailyPictureIndex()];
  const picturePath = '/?tranh=' + encodeURIComponent(word.word);
  const pending = resumeStep(slides);
  const lesson = pending ? { slide: slides[pending.index], index: pending.index } : resume || (current ? { slide: current, index: currentIndex } : null);
  const primaryAction = !lesson ? { label: 'Thêm từ mới', onClick: onOpenDictionary }
    : !resume && !pending ? { label: 'Ôn lại bộ từ', onClick: onOpenFlashcard }
    : { label: firstLesson && !pending ? 'Bắt đầu học' : 'Học tiếp', onClick: () => onPickSlide(lesson.index, true) };

  return (
    <div className="overview" data-testid="home-dashboard">
      <WelcomeCenter
        primaryAction={primaryAction}
        stepLabel={pending ? 'Bước ' + (pending.step + 1) + '/5 · ' + steps[pending.step] : resume ? '5 bước luyện từ' : undefined}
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
          <Link to="/?muc=tien-do" className="overview-progress" data-testid="home-progress-link">
            <ChartNoAxesColumn size={18} aria-hidden="true"/> Tiến độ <ChevronRight size={15} aria-hidden="true"/>
          </Link>
        }
      />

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

      <MobileDictSearch />
      <div className="overview-today" data-testid="home-today-zone">
        <TodayPlanCard quests={questItems} xp={dailyQuests.xpEarnedToday} dueCount={effectiveDueReviewCount}
          onOpen={id => {
            if (id === 'flashcard_10') onOpenFlashcard();
            else if (id === 'writing_3') lesson ? onPracticeWriting(lesson.slide) : onContinueLesson();
            else onOpenShadowing();
          }}
        />
        <section className="overview-picture" aria-labelledby="overview-picture-heading">
          <header>
            <h2 id="overview-picture-heading">Học qua tranh</h2>
            <Link to={picturePath} data-testid="home-picture-link">Xem bộ tranh <ArrowRight size={16}/></Link>
          </header>
          <div className="overview-postcard">
            <Link to={picturePath} aria-label={'Mở thẻ tranh ' + word.word}>
              <ProgressiveImage src={word.image} alt={word.alt} width="800" height="500" />
            </Link>
            <div>
              <div className="overview-reading">
                <span lang="zh-Hans" className="font-hanzi">{word.word}</span>
                <button type="button" onClick={() => speakChinese(word.word)} aria-label={'Nghe phát âm ' + word.word}>
                  <Volume2 size={18}/>
                </button>
              </div>
              <p lang="zh-Latn-pinyin">{word.pinyin}</p>
              <p>{word.meaning}</p>
            </div>
          </div>
        </section>
      </div>
      <nav className="overview-links" aria-label="Công cụ học tập">
        <button type="button" className="overview-dictionary" onClick={onOpenDictionary}><Search size={17}/>Từ điển</button>
        <Link to="/doc"><BookOpen size={17}/>Phòng đọc</Link>
        {!hasRealAssignment && <button type="button" onClick={onOpenHomework}><ClipboardList size={17}/>Bài tập</button>}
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
