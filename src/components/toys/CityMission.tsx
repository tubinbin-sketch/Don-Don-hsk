import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Headphones, Mic, Undo2, Volume2 } from 'lucide-react';
import { missions, matchReply } from '../../data/cityMissions';
import { cancelChineseSpeech, describeSpeechFailure, getSlowSpeechRate, speakChineseAsync } from '../../utils/speech';
import { readPassport, updatePassport } from '../../utils/passport';
import { ConversationPractice } from '../ConversationPractice';
import { usePronunciationPractice } from '../PronunciationPracticeWidget';
import { cities } from './collection';
import { dialogueAt, mixParts, responseHint, stops, type MissionLine } from './cityDialogue';
import { ModelDialog } from './ModelDialog';
import { Toy } from './Toy';
import type { Reaction } from './actor';
import { usePassport } from './DonDonCloset';

export function MissionLauncher({ stop }: { stop: () => void }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const active = cities.findIndex(c => c.model === params.get('city'));
  const { stamps } = usePassport();
  const [index, setIndex] = useState(active < 0 ? 0 : active);
  function close() {
    if (state?.fromCityLauncher) return navigate(-1);
    const next = new URLSearchParams(params);
    next.delete('city');
    next.set('che-do', 'todaii');
    setParams(next, { replace: true });
  }
  return <><div className="mission-launch city-launcher">
    <select value={index} aria-label="Chọn tình huống" onChange={e => setIndex(Number(e.target.value))}>
      {cities.map((c, i) => <option key={c.model} value={i}>{stamps.includes(i) ? '✓ ' : ''}{c.name} · {missions[i].name}</option>)}
    </select>
    <button type="button" data-testid="city-mission-open" aria-haspopup="dialog" className="study-btn primary" onClick={() => {
      stop();
      setParams({ city: cities[index].model }, { state: { fromCityLauncher: true } });
    }}>Nhập vai 3D</button>
    {active >= 0 && <ModelDialog title={cities[active].name + ' · ' + missions[active].name} close={close}>
      <CityMission index={active} done={close} />
    </ModelDialog>}
  </div><ConversationPractice stop={stop}/></>;
}

export function CityMission({ index, done }: {index: number; done: () => void}) {
  const [turn, setTurn] = useState(0);
  const [prize, setPrize] = useState('');
  const [recorded, setRecorded] = useState(false);
  const [wave, setWave] = useState(0);
  const [reaction, setReaction] = useState<Reaction>();
  const scene = useRef<HTMLDivElement>(null);
  const mission = missions[index], stop = stops[index];
  const finished = turn === mission.turns.length;
  const partner = recorded ? stop.audio[2] : stop.partner;
  const greet = () => setWave(n => n + 1);
  function advance() {
    if (turn + 1 === mission.turns.length) {
      const already = readPassport().stamps.includes(index);
      const next = updatePassport({ kind: 'stamp', index });
      setPrize(!next ? 'Chưa lưu được dấu trên máy này.' : already ? 'Bạn đã có dấu này.' : 'Bạn nhận 10 xu và một mô hình kỷ niệm để đặt lên bàn trong Phòng học!');
    }
    setTurn(turn + 1);
  }
  useLayoutEffect(() => {
    scene.current?.closest('dialog')?.scrollTo(0, 0);
    return () => cancelChineseSpeech();
  }, [turn, recorded]);
  return <div className="city-scene" ref={scene}>
    <div className="city-modes" role="group" aria-label="Cách luyện">
      <button type="button" aria-pressed={!recorded} onClick={() => setRecorded(false)}>
        Nhập vai · {Math.min(turn + 1, mission.turns.length)}/{mission.turns.length}
      </button>
      <button type="button" aria-pressed={recorded} onClick={() => setRecorded(true)}>
        <Headphones size={16}/> Nghe và đáp
      </button>
    </div>
    {finished && !recorded ?
      <div className="don-reward" role="status">
        <img onError={e => { e.currentTarget.hidden = true; }} src={'/models/' + cities[index].model + '.webp'} width="142" alt="" />
        <h3>Hoàn thành {cities[index].name}</h3>
        <p>{prize}</p>
        <footer>
          <button type="button" className="study-btn" onClick={() => setRecorded(true)}>Luyện nghe</button>
          <button type="button" className="study-btn primary" onClick={done}>Hoàn tất</button>
        </footer>
      </div> : <>
        <p className="city-place" aria-live="polite">
          {recorded ? stop.audio[1] + ' · Bản thu' : stop.place + ' · ' + mission.role}
        </p>
        <div className="city-partner">
          <img onError={e => { e.currentTarget.hidden = true; }} alt="" src={'/models/' + cities[index].model + '.webp'} />
          <Toy file={stop.actor === 'student' || stop.actor === 'teacher' ? 'campus' : 'jobs'}
            item={stop.actor} label={partner} wave={wave} reaction={reaction} />
        </div>
        <Turn key={recorded ? 'audio' : turn} row={dialogueAt(index, turn, recorded)} recorded={recorded}
          partner={partner} greet={greet} onReaction={setReaction} next={recorded ? () => setRecorded(false) : advance}
          tryRecording={() => setRecorded(true)}/>
      </>}
  </div>;
}

function Turn({ row, recorded, partner, greet, onReaction, next, tryRecording }: {
  onReaction: (value: Reaction | undefined) => void;
  row: MissionLine; recorded: boolean; partner: string; greet: () => void; next: () => void; tryRecording: () => void;
}) {
  const [text, setText] = useState('');
  const [hint, setHint] = useState(false);
  const [checked, setChecked] = useState(false);
  const [showLine, setShowLine] = useState(!recorded);
  const [missing, setMissing] = useState(false);
  const [order] = useState(() => mixParts(row.parts));
  const [selected, setSelected] = useState<number[]>([]);
  const [pieces, setPieces] = useState(false);
  const speak = usePronunciationPractice(row.sample, row.pinyin, undefined, res => {
    setText(res.transcript); setChecked(true);
  });
  const answer = pieces ? selected.map(i => row.parts[i]).join('') : text;
  const passed = checked && matchReply(row, answer);
  useLayoutEffect(() => {
    onReaction(checked ? (passed ? 'celebrate' : 'encourage') : undefined);
  }, [checked, passed, onReaction]);
  function listen(line: string, slow = false) {
    setMissing(false);
    void speakChineseAsync(line, slow ? getSlowSpeechRate() : undefined, {
      onStart: greet, onUnavailable: () => setMissing(true),
    });
  }
  return <>
    <div className="city-bubble">
      <b>{partner}</b>
      {(showLine || passed) && <>
        <strong className="font-hanzi" lang="zh-Hans">{row.prompt}</strong>
        <span lang="zh-Latn">{row.promptReading}</span>
        <span>{row.translation}</span>
      </>}
      <div className="city-audio">
        <button type="button" disabled={speak.isRecording} onClick={() => listen(row.prompt)}><Volume2 size={17}/> Nghe</button>
        <button type="button" disabled={speak.isRecording} onClick={() => listen(row.prompt, true)}>Nghe chậm</button>
      </div>
      {recorded && !passed && <button type="button" aria-expanded={showLine} onClick={() => setShowLine(!showLine)}>
        {showLine ? 'Ẩn lời thoại' : 'Xem lời thoại'}
      </button>}
    </div>
    <form onSubmit={e => { e.preventDefault(); if (answer.trim() && !speak.isRecording) setChecked(true); }}>
      {missing && <p role="alert">
        Chưa phát được âm thanh. {recorded ? 'Bạn có thể xem lời thoại và ghép từ.' :
        <button type="button" onClick={tryRecording}>Thử bài có bản thu</button>}
      </p>}
      <h3>{recorded ? 'Đáp lại bằng tiếng Trung' : 'Đến lượt bạn'}</h3>
      <p>{row.task}</p>
      {pieces ? <>
        <div className="city-assembly">
          <span lang="zh-Hans" className="font-hanzi" aria-live="polite">{answer}</span>
          {!answer && <small>Chọn các cụm từ bên dưới</small>}
          {!passed && <button type="button" aria-label="Bỏ từ cuối" disabled={!selected.length} onClick={() => {
            setChecked(false); setSelected(selected.slice(0, -1));
          }}><Undo2 size={18}/></button>}
        </div>
        {!passed && <div className="city-parts">
          {order.map(i => <button key={i} type="button" className="font-hanzi" lang="zh-Hans"
            disabled={selected.includes(i)} onClick={() => { setChecked(false); setSelected([...selected, i]); }}>{row.parts[i]}</button>)}
        </div>}
      </> : <div className="mission-launch">
        <input aria-label="Câu trả lời tiếng Trung" placeholder="Gõ câu tiếng Trung…" disabled={speak.isRecording || passed} maxLength={100}
          value={text} onChange={e => { setText(e.target.value); setChecked(false); }}
          onKeyDown={e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.stopPropagation(); }}/>
        {!passed && <button type="button" className="study-btn" onClick={() => {
          cancelChineseSpeech(); setChecked(false); speak.startOrStopPractice();
        }}><Mic size={17}/>{speak.isRecording ? 'Dừng' : 'Nói'}</button>}
      </div>}
      {!pieces && speak.error && <p role="alert">{describeSpeechFailure(speak.error)}</p>}
      <div aria-live="polite">
        {checked && <p className="city-feedback" data-success={passed}>
          {passed && 'Đúng rồi! '}{responseHint(row, answer, pieces)}
        </p>}
        {(hint || passed) && <button type="button" disabled={speak.isRecording} className="model-example" onClick={() => listen(row.sample)}>
          <span className="font-hanzi" lang="zh-Hans">{row.sample} <Volume2 size={16}/></span>{row.pinyin}
        </button>}
      </div>
      <footer>
        {!passed && <button type="button" disabled={speak.isRecording} onClick={() => { setChecked(false); setPieces(!pieces); }}>
          {pieces ? 'Gõ / Nói' : 'Ghép từ'}
        </button>}
        {passed ? <button type="button" className="study-btn primary" onClick={next}>{recorded ? 'Về nhập vai' : 'Tiếp tục'}</button>
          : <><button type="button" onClick={() => setHint(!hint)} aria-expanded={hint}>{hint ? 'Ẩn mẫu' : 'Gợi ý'}</button>
            <button className="study-btn primary" disabled={!answer.trim() || speak.isRecording}>Kiểm tra</button></>}
      </footer>
    </form>
  </>;
}
