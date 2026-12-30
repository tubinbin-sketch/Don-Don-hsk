import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, ChevronDown } from 'lucide-react';
import { validExamDate } from '../../utils/tutorHistory';
import { applyTutorProgress, readTutorProgress, tutorKey } from '../../utils/tutorProgress';
import { examPreparation } from '../../utils/examPreparation';
import './examPlan.css';

type Props = { level: number; today: string; dueByLevel: number[] };

export default function ExamPlan({ level, today, dueByLevel }: Props) {
  const [scope] = useState(tutorKey);
  const history = readTutorProgress(scope);
  const goal = history.examGoal?.date ? history.examGoal : undefined;
  const [draft, setDraft] = useState<{ level: number; date: string }>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const activeLevel = goal?.level ?? level;
  const due = dueByLevel[activeLevel] ?? 0;
  const report = examPreparation(history, activeLevel, due);
  const path = '/luyen-tap/sach/' + activeLevel;
  const dateLabel = goal ? goal.date.split('-').reverse().join('/') : '';
  const editing = draft || goal || { level, date: '' };
  const recent = report.recent.length;

  function save(clear = false) {
    if (!clear && (!validExamDate(editing.date) || editing.date < today)) {
      setError('Chọn ngày thi từ hôm nay trở đi.');
      return;
    }
    const at = Math.max(Date.now(), (history.examGoal?.at ?? 0) + 1, (history.clearedAt ?? 0) + 1);
    const examGoal = { level: clear ? activeLevel : editing.level, date: clear ? '' : editing.date, at };
    if (!applyTutorProgress(scope, { examGoal })) {
      setError('Chưa lưu được ngày thi. Hãy kiểm tra bộ nhớ của trình duyệt.');
      return;
    }
    setDraft(undefined);
    setError('');
    setStatus(clear ? 'Đã gỡ ngày thi.' : 'Đã lưu lịch thi HSK ' + examGoal.level + '.');
  }

  return <section className="exam-plan" data-testid="exam-plan">
    <header>
      <div>
        <h2><CalendarDays size={22}/> Kế hoạch thi HSK {activeLevel}</h2>
        <p>{goal ? report.dayLabel + ' · ' + dateLabel : 'Đặt ngày thi để chia số thẻ cần ôn theo từng ngày.'}</p>
      </div>
      <button type="button" aria-expanded={!!draft} onClick={() => {
        setStatus(''); setError(''); setDraft(draft ? undefined : { level: activeLevel, date: goal?.date ?? '' });
      }}>{draft ? 'Đóng' : goal ? 'Đổi lịch' : 'Đặt ngày thi'}</button>
    </header>
    {draft && <form onSubmit={e => { e.preventDefault(); save(); }}>
      <label>Cấp thi<select value={draft.level} onChange={e => setDraft({ ...draft, level: Number(e.target.value) })}>
        {[1,2,3,4,5,6].map(n => <option key={n} value={n}>HSK {n}</option>)}
      </select></label>
      <label>Ngày thi<input type="date" required value={draft.date} min={today} max="2099-12-31"
        onChange={e => setDraft({ ...draft, date: e.target.value })}/></label>
      <button type="submit">Lưu lịch</button>
      {goal && <button type="button" onClick={() => save(true)}>Gỡ ngày thi</button>}
    </form>}
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {(goal || recent > 0) && <>
      <div className="exam-evidence">
        <div>
          <h3>{recent ? 'Đạt ' + report.passes + '/' + recent + ' đề gần nhất' : 'Chưa có kết quả thi thử đủ điều kiện'}</h3>
          <p>{!recent ? 'Làm một đề có bấm giờ để biết nên ôn phần nào.'
            : recent === 1 ? 'Làm thêm một đề khác để so sánh.' : 'Xem tỉ lệ trả lời đúng theo kỹ năng.'}</p>
          {report.cards > 0 && <p>Còn {due} thẻ HSK {activeLevel} đến hạn. Ôn khoảng {report.cards} thẻ mỗi ngày để xử lý số thẻ này trước kỳ thi.</p>}
        </div>
        {!!report.totals.length && <div className="exam-skills">
          {report.totals.map(s => <Link key={s.skill} to={path + '/' + s.skill}>
            <span>{report.labels[s.skill]}</span>
            <progress aria-label={'Số câu ' + report.labels[s.skill] + ' đúng'} value={s.correct} max={s.total}/>
            <b>{s.correct}/{s.total}</b>
          </Link>)}
        </div>}
      </div>
      <div className="exam-action">
        <Link to={report.suggestion.to}>{report.suggestion.title} <ArrowRight size={17}/></Link>
        {report.cards > 0 && <Link to="/flashcard">Mở thẻ ôn tập <ArrowRight size={17}/></Link>}
      </div>
      <details><summary>Điểm này được tính thế nào? <ChevronDown size={16}/></summary>
        <p>Lấy lần gần nhất của tối đa 3 đề khác nhau cùng cấp trong 90 ngày. Mỗi đề phải có bấm giờ, làm ít nhất 80% số câu và tắt gợi ý. Điểm thi thử không dự báo điểm thi thật.</p>
      </details>
    </>}
  </section>;
}
