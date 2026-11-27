import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, PenLine, Sparkles } from 'lucide-react';
import type { UploadedAssignmentPackage } from '../../utils/assignmentParser';
import { Dialog } from '../ui/Dialog';
import type { ClassStudent, ClassSubmissionRecord } from './classroomRosterData';

interface SubmissionReviewModalProps {
  isOpen: boolean;
  student: ClassStudent | null;
  submission?: ClassSubmissionRecord;
  activeAssignment?: UploadedAssignmentPackage;
  isSaving: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSaveReview: (payload: {
    student: ClassStudent;
    submission?: ClassSubmissionRecord;
    finalPoints: number;
    teacherComment: string;
  }) => Promise<void> | void;
}

export const SubmissionReviewModal: React.FC<SubmissionReviewModalProps> = ({
  isOpen,
  student,
  submission,
  activeAssignment,
  isSaving,
  errorMessage,
  onClose,
  onSaveReview,
}) => {
  const [scoreInput, setScoreInput] = useState<string>('0');
  const [commentInput, setCommentInput] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !student) return;
    const initialScore =
      typeof submission?.score === 'number' && submission.score > 0
        ? submission.score
        : student.totalPoints ?? 0;
    setScoreInput(String(Math.max(0, Math.min(100, Math.round(initialScore)))));
    setCommentInput(submission?.teacherComment || student.teacherComment || student.feedback || '');
    setValidationError(null);
  }, [isOpen, student, submission]);

  if (!student) return null;

  const aiGrading = submission?.aiGrading;
  const submittedEssays =
    submission?.answers &&
    typeof submission.answers === 'object' &&
    submission.answers.essayAnswers &&
    typeof submission.answers.essayAnswers === 'object' &&
    !Array.isArray(submission.answers.essayAnswers)
      ? (submission.answers.essayAnswers as Record<string, string>)
      : {};

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const parsed = Number(scoreInput);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      setValidationError('Điểm duyệt phải là số từ 0 đến 100.');
      return;
    }
    await onSaveReview({
      student,
      submission,
      finalPoints: Math.round(parsed),
      teacherComment: commentInput.trim(),
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Duyệt bài & Sửa điểm — ${student.name}`}
      maxWidthClass={aiGrading?.status === 'graded' ? 'max-w-4xl' : 'max-w-xl'}
    >
      <form
        onSubmit={handleSubmit}
        data-testid="teacher-review-modal"
        className="p-5 sm:p-6 space-y-4 bg-surface text-ink rounded-3xl border border-border"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
              <PenLine className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-ink truncate">
                Duyệt bài: {student.name}
              </h3>
              <p className="text-xs text-ink-muted tabular-nums">
                Mã HV: {student.studentCode} · {student.hskLevel || 'HSK 1'}
                {submission?.submittedAt
                  ? ` · Nộp lúc ${new Date(submission.submittedAt).toLocaleString('vi-VN')}`
                  : ''}
              </p>
            </div>
          </div>
          {submission?.teacherReviewedAt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Đã duyệt
            </span>
          )}
        </div>

        {/* AI draft grading summary when present */}
        {aiGrading?.status === 'graded' && aiGrading.results.length > 0 && (
          <div
            data-testid="review-modal-ai-draft"
            className="rounded-xl border border-warning/35 bg-warning-soft/50 p-3.5 space-y-2 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-warning">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Điểm AI chấm nháp phần tự luận
              </span>
              <span className="font-bold text-ink tabular-nums">
                TB AI: {aiGrading.averageScore ?? 0}/100 ({aiGrading.correctCount}/{aiGrading.totalCount} câu đạt)
              </span>
            </div>
            <div
              data-testid="review-modal-split"
              className="max-h-[55vh] overflow-y-auto space-y-3"
            >
              <div className="hidden lg:grid grid-cols-2 gap-3 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                <span>Bài làm của học viên</span>
                <span>Gợi ý của AI</span>
              </div>
              {aiGrading.results.map((item, idx) => {
                const matchedQ = (activeAssignment?.essayList || []).find(
                  (q) => q.id === item.questionId
                );
                const studentAns = String(submittedEssays[item.questionId] || '').trim();
                return (
                  <div
                    key={item.questionId}
                    data-testid={`review-split-row-${item.questionId}`}
                    className="grid grid-cols-1 lg:grid-cols-2 gap-2 lg:gap-3"
                  >
                    <div className="rounded-lg border border-border bg-surface/90 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          Câu {idx + 1}
                          {matchedQ?.targetWord ? ` (${matchedQ.targetWord})` : ''}
                        </span>
                        <span className="lg:hidden text-[11px] font-medium text-ink-subtle">Học viên</span>
                      </div>
                      <p lang="zh-CN" className="font-hanzi text-sm text-ink leading-relaxed">
                        {studentAns || <span className="text-ink-subtle">(Chưa trả lời)</span>}
                      </p>
                    </div>
                    <div className="rounded-lg border border-warning/30 bg-surface/90 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-warning">
                          <Sparkles className="w-3 h-3" aria-hidden="true" />
                          AI
                        </span>
                        <span className="font-semibold tabular-nums text-primary">
                          {item.score}/100
                        </span>
                      </div>
                      {item.correctedSentence && (
                        <p className="text-ink-muted">
                          Gợi ý sửa:{' '}
                          <span lang="zh-CN" className="font-hanzi font-medium text-success">
                            {item.correctedSentence}
                          </span>
                        </p>
                      )}
                      {item.explanationVi && (
                        <p className="text-ink-muted">{item.explanationVi}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Essay answers preview even when AI did not grade */}
        {(!aiGrading || aiGrading.status !== 'graded') && Object.keys(submittedEssays).length > 0 && (
          <div className="rounded-xl border border-border bg-surface-2/60 p-3 space-y-1.5 text-xs">
            <p className="font-semibold text-ink">Câu trả lời tự luận của học viên:</p>
            {Object.entries(submittedEssays).map(([qId, text], idx) => (
              <p key={qId} className="text-ink-muted">
                <strong className="text-ink">Câu {idx + 1}:</strong>{' '}
                <span lang="zh-CN" className="font-hanzi text-ink">
                  {String(text || '').trim() || '(Chưa trả lời)'}
                </span>
              </p>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-3">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-ink">Điểm cuối (0–100)</span>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              required
              data-testid="review-final-points-input"
              value={scoreInput}
              onChange={(e) => setScoreInput(e.target.value)}
              className="w-full min-h-11 px-3 rounded-xl bg-surface-2 border border-border text-base font-bold text-ink tabular-nums"
            />
          </label>
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-ink">Nhận xét của giáo viên</span>
            <textarea
              rows={3}
              data-testid="review-teacher-comment-input"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="VD: Đặt câu tự nhiên, chú ý thanh điệu từ 温暖 và trật tự từ trong câu sắp xếp."
              className="w-full p-3 rounded-xl bg-surface-2 border border-border text-sm text-ink placeholder:text-ink-subtle leading-relaxed"
            />
          </div>
        </div>

        {(validationError || errorMessage) && (
          <div
            role="alert"
            data-testid="review-modal-error"
            className="flex items-start gap-2 rounded-xl bg-danger/10 border border-danger/30 px-3 py-2 text-xs text-danger"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{validationError || errorMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="min-h-10 px-4 rounded-xl border border-border hover:bg-surface-2 text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSaving}
            data-testid="review-save-btn"
            className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Đang lưu kết quả…</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lưu điểm &amp; Nhận xét</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
