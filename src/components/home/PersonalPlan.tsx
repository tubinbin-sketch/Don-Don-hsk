import { useEffect, useState } from 'react';
import { ArrowRight, CloudCheck, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModelDialog } from '../toys/ModelDialog';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { dailyAction, evaluatePlacement, focusLabels, placement } from '../../utils/placement';
import { retrySync, useJourney, useSyncStatus, writeJourney } from '../../utils/journeyStore';
import { saveUserLearningProfile, type UserLearningProfile } from '../../utils/learningRecommendationEngine';

export function SyncNote() {
  const status = useSyncStatus();
  return <div className="journey-sync" role="status">
    {status === 'device' ? 'Đang lưu trên máy này. Đăng nhập để đồng bộ.' :
      status === 'saved' ? <><CloudCheck size={17}/> Đã đồng bộ với tài khoản</> :
      status === 'waiting' ? 'Đang đồng bộ…' :
      <>Chưa đồng bộ được. Dữ liệu vẫn ở máy này. <button type="button" onClick={retrySync}>Thử lại</button></>}
  </div>;
}

export function PersonalPlan({ due, compact = false }: { due: number; compact?: boolean }) {
  const { plan } = useJourney();
  const [open, setOpen] = useState(false);
  const action = plan && dailyAction(plan, due);
  return <div className={compact ? 'roadmap-short' : 'roadmap-full'}>
    {action && plan ? <>
      {!compact && <p>HSK {plan.level} · {plan.score}/12 câu đúng · Ưu tiên {focusLabels[plan.focus].toLowerCase()}</p>}
      <Link to={action.path}>Ngày {action.day}/7 · {action.title} <ArrowRight size={16}/></Link>
    </> : !compact && <p>Thử 12 câu để chọn bài luyện trong 7 ngày tới. Kết quả chỉ dùng để gợi ý mức học.</p>}
    {(!plan || !compact) && <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
      {plan ? 'Đánh giá lại' : 'Kiểm tra đầu vào'} {!plan && <ArrowRight size={16}/>}
    </button>}
    {!compact && <SyncNote/>}
    {open && <ModelDialog title="Kiểm tra đầu vào" close={() => setOpen(false)}><Placement close={() => setOpen(false)}/></ModelDialog>}
  </div>;
}

function Placement({ close }: { close: () => void }) {
  const [picks, set] = useState<number[]>([]);
  const [transcript, show] = useState(false);
  const [error, setError] = useState(false);
  const i = picks.length;
  const q = placement[i];
  useEffect(() => () => cancelChineseSpeech(), [i]);
  if (!q) {
    const result = evaluatePlacement(picks);
    return <div className="placement">
      <h3>Gợi ý HSK {result.level} · {result.score}/12 câu đúng</h3>
      <p>{result.score === 12 ? 'Thử đề có tính giờ để kiểm tra thêm.' : 'Nên luyện thêm phần ' + focusLabels[result.focus].toLowerCase() + '.'} Đây là mức tham khảo.</p>
      {result.score < 12 && <details><summary>Xem lại {12 - result.score} câu sai</summary>
        {placement.map((row, n) => picks[n] !== row.correct && <div key={n}>
          <strong lang="zh-Hans" className="font-hanzi">{row.text}</strong>
          <p>{row.choices[row.correct]} · {row.tip}</p>
        </div>)}
      </details>}
      <button type="button" className="study-btn primary" onClick={() => {
        if (!writeJourney({ plan: result })) { setError(true); return; }
        saveUserLearningProfile({ targetHskLevel: result.level as UserLearningProfile['targetHskLevel'], focusSkills: [result.focus] });
        close();
      }}>Dùng lộ trình 7 ngày</button>
      {error && <p role="alert">Chưa lưu được. Kiểm tra quyền lưu dữ liệu trên máy này.</p>}
    </div>;
  }
  function choose(choice: number) { show(false); set([...picks, choice]); }
  return <div className="placement" data-testid="placement">
    <p role="status">Câu {i + 1}/12 · {focusLabels[q.kind]}</p>
    <progress value={i} max={12} className="study-progress" aria-label="Số câu đã làm"/>
    {q.kind === 'listening' && <>
      <button type="button" className="study-btn" onClick={() => speakChinese(q.text, .86)}><Volume2 size={18}/> Nghe câu</button>
      <button type="button" className="guided-skip" onClick={() => show(!transcript)}>{transcript ? 'Ẩn chữ' : 'Xem chữ nếu không nghe được'}</button>
    </>}
    {(q.kind !== 'listening' || transcript) && <h3 lang="zh-Hans" className="font-hanzi">{q.text}</h3>}
    {q.choices.map((label, n) => <button key={n} type="button" className="study-btn placement-pick"
      lang={q.kind === 'writing' ? 'zh-Hans' : 'vi'} onClick={() => choose(n)}>{label}</button>)}
    <button type="button" className="guided-skip" onClick={() => choose(-1)}>Chưa biết</button>
  </div>;
}
