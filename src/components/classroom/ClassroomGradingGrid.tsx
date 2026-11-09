import React from 'react';
import { AlertCircle, Award, CheckCircle2, Clock3, RefreshCw, Trash2, Users } from 'lucide-react';
import { isStudentNeedsSupport } from '../../utils/chineseEngine';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { ClassStudent } from './classroomRosterData';

type StatusId = 'done' | 'support' | 'submitting' | 'not-submitted';

function studentStatusOf(st: ClassStudent): { id: StatusId; label: string; cls: string; icon: typeof CheckCircle2 } {
  if (!st.status || st.status === 'Chưa nộp') {
    return { id: 'not-submitted', label: 'Chưa nộp', cls: 'bg-surface-2 text-ink-muted', icon: Clock3 };
  }
  if (st.status === 'Đang nộp bài') {
    return { id: 'submitting', label: 'Đang nộp', cls: 'bg-primary-soft text-primary', icon: Clock3 };
  }
  if (isStudentNeedsSupport(st)) {
    return { id: 'support', label: 'Cần kèm thêm', cls: 'bg-accent-soft text-accent', icon: AlertCircle };
  }
  return { id: 'done', label: 'Hoàn thành', cls: 'bg-success-soft text-success', icon: CheckCircle2 };
}

/** "12/25 từ" → { done: 12, total: 25 } */
function parseRatio(text: string | undefined): { done: number; total: number } | null {
  const m = (text || '').match(/(\d+)\s*\/\s*(\d+)/);
  return m ? { done: Number(m[1]), total: Number(m[2]) } : null;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[parts.length - 1] || 'HV').slice(0, 2).toUpperCase();
}

function Metric({ label, value, pct }: { label: string; value: string; pct: number | null }) {
  const tone = pct === null ? 'bg-border-strong' : pct >= 85 ? 'bg-success' : pct >= 60 ? 'bg-warning' : 'bg-accent';
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-ink-muted">{label}</dt>
        <dd className="font-semibold text-ink tabular-nums">{value}</dd>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} />
      </div>
    </div>
  );
}

interface ClassroomGradingGridProps {
  studentsList: ClassStudent[];
  filteredStudents: ClassStudent[];
  onResetFilters: () => void;
  onOpenAddStudentModal: () => void;
  onDeleteStudentClick: (student: ClassStudent, e?: React.MouseEvent) => void;
  onReissueStudentCode?: (student: ClassStudent) => void;
  onAwardBonusPoints: (studentId: string, bonusPoints: number, reason: string) => void;
  studentToDelete: ClassStudent | null;
  onCloseDeleteModal: () => void;
  onConfirmDeleteStudent: () => void;
}

export const ClassroomGradingGrid: React.FC<ClassroomGradingGridProps> = ({
  studentsList,
  filteredStudents,
  onResetFilters,
  onOpenAddStudentModal,
  onDeleteStudentClick,
  onReissueStudentCode,
  onAwardBonusPoints,
  studentToDelete,
  onCloseDeleteModal,
  onConfirmDeleteStudent,
}) => {
  return (
    <>
      <section className="space-y-4 pb-12" aria-labelledby="grading-grid-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="grading-grid-heading" className="text-sm font-semibold text-ink">
            Học viên{' '}
            <span className="font-normal text-ink-muted tabular-nums">
              ({filteredStudents.length}/{studentsList.length})
            </span>
          </h3>
          <p className="text-xs text-ink-muted">Điểm được máy chủ chấm khi học viên nộp bài.</p>
        </div>

        {filteredStudents.length === 0 ? (
          studentsList.length === 0 ? (
            <EmptyState
              testId="empty-state-zero-students"
              icon={<Users className="w-7 h-7" />}
              title="Lớp học chưa có học viên nào"
              description="Thêm học viên để cấp mã học viên, hoặc gửi mã lớp để học viên tự tham gia."
              actionLabel="Thêm học viên đầu tiên"
              onAction={onOpenAddStudentModal}
            />
          ) : (
            <EmptyState
              testId="empty-state-filtered-students"
              icon={<Users className="w-7 h-7" />}
              title="Không tìm thấy học viên phù hợp với bộ lọc"
              description="Hãy thử từ khóa tìm kiếm khác hoặc đặt lại bộ lọc trạng thái về 'Tất cả'."
              actionLabel={`Xem tất cả học viên (${studentsList.length})`}
              onAction={onResetFilters}
            />
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="classroom-grading-grid">
            {filteredStudents.map((st, stIdx) => {
              const status = studentStatusOf(st);
              const vocab = parseRatio(st.vocabScore);
              const quiz = parseRatio(st.quizScore);
              return (
                <div
                  key={st.id || `${st.name}-${stIdx}`}
                  data-testid={`grading-card-${st.id || stIdx}`}
                  data-status={status.id}
                  className="rounded-2xl liquid-glass-card p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary"
                      >
                        {initials(st.name)}
                      </span>
                      <div className="min-w-0">
                        <span className="block truncate font-semibold text-sm text-ink leading-snug">{st.name}</span>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs font-medium text-ink-muted tabular-nums">
                          <span className="text-primary font-semibold">{st.studentCode || '—'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-gold font-semibold">{st.hskLevel || 'HSK 1'}</span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${status.cls}`}
                      data-testid={`grading-status-${st.id || stIdx}`}
                    >
                      <status.icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {status.label}
                    </span>
                  </div>

                  <dl className="space-y-2.5 text-xs">
                    <Metric
                      label="Thuộc từ"
                      value={vocab ? `${vocab.done}/${vocab.total} từ` : st.vocabScore || '—'}
                      pct={vocab ? (vocab.done / Math.max(1, vocab.total)) * 100 : null}
                    />
                    <Metric
                      label="Phát âm TB"
                      value={typeof st.pronunciationScore === 'number' ? `${st.pronunciationScore}/100` : 'Chưa luyện'}
                      pct={typeof st.pronunciationScore === 'number' ? st.pronunciationScore : null}
                    />
                    <Metric
                      label="Bài tập"
                      value={
                        status.id === 'not-submitted'
                          ? 'Chưa nộp'
                          : `${st.totalPoints}/100${quiz ? ` · ${quiz.done}/${quiz.total} câu` : ''}`
                      }
                      pct={status.id === 'not-submitted' ? null : st.totalPoints}
                    />
                  </dl>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5 text-xs">
                    <span className="text-ink-muted">Cần ôn:</span>
                    {st.reviewWords && st.reviewWords.length > 0 ? (
                      st.reviewWords.slice(0, 8).map((word, wIdx) => (
                        <span
                          key={`${word}-${wIdx}`}
                          lang="zh-CN"
                          className="rounded-md bg-accent-soft px-1.5 py-0.5 font-hanzi text-sm font-semibold text-accent"
                        >
                          {word}
                        </span>
                      ))
                    ) : (
                      <span className="font-semibold text-success">
                        {status.id === 'not-submitted' ? '—' : 'Không có từ sai'}
                      </span>
                    )}
                  </div>
                  {st.feedback && <p className="text-xs text-ink-muted line-clamp-2 leading-snug">{st.feedback}</p>}

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      data-testid={`quick-bonus-btn-${st.id}`}
                      onClick={() => onAwardBonusPoints(st.id, 5, 'Phát biểu xây dựng bài trên lớp')}
                      className="mr-auto inline-flex min-h-8 items-center gap-1 rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      +5đ thưởng
                    </button>
                      {onReissueStudentCode && (
                        <button
                          type="button"
                          data-testid={`reissue-code-btn-${st.id}`}
                          onClick={() => onReissueStudentCode(st)}
                          title="Gỡ liên kết thiết bị cũ và cấp lại mã học viên"
                          className="inline-flex items-center gap-1 min-h-8 px-2 py-0.5 rounded-lg text-primary hover:bg-primary-soft border border-border text-xs font-medium transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Cấp lại mã</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => onDeleteStudentClick(st, e)}
                        aria-label={`Xóa học viên ${st.name}`}
                        className="inline-flex items-center gap-1 min-h-8 px-2 py-0.5 rounded-lg text-danger hover:bg-danger/10 border border-border text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Xóa</span>
                      </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Accessible Dialog: Confirm Student Deletion */}
      <Dialog
        isOpen={Boolean(studentToDelete)}
        onClose={onCloseDeleteModal}
        title="Xác nhận xóa học viên khỏi lớp"
        maxWidthClass="max-w-md"
      >
        {studentToDelete && (
          <div className="p-5 sm:p-6 flex flex-col space-y-4 bg-surface text-ink rounded-3xl border border-border">
            <div className="flex items-center gap-3">
              <Trash2 className="w-5 h-5 text-danger shrink-0" />
              <div>
                <h3 className="text-base font-bold text-ink">
                  Xác nhận xóa học viên
                </h3>
                <p className="text-xs text-ink-muted">
                  Lớp HSK 1–3 · Thao tác quản lý lớp
                </p>
              </div>
            </div>

            <div className="py-3 border-y border-border space-y-1">
              <p className="text-xs text-ink-muted">
                Bạn có chắc chắn muốn xóa học viên khỏi danh sách lớp?
              </p>
              <p className="text-base font-bold text-danger">
                {studentToDelete.name}
              </p>
              <div className="text-xs text-ink-muted pt-1.5 flex items-center justify-between tabular-nums">
                <span>
                  Điểm tổng kết: <strong className="text-ink">{studentToDelete.totalPoints ?? 0}đ</strong>
                </span>
                <span>
                  Từ vựng: <strong className="text-ink">{studentToDelete.vocabScore}</strong>
                </span>
              </div>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Học viên này sẽ bị xóa khỏi danh sách lớp và sĩ số sẽ tự động giảm tương ứng.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCloseDeleteModal}
                className="min-h-10 px-4 py-2 rounded-xl bg-transparent hover:bg-surface-2 border border-border text-xs font-semibold text-ink transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={onConfirmDeleteStudent}
                className="inline-flex items-center gap-1.5 min-h-10 px-4 py-2 rounded-xl bg-danger hover:bg-danger/90 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xác nhận xóa</span>
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
};
