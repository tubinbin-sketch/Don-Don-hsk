/**
 * Trang chủ tối giản: một việc chính (Học tiếp), ba con số cần biết hôm nay
 * và lối tắt tới các phần còn lại. Bản đồ tiến độ HSK để gấp gọn bên dưới.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookOpenCheck,
  ClipboardList,
  GraduationCap,
  Layers,
  Pencil,
  Presentation,
  Puzzle,
  Volume2,
} from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import { UserProfile } from './AuthModal';
import { speakChinese } from '../utils/speech';
import { DEFAULT_SELF_STUDY_NAME, isAssignmentSubmitted } from '../utils/storageService';
import { useAppStoreSelector } from '../context/AppStoreContext';
import {
  countAssignmentQuestions,
  getStoredAssignment,
  hasAssignmentQuestions,
} from '../utils/assignmentParser';
import {
  countDueReviewWords,
  DailyStudyProgress,
  getDailyStudyProgress,
  loadStoredSrsRecords,
  SrsWordRecord,
} from '../utils/hskStudyHelpers';
import { HskMasteryHeatmap } from './HskMasteryHeatmap';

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
  isSelfStudy?: boolean;
  isSignedIn?: boolean;
  onRenameSelf?: (name: string) => void;
  onJoinClass?: () => void;
  onNavigatePath?: (path: string) => void;
}

function greetingForNow(): string {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return 'Chào buổi sáng';
  if (h >= 11 && h < 14) return 'Chào buổi trưa';
  if (h >= 14 && h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function greetingName(full: string, isSelfStudy: boolean): string {
  const clean = full.replace(/\s*\(.*?\)\s*/g, '').trim();
  if (!clean) return DEFAULT_SELF_STUDY_NAME;
  if (isSelfStudy) return clean;
  const parts = clean.split(/\s+/);
  return parts[parts.length - 1] || clean;
}

function StatTile({
  label,
  value,
  hint,
  onClick,
  highlight,
  testId,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  onClick: () => void;
  highlight?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="group flex min-w-0 flex-col items-start gap-1 rounded-2xl border border-border bg-surface p-3 sm:p-4 text-left cursor-pointer transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span className="text-xs sm:text-sm text-ink-muted truncate max-w-full">{label}</span>
      <span className={`text-xl sm:text-2xl font-bold tabular-nums truncate max-w-full ${highlight ? 'text-primary' : 'text-ink'}`}>{value}</span>
      <span className="hidden sm:block text-xs text-ink-subtle truncate max-w-full">{hint}</span>
    </button>
  );
}

function ShortcutButton({
  icon: Icon,
  label,
  onClick,
  testId,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
  label: string;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="flex items-center gap-3 rounded-xl px-3 min-h-12 text-sm font-medium text-ink cursor-pointer hover:bg-surface-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Icon className="h-5 w-5 text-ink-muted shrink-0" aria-hidden="true" />
      <span className="flex-1 text-left">{label}</span>
      <ArrowRight className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
    </button>
  );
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
  onOpenShadowing,
  onOpenDictionary,
  onOpenLessonBuilder,
  onOpenClassroom,
  onPickSlide,
  isSelfStudy = false,
  isSignedIn = false,
  onRenameSelf,
  onJoinClass,
  onNavigatePath,
}: HomeDashboardProps) {
  const studentId = userProfile.studentCode || userProfile.name;
  const isTeacher = userProfile.role === 'teacher';

  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides, studentId)
  );
  const [daily, setDaily] = useState<DailyStudyProgress>(() => getDailyStudyProgress(slides));

  useEffect(() => {
    const syncSrs = () => setSrsRecords(loadStoredSrsRecords(slides, studentId));
    const syncDaily = () => setDaily(getDailyStudyProgress(slides));
    syncSrs();
    window.addEventListener('hanu_srs_updated', syncSrs);
    window.addEventListener('hanu_daily_progress_updated', syncDaily);
    return () => {
      window.removeEventListener('hanu_srs_updated', syncSrs);
      window.removeEventListener('hanu_daily_progress_updated', syncDaily);
    };
  }, [slides, studentId]);

  const dueCount = dueReviewCount ?? countDueReviewWords(slides, srsRecords);

  const latestAssignment = useAppStoreSelector((st) => st.latestAssignment);
  const assignment = useMemo(() => latestAssignment || getStoredAssignment(), [latestAssignment]);
  const hasAssignment = hasAssignmentQuestions(assignment);
  const assignmentDone = hasAssignment && isAssignmentSubmitted(assignment.id);

  const current = slides[activeSlideIndex] || slides[0];
  const learnedCount = slides.filter((s) => s.learned).length;

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userProfile.name);
  const name = greetingName(userProfile.name, isSelfStudy);

  return (
    <div data-testid="home-dashboard" className="mx-auto max-w-3xl space-y-6">
      {/* Lời chào */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-muted">{greetingForNow()}</p>
          {editingName ? (
            <form
              className="mt-1 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onRenameSelf?.(nameDraft);
                setEditingName(false);
              }}
            >
              <input
                data-testid="home-name-input"
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => setEditingName(false)}
                maxLength={40}
                aria-label="Tên của bạn"
                className="min-h-11 rounded-xl border border-border bg-surface px-3 text-lg font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </form>
          ) : (
            <h2 className="mt-0.5 flex items-center gap-2 text-2xl sm:text-3xl font-bold text-ink">
              <span data-testid="home-greeting-name">{name}</span>
              {isSelfStudy && !isSignedIn && onRenameSelf && (
                <button
                  type="button"
                  data-testid="home-edit-name-btn"
                  onClick={() => {
                    setNameDraft(userProfile.name);
                    setEditingName(true);
                  }}
                  aria-label="Đổi tên"
                  className="grid h-9 w-9 place-items-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-2 cursor-pointer"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </h2>
          )}
        </div>
        {isSelfStudy && onJoinClass && (
          <button
            type="button"
            data-testid="home-join-class-btn"
            onClick={onJoinClass}
            className="text-sm font-medium text-primary hover:underline cursor-pointer min-h-11"
          >
            Tham gia lớp
          </button>
        )}
      </header>

      {/* Việc chính: học tiếp */}
      {current && (
        <section
          aria-label="Học tiếp"
          className="rounded-3xl border border-border bg-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5"
        >
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <span
              lang="zh-CN"
              data-testid="home-hero-hanzi"
              className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-primary-soft text-4xl font-bold text-primary"
            >
              {current.hanzi}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink-subtle">
                Từ {activeSlideIndex + 1}/{slides.length} · {learnedCount} đã thuộc
              </p>
              <p className="mt-1 text-lg font-semibold text-ink truncate">
                {current.pinyin}{' '}
                <button
                  type="button"
                  data-testid="home-pronounce-btn"
                  onClick={() => speakChinese(current.hanzi)}
                  aria-label={`Nghe phát âm ${current.hanzi}`}
                  className="inline-grid h-8 w-8 place-items-center rounded-lg align-middle text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </p>
              <p className="text-sm text-ink-muted truncate">{current.meaning}</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="home-continue-btn"
            onClick={onContinueLesson}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 min-h-12 text-base font-semibold text-on-primary cursor-pointer hover:brightness-105 active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Học tiếp
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Ba con số hôm nay */}
      <section aria-label="Hôm nay" data-testid="home-stat-cards" className="grid grid-cols-3 gap-2 sm:gap-3">
        <StatTile
          testId="home-review-tile"
          label="Cần ôn"
          value={dueCount}
          hint={dueCount > 0 ? 'Bấm để ôn ngay' : 'Đã ôn xong'}
          highlight={dueCount > 0}
          onClick={onOpenFlashcard}
        />
        <StatTile
          testId="home-daily-goal-widget"
          label="Hôm nay"
          value={`${Math.min(daily.reviewedCountToday, daily.dailyGoal)}/${daily.dailyGoal}`}
          hint={daily.streakDays > 0 ? `Chuỗi ${daily.streakDays} ngày` : 'Bắt đầu chuỗi ngày học'}
          onClick={onOpenFlashcard}
        />
        <StatTile
          testId="home-homework-btn"
          label="Bài tập"
          value={!hasAssignment ? '—' : assignmentDone ? 'Đã nộp' : `${countAssignmentQuestions(assignment)} câu`}
          hint={!hasAssignment ? 'Chưa có bài được giao' : assignmentDone ? 'Xem kết quả' : assignment.sessionTitle || 'Bài mới'}
          highlight={hasAssignment && !assignmentDone}
          onClick={onOpenHomework}
        />
      </section>

      {/* Lối tắt */}
      <section aria-label="Lối tắt" className="rounded-2xl border border-border bg-surface p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
        <ShortcutButton icon={BookOpenCheck} label="Tra từ" onClick={onOpenDictionary} testId="home-shortcut-dictionary" />
        <ShortcutButton icon={Layers} label="Ôn tập flashcard" onClick={onOpenFlashcard} testId="home-shortcut-flashcard" />
        <ShortcutButton
          icon={Puzzle}
          label="Luyện tập"
          onClick={() => onNavigatePath?.('/luyen-tap')}
          testId="home-shortcut-practice"
        />
        <ShortcutButton icon={AudioLines} label="Shadowing" onClick={onOpenShadowing} testId="home-shortcut-shadowing" />
        {isTeacher && (
          <>
            <ShortcutButton icon={Presentation} label="Soạn bài giảng" onClick={onOpenLessonBuilder} />
            <ShortcutButton
              icon={GraduationCap}
              label={classroomStudentCount > 0 ? `Quản lý lớp (${classroomStudentCount})` : 'Quản lý lớp'}
              onClick={onOpenClassroom}
            />
          </>
        )}
        {!isTeacher && hasAssignment && (
          <ShortcutButton icon={ClipboardList} label="Làm bài tập" onClick={onOpenHomework} />
        )}
      </section>

      {/* Tiến độ chi tiết: gấp gọn mặc định */}
      <details data-testid="home-progress-details" className="group rounded-2xl border border-border bg-surface">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 min-h-12 text-sm font-semibold text-ink">
          Tiến độ HSK 1–6
          <ArrowRight className="h-4 w-4 text-ink-subtle transition-transform group-open:rotate-90" aria-hidden="true" />
        </summary>
        <div className="border-t border-border p-3 sm:p-4">
          <HskMasteryHeatmap
            slides={slides}
            studentId={studentId}
            srsRecords={srsRecords}
            onPracticeWriting={onPracticeWriting}
            onOpenFlashcard={onOpenFlashcard}
            onPickSlide={onPickSlide}
          />
        </div>
      </details>
    </div>
  );
}

export default HomeDashboard;
