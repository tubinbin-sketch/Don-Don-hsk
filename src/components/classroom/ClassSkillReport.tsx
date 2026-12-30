import { useMemo, useState } from 'react';
import type { ClassStudent, ClassSubmissionRecord } from './classroomRosterData';
import type { UploadedAssignmentPackage } from '../../utils/assignmentParser';
import { classSkillReport, reviewAssignment } from '../../utils/classSkillReport';
import { getLocalDayKey } from '../../utils/storageService';

type Props = {
  active: UploadedAssignmentPackage;
  students: ClassStudent[];
  submissions: ClassSubmissionRecord[];
  teacher: string;
  busy: boolean;
  onPublish: (assignment: UploadedAssignmentPackage) => void;
};

export function ClassSkillReport({ active, students, submissions, teacher, onPublish, busy }: Props) {
  const report = useMemo(() => classSkillReport(active, students, submissions), [active, students, submissions]);
  const [draft, edit] = useState(false);
  const [title, setTitle] = useState(() => ('Ôn tập · ' + active.sessionTitle).slice(0, 110));
  const [due, setDue] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);
  const { skills, retry } = report;
  const selected = retry.filter(q => !skipped.includes(q.skill + q.id));
  return <section className="p-4 md:p-6 rounded-3xl bg-surface border border-border space-y-4" data-testid="class-skills">
    <header>
      <h3 className="font-semibold text-lg text-ink">Kỹ năng cần ôn của lớp</h3>
      {active.id && <p className="text-sm text-ink-muted mt-1 wrap-anywhere">{active.sessionTitle}</p>}
    </header>
    {skills.length ? <>
      <p className="text-sm text-ink-muted">Tính theo bài nộp gần nhất của {report.students} học viên ở đề này.
        Chỉ tính câu đã trả lời và có đáp án. Không tính tự luận.</p>
      <div className="grid sm:grid-cols-3 gap-3">
        {skills.map(row => <div key={row.label} className="p-4 rounded-2xl bg-surface-2 space-y-2">
          <h4 className="font-semibold">{row.label}</h4>
          <p>{row.total - row.missed}/{row.total} câu đúng</p>
          <progress className="w-full h-2 accent-primary" aria-label={'Số câu đúng · ' + row.label}
            max={row.total} value={row.total - row.missed}/>
        </div>)}
      </div>
      {retry.length === 0 ? <p>Chưa có câu sai cần ôn lại.</p> : <>
        <p className="text-sm">Nên ôn <b>{skills[0].label.toLowerCase()}</b>. Học viên trả lời sai {skills[0].missed}/{skills[0].total} câu thuộc phần này.</p>
        <button type="button" data-testid="support-preview" aria-expanded={draft} onClick={() => edit(!draft)}
          className="min-h-11 px-4 rounded-xl font-semibold text-primary-text bg-primary-soft cursor-pointer">
          {draft ? 'Đóng bản nháp' : 'Soạn bài bổ trợ'}
        </button>
        {draft && <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          if (busy || !selected.length || !title.trim()) return;
          onPublish(reviewAssignment(active, selected, { teacher, title, due }));
        }}>
          <fieldset className="space-y-2">
            <legend className="font-semibold">Chọn câu luyện lại</legend>
            {retry.map(q => {
              const key = q.skill + q.id;
              return <label key={key} className="flex gap-3 items-center p-3 bg-surface-2 rounded-xl cursor-pointer">
                <input type="checkbox" checked={!skipped.includes(key)} onChange={e => setSkipped(e.target.checked
                  ? skipped.filter(x => x !== key) : [...skipped, key])}/>
                <span className="flex-1 wrap-anywhere">{q.text || q.word}</span>
                <small>{q.errors}/{q.count} sai</small>
              </label>;
            })}
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2 text-sm font-medium">
            <label className="grid gap-1">Tên bài
              <input value={title} maxLength={110} required onChange={e => setTitle(e.target.value)}
                className="rounded-xl p-3 border border-border text-base bg-surface text-ink min-w-0"/>
            </label>
            <label className="grid gap-1">Hạn nộp (tùy chọn)
              <input type="date" value={due} min={getLocalDayKey()} onChange={e => setDue(e.target.value)}
                className="rounded-xl p-3 border border-border text-base bg-surface text-ink min-w-0"/>
            </label>
          </div>
          <p className="text-sm">Khi giao, bài bổ trợ sẽ trở thành bài hiện tại của cả lớp.</p>
          <button type="submit" disabled={!selected.length || !title.trim() || busy}
            className="min-h-11 px-4 rounded-xl text-sm font-semibold text-on-primary bg-primary hover:bg-primary-hover disabled:opacity-60 cursor-pointer">
            Giao {selected.length} câu cho cả lớp
          </button>
        </form>}
      </>}
    </> : <p className="text-sm text-ink-muted">{active.id
      ? 'Cần bài nộp của học viên trong lớp và đáp án của đề hiện tại để tổng hợp. Câu bỏ trống và tự luận không được tính.'
      : 'Chưa có đề đang giao. Hãy giao bài để xem kỹ năng cần ôn.'}</p>}
  </section>;
}
