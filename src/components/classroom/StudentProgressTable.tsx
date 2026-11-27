import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Download,
  PenLine,
  Sparkles,
  Users,
} from 'lucide-react';
import { isStudentNeedsSupport } from '../../utils/chineseEngine';
import { deriveStudentWeakSkills } from '../../utils/presetClassAssignments';
import { EmptyState } from '../ui/EmptyState';
import {
  type ClassStudent,
  type ClassSubmissionRecord,
  findLatestSubmissionForStudent,
} from './classroomRosterData';

interface StudentProgressTableProps {
  studentsList: ClassStudent[];
  filteredStudents: ClassStudent[];
  submissionsList: ClassSubmissionRecord[];
  onExportCsv: () => void;
  onOpenReviewModal: (student: ClassStudent, submission?: ClassSubmissionRecord) => void;
  onOpenAddStudentModal: () => void;
  onResetFilters: () => void;
}

function resolveProgressBadge(
  student: ClassStudent,
  submission?: ClassSubmissionRecord
): { label: string; cls: string; icon: typeof CheckCircle2 } {
  if (!student.status || student.status === 'Chưa nộp') {
    return {
      label: 'Chưa nộp',
      cls: 'bg-surface-2 text-ink-muted',
      icon: Clock3,
    };
  }
  if (submission?.teacherReviewedAt || student.status === 'Đã duyệt') {
    return {
      label: 'GV đã duyệt',
      cls: 'bg-success-soft text-success',
      icon: CheckCircle2,
    };
  }
  if (isStudentNeedsSupport(student)) {
    return {
      label: 'Cần kèm thêm',
      cls: 'bg-accent-soft text-accent',
      icon: AlertCircle,
    };
  }
  return {
    label: 'Đã nộp',
    cls: 'bg-primary-soft text-primary',
    icon: CheckCircle2,
  };
}

export const StudentProgressTable: React.FC<StudentProgressTableProps> = ({
  studentsList,
  filteredStudents,
  submissionsList,
  onExportCsv,
  onOpenReviewModal,
  onOpenAddStudentModal,
  onResetFilters,
}) => {
  return (
    <section
      data-testid="student-progress-table-section"
      aria-labelledby="student-progress-table-heading"
      className="rounded-2xl bg-surface border border-border overflow-hidden shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5 border-b border-border">
        <div className="min-w-0">
          <h3 id="student-progress-table-heading" className="text-sm font-semibold text-ink">
            Bảng tiến độ học viên{' '}
            <span className="font-normal text-ink-muted tabular-nums">
              ({filteredStudents.length}/{studentsList.length})
            </span>
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Theo dõi trạng thái nộp bài, điểm số, kỹ năng yếu và duyệt điểm từng học viên.
          </p>
        </div>
        <button
          type="button"
          onClick={onExportCsv}
          disabled={studentsList.length === 0}
          data-testid="progress-table-export-csv-btn"
          className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-border bg-surface hover:bg-surface-2 text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          <span>Xuất CSV</span>
        </button>
      </div>

      {filteredStudents.length === 0 ? (
        <div className="p-5">
          {studentsList.length === 0 ? (
            <EmptyState
              testId="progress-table-empty-zero"
              icon={<Users className="w-6 h-6" />}
              title="Chưa có học viên nào trong lớp"
              description="Thêm học viên mới hoặc gửi mã lớp để học viên tham gia và nộp bài."
              actionLabel="Thêm học viên đầu tiên"
              onAction={onOpenAddStudentModal}
            />
          ) : (
            <EmptyState
              testId="progress-table-empty-filtered"
              icon={<Users className="w-6 h-6" />}
              title="Không có học viên nào khớp bộ lọc"
              description="Xóa từ khóa tìm kiếm hoặc chọn lại trạng thái Tất cả để xem danh sách."
              actionLabel={`Xem tất cả (${studentsList.length})`}
              onAction={onResetFilters}
            />
          )}
        </div>
      ) : (
        <>
        <ul data-testid="student-progress-cards" className="md:hidden divide-y divide-border">
          {filteredStudents.map((st, idx) => {
            const latestSub = findLatestSubmissionForStudent(st, submissionsList);
            const badge = resolveProgressBadge(st, latestSub);
            const BadgeIcon = badge.icon;
            const weakSkills = deriveStudentWeakSkills(st, latestSub);
            const isUnsubmitted = !st.status || st.status === 'Chưa nộp';
            const hasAiDraft =
              latestSub?.aiGrading?.status === 'graded' && !latestSub.teacherReviewedAt;
            const rowKey = st.id || String(idx);
            return (
              <li key={rowKey} data-testid={`progress-card-${rowKey}`} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">{st.name}</div>
                    <div className="text-xs text-ink-muted tabular-nums">
                      {st.studentCode} · {st.hskLevel || 'HSK 1'}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-base font-bold text-ink">
                      {isUnsubmitted ? '—' : `${st.totalPoints}/100`}
                    </div>
                    {hasAiDraft && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        AI nháp {latestSub.aiGrading?.averageScore ?? 0}đ
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                  >
                    <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {badge.label}
                  </span>
                  {weakSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium bg-surface-2 text-ink-muted"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenReviewModal(st, latestSub)}
                  className="w-full inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-primary-soft hover:bg-primary text-primary hover:text-on-primary text-xs font-semibold transition-colors cursor-pointer"
                >
                  <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Duyệt / Sửa điểm</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="hidden md:block overflow-x-auto">
          <table
            data-testid="student-progress-table"
            className="w-full text-left border-collapse text-xs sm:text-sm"
          >
            <thead>
              <tr className="border-b border-border bg-surface-2/60 text-xs font-semibold text-ink-muted">
                <th scope="col" className="py-3 pl-4 pr-3 sm:pl-5">Học viên</th>
                <th scope="col" className="py-3 px-3 whitespace-nowrap">Trạng thái</th>
                <th scope="col" className="py-3 px-3 whitespace-nowrap">Điểm</th>
                <th scope="col" className="py-3 px-3">Kỹ năng yếu</th>
                <th scope="col" className="py-3 px-3">Nhận xét GV</th>
                <th scope="col" className="py-3 pl-3 pr-4 sm:pr-5 text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredStudents.map((st, idx) => {
                const latestSub = findLatestSubmissionForStudent(st, submissionsList);
                const badge = resolveProgressBadge(st, latestSub);
                const BadgeIcon = badge.icon;
                const weakSkills = deriveStudentWeakSkills(st, latestSub);
                const isUnsubmitted = !st.status || st.status === 'Chưa nộp';
                const hasAiDraft =
                  latestSub?.aiGrading?.status === 'graded' && !latestSub.teacherReviewedAt;
                const displayComment = latestSub?.teacherComment || st.teacherComment || st.feedback || '';
                const rowKey = st.id || String(idx);

                return (
                  <tr
                    key={rowKey}
                    data-testid={`progress-row-${rowKey}`}
                    className="hover:bg-surface-2/40 transition-colors align-top"
                  >
                    <td className="py-3 pl-4 pr-3 sm:pl-5 whitespace-nowrap">
                      <div className="font-semibold text-ink">{st.name}</div>
                      <div className="text-xs text-ink-muted tabular-nums">
                        {st.studentCode} · {st.hskLevel || 'HSK 1'}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        data-testid={`progress-status-${rowKey}`}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                      >
                        <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                      {isUnsubmitted ? (
                        <span className="text-ink-subtle">—</span>
                      ) : (
                        <div className="space-y-0.5">
                          <div
                            data-testid={`progress-score-${rowKey}`}
                            className="font-bold text-ink"
                          >
                            {st.totalPoints}/100
                          </div>
                          {hasAiDraft && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                              <Sparkles className="w-3 h-3" aria-hidden="true" />
                              AI nháp: {latestSub.aiGrading?.averageScore ?? 0}đ
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[16rem]">
                      {weakSkills.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {weakSkills.map((skill) => (
                            <span
                              key={skill}
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                isUnsubmitted
                                  ? 'bg-surface-2 text-ink-muted'
                                  : 'bg-accent-soft text-accent'
                              }`}
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-success">Ổn định</span>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[15rem]">
                      <p
                        data-testid={`progress-comment-${rowKey}`}
                        className="text-xs text-ink-muted line-clamp-2 leading-snug"
                      >
                        {displayComment || '—'}
                      </p>
                    </td>
                    <td className="py-3 pl-3 pr-4 sm:pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        data-testid={`progress-review-btn-${rowKey}`}
                        onClick={() => onOpenReviewModal(st, latestSub)}
                        className="inline-flex items-center gap-1 min-h-8 px-2.5 py-1 rounded-lg bg-primary-soft hover:bg-primary text-primary hover:text-on-primary text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Duyệt / Sửa điểm</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
};
