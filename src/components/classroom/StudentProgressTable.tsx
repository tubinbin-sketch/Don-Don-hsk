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
import { PandaMascot } from '../brand/PandaMascot';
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

type BadgeTone = 'none' | 'done' | 'support' | 'pending';

function resolveProgressBadge(
  student: ClassStudent,
  submission?: ClassSubmissionRecord
): { label: string; zh: string; tone: BadgeTone; icon: typeof CheckCircle2 } {
  if (!student.status || student.status === 'Chưa nộp') {
    return { label: 'Chưa nộp', zh: '未交', tone: 'none', icon: Clock3 };
  }
  if (submission?.teacherReviewedAt || student.status === 'Đã duyệt') {
    return { label: 'GV đã duyệt', zh: '已批', tone: 'done', icon: CheckCircle2 };
  }
  if (isStudentNeedsSupport(student)) {
    return { label: 'Cần kèm thêm', zh: '需辅导', tone: 'support', icon: AlertCircle };
  }
  return { label: 'Chờ chấm', zh: '待批', tone: 'pending', icon: PenLine };
}

const ScoreSeal: React.FC<{ score: number | undefined; empty: boolean; testId?: string }> = ({ score, empty, testId }) =>
  empty ? (
    <span className="xz-seal xz-seal-empty" aria-label="Chưa có điểm">—</span>
  ) : (
    <span
      data-testid={testId}
      className={`xz-seal ${(score ?? 0) < 60 ? 'xz-seal-low' : ''}`}
      aria-label={`${score ?? 0} trên 100 điểm`}
    >
      <span>
        {score ?? 0}
        <small>/100</small>
      </span>
    </span>
  );

export const StudentProgressTable: React.FC<StudentProgressTableProps> = ({
  studentsList,
  filteredStudents,
  submissionsList,
  onExportCsv,
  onOpenReviewModal,
  onOpenAddStudentModal,
  onResetFilters,
}) => {
  const pendingTotal = filteredStudents.filter(
    (st) => resolveProgressBadge(st, findLatestSubmissionForStudent(st, submissionsList)).tone === 'pending'
  ).length;

  return (
    <section
      data-testid="student-progress-table-section"
      aria-labelledby="student-progress-table-heading"
      className="xz-ledger"
    >
      <div className="xz-ledger-head">
        <div className="flex min-w-0 items-center gap-3">
        <PandaMascot
          mood={pendingTotal > 0 ? 'studying' : 'cheering'}
          animated
          className="h-14 w-14 shrink-0"
          title={pendingTotal > 0 ? 'Đôn Đôn đang chờ cô thầy chấm bài' : 'Đôn Đôn: đã chấm hết bài'}
        />
        <div className="min-w-0">
          <h3 id="student-progress-table-heading" className="xz-ledger-title">
            <span className="xz-zh" lang="zh-CN" aria-hidden="true">成绩册</span>
            <span>Bảng điểm học viên</span>
            <span className="text-xs font-normal text-ink-muted tabular-nums font-sans">
              ({filteredStudents.length}/{studentsList.length})
            </span>
          </h3>
          <p className="text-xs text-ink-muted mt-1">
            {pendingTotal > 0 ? (
              <>
                <strong className="text-primary">{pendingTotal} bài chờ chấm</strong> — dòng có lề son là bài cần duyệt trước.
              </>
            ) : (
              'Đôn Đôn báo: không còn bài nào chờ chấm — cả lớp đã được duyệt!'
            )}
          </p>
        </div>
        </div>
        <button
          type="button"
          onClick={onExportCsv}
          disabled={studentsList.length === 0}
          data-testid="progress-table-export-csv-btn"
          className="xz-ledger-btn"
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
        <ul data-testid="student-progress-cards" className="md:hidden">
          {filteredStudents.map((st, idx) => {
            const latestSub = findLatestSubmissionForStudent(st, submissionsList);
            const badge = resolveProgressBadge(st, latestSub);
            const BadgeIcon = badge.icon;
            const weakSkills = deriveStudentWeakSkills(st, latestSub);
            const isUnsubmitted = !st.status || st.status === 'Chưa nộp';
            const hasAiDraft =
              latestSub?.aiGrading?.status === 'graded' && !latestSub.teacherReviewedAt;
            const isPending = badge.tone === 'pending';
            const rowKey = st.id || String(idx);
            return (
              <li
                key={rowKey}
                data-testid={`progress-card-${rowKey}`}
                className={`xz-card space-y-3 ${isPending ? 'xz-row-pending' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">
                      <span className="xz-idx mr-1.5">{String(idx + 1).padStart(2, '0')}</span>
                      {st.name}
                    </div>
                    <div className="text-xs text-ink-muted tabular-nums">
                      {st.studentCode} · {st.hskLevel || 'HSK 1'}
                    </div>
                    <span className={`xz-tag xz-tag-${badge.tone} mt-2`}>
                      <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {badge.label}
                      <span className="xz-tag-zh" lang="zh-CN" aria-hidden="true">{badge.zh}</span>
                    </span>
                  </div>
                  <div className="shrink-0 text-center">
                    <ScoreSeal score={st.totalPoints} empty={isUnsubmitted} />
                    {hasAiDraft && (
                      <span className="mt-1.5 flex items-center justify-center gap-1 text-[11px] font-medium text-warning">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        AI nháp {latestSub.aiGrading?.averageScore ?? 0}đ
                      </span>
                    )}
                  </div>
                </div>
                {weakSkills.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {weakSkills.map((skill) => (
                      <span key={skill} className={`xz-chip ${isUnsubmitted ? '' : 'xz-chip-weak'}`}>
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onOpenReviewModal(st, latestSub)}
                  className={`xz-brush-btn w-full ${isPending ? 'is-urgent' : ''}`}
                >
                  <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isPending ? 'Chấm ngay' : 'Duyệt / Sửa điểm'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="hidden md:block overflow-x-auto">
          <table data-testid="student-progress-table" className="xz-table">
            <thead>
              <tr>
                <th scope="col">Học viên</th>
                <th scope="col">Trạng thái</th>
                <th scope="col" className="text-center">Điểm</th>
                <th scope="col">Kỹ năng yếu</th>
                <th scope="col">Nhận xét GV</th>
                <th scope="col" className="text-right" style={{ paddingRight: '1.25rem' }}>
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((st, idx) => {
                const latestSub = findLatestSubmissionForStudent(st, submissionsList);
                const badge = resolveProgressBadge(st, latestSub);
                const BadgeIcon = badge.icon;
                const weakSkills = deriveStudentWeakSkills(st, latestSub);
                const isUnsubmitted = !st.status || st.status === 'Chưa nộp';
                const hasAiDraft =
                  latestSub?.aiGrading?.status === 'graded' && !latestSub.teacherReviewedAt;
                const displayComment = latestSub?.teacherComment || st.teacherComment || st.feedback || '';
                const isPending = badge.tone === 'pending';
                const rowKey = st.id || String(idx);

                return (
                  <tr
                    key={rowKey}
                    data-testid={`progress-row-${rowKey}`}
                    className={isPending ? 'xz-row-pending' : undefined}
                  >
                    <td className="whitespace-nowrap">
                      <div className="flex items-baseline gap-2">
                        <span className="xz-idx">{String(idx + 1).padStart(2, '0')}</span>
                        <div>
                          <div className="font-semibold text-ink">{st.name}</div>
                          <div className="text-xs text-ink-muted tabular-nums">
                            {st.studentCode} · {st.hskLevel || 'HSK 1'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        data-testid={`progress-status-${rowKey}`}
                        className={`xz-tag xz-tag-${badge.tone}`}
                      >
                        <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {badge.label}
                        <span className="xz-tag-zh" lang="zh-CN" aria-hidden="true">{badge.zh}</span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-center">
                      <ScoreSeal
                        score={st.totalPoints}
                        empty={isUnsubmitted}
                        testId={`progress-score-${rowKey}`}
                      />
                      {hasAiDraft && (
                        <span className="mt-1.5 flex items-center justify-center gap-1 text-[11px] font-medium text-warning">
                          <Sparkles className="w-3 h-3" aria-hidden="true" />
                          AI nháp: {latestSub.aiGrading?.averageScore ?? 0}đ
                        </span>
                      )}
                    </td>
                    <td className="max-w-[16rem]">
                      {weakSkills.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {weakSkills.map((skill) => (
                            <span key={skill} className={`xz-chip ${isUnsubmitted ? '' : 'xz-chip-weak'}`}>
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-success">Ổn định</span>
                      )}
                    </td>
                    <td className="max-w-[15rem]">
                      <p data-testid={`progress-comment-${rowKey}`} className="xz-comment line-clamp-2">
                        {displayComment || '—'}
                      </p>
                    </td>
                    <td className="text-right whitespace-nowrap" style={{ paddingRight: '1.25rem' }}>
                      <button
                        type="button"
                        data-testid={`progress-review-btn-${rowKey}`}
                        onClick={() => onOpenReviewModal(st, latestSub)}
                        className={`xz-brush-btn ${isPending ? 'is-urgent' : ''}`}
                      >
                        <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isPending ? 'Chấm ngay' : 'Duyệt / Sửa điểm'}</span>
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
