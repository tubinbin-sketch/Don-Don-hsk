import React from 'react';
import { GlassIcon } from '../ui/GlassIcon';
import {
  AlertTriangle,
  BookmarkPlus,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Headphones,
  Loader2,
  MessageCircle,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  countAssignmentQuestions,
  type UploadedAssignmentPackage,
} from '../../utils/assignmentParser';
import { speakChinese } from '../../utils/speech';

export interface ArenaSubmissionResult {
  /** null while the server or AI is still grading. */
  score: number | null;
  correctCount: number | null;
  totalQuestions: number;
  /** Number of questions included in `score` when subjective items are pending/ungraded. */
  gradedQuestionCount?: number;
  reviewWords: string[];
  source: 'server' | 'local' | 'pending';
  error?: string;
  aiGradingStatus?: 'idle' | 'grading' | 'done' | 'failed';
  aiGradingNote?: string;
  teacherReview?: {
    finalPoints: number;
    teacherComment: string;
    teacherReviewedAt?: string;
  };
}

function formatDueDate(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
}

export const ArenaAssignmentHeader: React.FC<{
  assignmentPackage: UploadedAssignmentPackage;
  isListeningExamMode: boolean;
  onToggleListeningExamMode: () => void;
  answeredCount?: number;
  isSubmitted?: boolean;
  isGraded?: boolean;
  onStartOrContinue?: () => void;
}> = ({
  assignmentPackage,
  isListeningExamMode,
  onToggleListeningExamMode,
  answeredCount = 0,
  isSubmitted = false,
  isGraded = false,
  onStartOrContinue,
}) => {
  const total = countAssignmentQuestions(assignmentPackage);
  const due = formatDueDate(assignmentPackage.dueDate);
  const assignedDate = formatDueDate(assignmentPackage.uploadedAt || '');
  const progressPercent = total > 0 ? Math.min(100, Math.round((answeredCount / total) * 100)) : 0;

  const statusMeta = isGraded
    ? { label: 'Đã chấm', badgeClass: 'bg-[var(--tint-green)] text-[var(--tint-green-ink)]' }
    : isSubmitted
    ? { label: 'Đã nộp', badgeClass: 'bg-[var(--tint-blue)] text-[var(--tint-blue-ink)]' }
    : answeredCount > 0
    ? { label: 'Đang làm', badgeClass: 'bg-[var(--tint-amber)] text-[var(--tint-amber-ink)]' }
    : { label: 'Chưa làm', badgeClass: 'bg-[var(--tint-violet)] text-[var(--tint-violet-ink)]' };

  return (
    <section
      data-testid="student-roster-selector-bar"
      className="rounded-[20px] bg-surface border border-border p-5 space-y-4 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <GlassIcon icon={ClipboardCheck} size="md" />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="assignment-status-badge"
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              <span className="text-xs font-medium text-ink-muted">
                Bài tập được giao
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-ink leading-snug text-balance">
              {assignmentPackage.sessionTitle || 'Bài tập HSK'}
            </h2>
            <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-ink-muted">
              <div className="inline-flex items-center gap-1 whitespace-nowrap">
                <dt className="text-ink-subtle">Giáo viên giao:</dt>
                <dd className="font-medium text-ink">
                  {assignmentPackage.teacherName || 'Giáo viên lớp HSK'}
                </dd>
              </div>
              {assignedDate && (
                <div className="inline-flex items-center gap-1 whitespace-nowrap">
                  <dt className="text-ink-subtle">Ngày giao:</dt>
                  <dd className="font-medium text-ink">{assignedDate}</dd>
                </div>
              )}
              {due && (
                <div className="inline-flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <dt className="text-ink-subtle">Hạn nộp:</dt>
                  <dd className="font-medium text-ink">{due}</dd>
                </div>
              )}
              <div className="inline-flex items-center gap-1 whitespace-nowrap">
                <dt className="text-ink-subtle">Quy mô:</dt>
                <dd className="font-semibold text-ink tabular-nums">{total} câu</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {assignmentPackage.multipleChoiceList.length > 0 && (
            <button
              type="button"
              data-testid="toggle-listening-exam-mode-btn"
              aria-pressed={isListeningExamMode}
              onClick={onToggleListeningExamMode}
              className={`inline-flex items-center gap-2 min-h-10 px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                isListeningExamMode
                  ? 'bg-primary text-on-primary border-transparent'
                  : 'bg-surface hover:bg-surface-2 text-ink border-border'
              }`}
            >
              <Headphones className="w-4 h-4" aria-hidden="true" />
              {isListeningExamMode ? 'Đang ẩn chữ (luyện nghe)' : 'Luyện nghe: ẩn chữ'}
            </button>
          )}
          {!isSubmitted && onStartOrContinue && (
            <button
              type="button"
              data-testid="assignment-start-continue-btn"
              onClick={onStartOrContinue}
              className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              {answeredCount > 0 ? 'Tiếp tục làm bài' : 'Bắt đầu làm bài'}
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5 pt-2 border-t border-border/70">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>Tiến độ hoàn thành bài tập</span>
          <span className="font-semibold text-ink tabular-nums">
            Đã làm {answeredCount}/{total} câu ({progressPercent}%)
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            data-testid="assignment-card-progress-bar"
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </section>
  );
};

export const ArenaResultCard: React.FC<{
  result: ArenaSubmissionResult;
  resultRef: React.RefObject<HTMLDivElement | null>;
  onRetry: () => void;
  onResubmit?: () => void;
  onOpenLeaderboard: () => void;
  onAskBinBin: () => void;
  onSaveMistakes?: () => void;
  mistakesSaved?: boolean;
}> = ({ result, resultRef, onRetry, onResubmit, onOpenLeaderboard, onAskBinBin, onSaveMistakes, mistakesSaved }) => {
  const effectiveScore =
    result.teacherReview !== undefined ? result.teacherReview.finalPoints : result.score;
  const verdict =
    result.teacherReview !== undefined
      ? 'Giáo viên đã duyệt và chấm điểm chính thức'
      : effectiveScore === null
      ? 'Đã nộp bài, máy chủ đang chấm…'
      : effectiveScore >= 85
      ? 'Rất tốt!'
      : effectiveScore >= 60
      ? 'Khá ổn, xem lại các câu sai nhé.'
      : 'Đã nộp. Ôn lại các từ bên dưới rồi thử lại.';

  return (
    <div
      ref={resultRef}
      data-testid="ai-grading-scorecard"
      tabIndex={-1}
      className="rounded-2xl bg-surface border border-border-strong p-5 sm:p-6 space-y-4 scroll-mt-6 animate-pop-in focus:outline-none"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-muted">
            {result.teacherReview
              ? 'Điểm chính thức do giáo viên duyệt'
              : result.source === 'server'
              ? 'Điểm do máy chủ chấm'
              : result.source === 'local'
              ? 'Điểm tự chấm trên máy này'
              : 'Đang chờ kết quả'}
          </p>
          <h2 className="text-lg font-semibold text-ink mt-0.5" role="status">
            {verdict}
          </h2>
          {result.correctCount !== null && (
            <p className="text-sm text-ink-muted tabular-nums mt-0.5">
              {result.gradedQuestionCount &&
              result.gradedQuestionCount < result.totalQuestions
                ? `Đúng ${result.correctCount}/${result.gradedQuestionCount} câu chấm trên máy (chưa tính ${
                    result.totalQuestions - result.gradedQuestionCount
                  } câu tự luận)`
                : `Đúng ${result.correctCount}/${result.totalQuestions} câu`}
            </p>
          )}
        </div>
        <div className="flex items-baseline gap-1 shrink-0" data-testid="submitted-total-score">
          <span className="text-4xl font-semibold text-ink tabular-nums">{effectiveScore ?? '…'}</span>
          <span className="text-sm text-ink-muted">/100</span>
        </div>
      </div>

      {result.teacherReview && (
        <div
          data-testid="student-teacher-review-card"
          role="status"
          className="rounded-xl border border-success/35 bg-success-soft/60 p-3.5 space-y-1.5 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Kết quả giáo viên đã duyệt</span>
            </span>
            <span
              data-testid="student-teacher-reviewed-score"
              className="font-bold text-ink tabular-nums"
            >
              {result.teacherReview.finalPoints}/100 điểm
            </span>
          </div>
          {result.teacherReview.teacherComment ? (
            <p
              data-testid="student-teacher-reviewed-comment"
              className="text-ink leading-relaxed"
            >
              <strong className="font-semibold">Nhận xét giáo viên:</strong>{' '}
              {result.teacherReview.teacherComment}
            </p>
          ) : (
            <p
              data-testid="student-teacher-reviewed-comment"
              className="text-ink-muted text-xs"
            >
              Giáo viên đã xác nhận điểm bài làm của bạn.
            </p>
          )}
        </div>
      )}

      {result.aiGradingStatus === 'grading' && (
        <div
          data-testid="ai-grading-status-banner"
          role="status"
          className="flex items-center gap-2 rounded-xl bg-primary-soft px-3.5 py-2.5 text-sm text-primary"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          <span>AI đang chấm các câu tự luận, bài làm của bạn đang được lưu…</span>
        </div>
      )}

      {result.aiGradingStatus === 'done' && (
        <div
          data-testid="ai-grading-status-banner"
          role="status"
          className="flex items-center gap-2 rounded-xl bg-success-soft px-3.5 py-2.5 text-sm text-success"
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {result.aiGradingNote ||
              'AI đã chấm xong câu tự luận. Mở "Xem giải thích" ở từng câu để xem câu sửa đúng và nhận xét.'}
          </span>
        </div>
      )}

      {result.aiGradingStatus === 'failed' && (
        <div
          data-testid="ai-grading-status-banner"
          role="status"
          className="flex items-start gap-2 rounded-xl bg-accent-soft px-3.5 py-2.5 text-sm text-accent"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>AI chưa chấm được</strong>
            {' — '}
            {result.aiGradingNote ||
              'Bài làm của bạn vẫn đã được lưu. Các câu trắc nghiệm và sắp xếp câu đã được chấm ngay trên máy.'}
          </span>
        </div>
      )}

      {result.error && (
        <p role="alert" className="text-sm text-accent">
          {result.error}
        </p>
      )}

      {result.reviewWords.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-ink-muted">Từ làm sai trong bài (bấm để nghe):</p>
          <div className="flex flex-wrap gap-2">
            {result.reviewWords.map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => speakChinese(word)}
                lang="zh-CN"
                className="min-h-9 px-3 rounded-lg bg-surface-2 hover:bg-primary-soft text-base font-['Noto_Sans_SC'] text-ink transition-colors cursor-pointer"
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}

      {result.reviewWords.length > 0 && onSaveMistakes && (
        <button
          type="button"
          data-testid="save-mistakes-btn"
          disabled={mistakesSaved}
          onClick={onSaveMistakes}
          className={`inline-flex w-full sm:w-auto min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-default ${
            mistakesSaved ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent hover:bg-accent/20'
          }`}
        >
          {mistakesSaved ? (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
          )}
          {mistakesSaved
            ? `Đã lưu ${result.reviewWords.length} từ vào Hay quên — ôn bên Flashcard`
            : `Lưu ${result.reviewWords.length} từ làm sai vào danh sách Hay quên`}
        </button>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {result.error && onResubmit && (
          <button
            type="button"
            onClick={onResubmit}
            className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors cursor-pointer"
          >
            Gửi lại bài
          </button>
        )}
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl border border-border hover:bg-surface-2 text-sm font-medium text-ink transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Làm lại
        </button>
        <button
          type="button"
          data-testid="scorecard-jump-leaderboard-btn"
          onClick={onOpenLeaderboard}
          className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl border border-border hover:bg-surface-2 text-sm font-medium text-ink transition-colors cursor-pointer"
        >
          <Trophy className="w-4 h-4" aria-hidden="true" />
          Bảng xếp hạng
        </button>
        <button
          type="button"
          onClick={onAskBinBin}
          className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" aria-hidden="true" />
          Hỏi 墩墩 về bài này
        </button>
      </div>
    </div>
  );
};
