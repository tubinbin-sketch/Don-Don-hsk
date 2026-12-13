import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Trophy, Volume2, X } from 'lucide-react';
import { buildRoomQuiz } from '../../utils/roomQuiz';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';

export default function RoomQuiz({ seed, onFinish, onClose }: {
  seed: string;
  onFinish?: (answers: number[]) => Promise<void>;
  onClose: () => void;
}) {
  const [round, setRound] = useState(0);
  const gameSeed = onFinish ? seed : seed + round;
  const questions = useMemo(() => buildRoomQuiz(gameSeed), [gameSeed]);
  const [missed, setMissed] = useState<number[]>([]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest' });
    return () => cancelChineseSpeech();
  }, [round]);
  const [index, setIndex] = useState(0);
  const [pick, setPick] = useState('');
  const answers = useRef<number[]>([]);
  const [scores, setScores] = useState([0, 0]);
  const [sync, setSync] = useState<'pending' | 'saved' | 'error'>();
  const turn = onFinish ? 0 : index % 2;
  const names = ['Đội Cam', 'Đội Lá'];
  const submit = async () => {
    if (!onFinish) return;
    setSync('pending');
    try { await onFinish(answers.current); setSync('saved'); }
    catch { setSync('error'); }
  };
  const close = <button type="button" className="study-icon" aria-label="Đóng trận đấu" onClick={onClose}><X size={18} /></button>;
  if (index === questions.length) return (
    <section ref={panel} className="room-game room-result study-panel">
      {close}
      <Trophy size={40} className="mx-auto text-primary" />
      <h2>{onFinish ? 'Bạn đúng ' + scores[0] + '/6 câu' : scores[0] === scores[1] ? 'Hai đội hòa nhau!' : names[scores[0] > scores[1] ? 0 : 1] + ' chiến thắng!'}</h2>
      <p role="status">{!onFinish ? 'Đội Cam ' + scores.join(' – ') + ' Đội Lá' :
        sync === 'saved' ? 'Đã gửi kết quả vào phòng.' : sync === 'error' ? 'Chưa gửi được điểm.' : 'Đang gửi điểm…'}</p>
      {missed.length > 0 && <div className="room-recap">
        <strong>Nghe lại từ chưa nhớ</strong>
        {missed.map(i => {
          const { word } = questions[i];
          return <button key={i} onClick={() => speakChinese(word.hanzi)}>
            <span className="font-hanzi" lang="zh-Hans">{word.hanzi}</span>
            <span>{word.pinyin} · {word.meaning}</span><Volume2 size={17}/>
          </button>;
        })}
      </div>}
      {sync === 'error' && <button className="study-btn" onClick={submit}>Gửi lại</button>}
      <button className="study-btn primary" disabled={sync === 'pending'} onClick={() => {
        answers.current = []; setRound(r => r + 1); setIndex(0); setScores([0, 0]); setSync(undefined); setMissed([]);
      }}>{onFinish ? 'Thử lại' : 'Chơi ván mới'}</button>
    </section>
  );
  const { word, choices } = questions[index];
  const last = index === questions.length - 1;
  return (
    <section ref={panel} className="room-game study-panel" data-testid="room-quiz">
      <div className="flex items-center justify-between gap-2">
        <strong aria-live="polite">{onFinish ? 'Đấu nhanh' : names[turn]} · Câu {index + 1}/6</strong>
        <span className="ml-auto">{onFinish ? scores[0] + ' điểm' : scores.join(' – ')}</span>{close}
      </div>
      <progress max={questions.length} value={index + Number(!!pick)} className="study-progress" aria-label="Tiến độ trận đấu" />
      <div className="room-word">
        <strong className="font-hanzi" lang="zh-Hans">{word.hanzi}</strong>
        <button className="study-icon" aria-label="Nghe từ" onClick={() => speakChinese(word.hanzi)}><Volume2 size={21}/></button>
      </div>
      <p className="text-center text-ink-muted">{pick ? word.pinyin : 'Chọn nghĩa tiếng Việt'}</p>
      <div className="room-answers">
        {choices.map(choice => {
          const right = choice === word.meaning;
          return <button key={choice} disabled={!!pick} className={pick && right ? 'correct' : pick === choice ? 'incorrect' : ''}
            onClick={() => {
              answers.current[index] = choices.indexOf(choice);
              setPick(choice);
              if (right) setScores(scores.map((v, i) => v + Number(i === turn)));
              else setMissed(prev => [...prev, index]);
              speakChinese(word.hanzi);
            }}>
            {choice}{pick && right ? <Check size={18}/> : pick === choice && <X size={18}/>}
          </button>;
        })}
      </div>
      <div className="room-next">
        <span role="status">{pick ? pick === word.meaning ? 'Đúng rồi! +1 điểm' : 'Đáp án là ' + word.meaning : onFinish ? 'Mỗi câu đúng được 1 điểm.' : 'Mỗi đội trả lời một câu rồi chuyền máy.'}</span>
        <button className="study-btn primary" disabled={!pick} onClick={() => {
          if (last) void submit();
          setIndex(index + 1); setPick('');
        }}>{last ? 'Xem kết quả' : onFinish ? 'Tiếp theo' : 'Đến ' + names[1 - turn]} <ArrowRight size={16}/></button>
      </div>
    </section>
  );
}
