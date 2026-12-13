import { ConversationPractice } from '../ConversationPractice';
import { useEffect, useState } from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { missions, matchReply } from '../../data/cityMissions';
import { cancelChineseSpeech, describeSpeechFailure, speakChinese } from '../../utils/speech';
import { readPassport, updatePassport } from '../../utils/passport';
import { usePronunciationPractice } from '../PronunciationPracticeWidget';
import { cities } from './collection';
import { ModelDialog } from './ModelDialog';
import { usePassport } from './DonDonCloset';

export function MissionLauncher({ stop }: { stop: () => void }) {
  const [open, setOpen] = useState(false);
  const { stamps } = usePassport();
  const [index, setIndex] = useState(0);
  return <><div className="mission-launch">
    <select value={index} aria-label="Chọn tình huống" onChange={e => setIndex(Number(e.target.value))}>
      {cities.map((c, i) => <option key={c.model} value={i}>{stamps.includes(i) ? '✓ ' : ''}{c.name} · {missions[i].name}</option>)}
    </select>
    <button type="button" className="study-btn primary" onClick={() => { stop(); setOpen(true); }}>Nhập vai</button>
    {open && <ModelDialog title={cities[index].name + ' · ' + missions[index].name} close={() => setOpen(false)}>
      <CityMission index={index} done={() => setOpen(false)} />
    </ModelDialog>}
  </div><ConversationPractice stop={stop}/></>;
}

export function CityMission({ index, done }: {index: number; done: () => void}) {
  const [turn, setTurn] = useState(0);
  const [prize, setPrize] = useState('');
  const mission = missions[index];
  function advance() {
    if (turn + 1 === mission.turns.length) {
      const already = readPassport().stamps.includes(index);
      const next = updatePassport({ kind: 'stamp', index });
      setPrize(!next ? 'Chưa lưu được dấu trên máy này.' : already ? 'Bạn đã có dấu này.' : 'Bạn nhận 10 xu và một mô hình kỷ niệm để đặt lên bàn trong Phòng học!');
    }
    setTurn(turn + 1);
  }
  useEffect(() => () => cancelChineseSpeech(), [turn]);
  return <div className="city-mission">
    <img width="115" height="108" src={'/models/' + cities[index].model + '.webp'} loading="lazy" alt=""/>
    {turn < mission.turns.length ?
      <Turn key={turn} row={mission.turns[turn]} next={advance} title={mission.role + ' · ' + (turn + 1) + '/3'} /> :
      <div className="don-reward" role="status"><h3>Hoàn thành {cities[index].name}</h3>
        <p>{prize}</p><button type="button" className="study-btn primary" onClick={done}>Hoàn tất</button></div>}
  </div>;
}

function Turn({ row, title, next }: {
  row: (typeof missions)[number]['turns'][number]; title: string; next: () => void;
}) {
  const [text, setText] = useState('');
  const [hint, setHint] = useState(false);
  const [checked, setChecked] = useState(false);
  const speak = usePronunciationPractice(row.sample, row.pinyin, undefined, res => {
    setText(res.transcript); setChecked(true);
  });
  const passed = checked && matchReply(row, text);
  return <>
    <p>{title}</p>
    <button type="button" className="model-example" disabled={speak.isRecording} onClick={() => speakChinese(row.prompt, .83)}>
      <span className="font-hanzi" lang="zh-Hans">{row.prompt} <Volume2 size={16}/></span>{row.translation}
    </button>
    <h3>{row.task}</h3>
    <form onSubmit={e => { e.preventDefault(); if (text.trim() && !speak.isRecording) setChecked(true); }}>
      <div className="mission-launch">
        <input aria-label="Câu trả lời tiếng Trung" placeholder="Gõ câu tiếng Trung…" disabled={speak.isRecording || passed} maxLength={100}
          value={text} onChange={e => { setText(e.target.value); setChecked(false); }}/>
        <button type="button" disabled={passed} className="study-btn" onClick={() => {
          cancelChineseSpeech(); setChecked(false); speak.startOrStopPractice();
        }}><Mic size={17}/>{speak.isRecording ? 'Dừng' : 'Nói'}</button>
      </div>
      {speak.error && <p role="alert">{describeSpeechFailure(speak.error)}</p>}
      <div aria-live="polite">
        {checked && <p>{passed ? 'Đúng rồi! ' : 'Chưa khớp các cách trả lời mẫu. '}{row.tip}</p>}
        {(hint || passed) && <button type="button" disabled={speak.isRecording} className="model-example" onClick={() => speakChinese(row.sample, .76)}>
          <span className="font-hanzi" lang="zh-Hans">{row.sample} <Volume2 size={16}/></span>{row.pinyin}
        </button>}
      </div>
      <footer>
        <button type="button" className="study-btn" onClick={() => setHint(!hint)} disabled={passed}>{hint ? 'Ẩn mẫu' : 'Gợi ý'}</button>
        {passed ? <button type="button" className="study-btn primary" onClick={next}>Tiếp tục</button>
          : <button className="study-btn primary" disabled={!text.trim() || speak.isRecording}>Kiểm tra</button>}
      </footer>
    </form>
  </>;
}
