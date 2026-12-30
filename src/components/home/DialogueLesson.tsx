import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, MessagesSquare, Volume2 } from 'lucide-react';
import { focusNext } from '../ui/focusNext';
import { Conversation } from '../ConversationPractice';
import { currentFirebaseUid } from '../../firebaseClient';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { tutorKey } from '../../utils/tutorProgress';
import { shuffle } from '../../utils/pictureQuiz';
import type { DailyResult } from '../../utils/dailyRun';
import { sceneWord, type SceneWord } from '../toys/sceneWords';
import { Toy } from '../toys/Toy';
import { dialogueScenes, type Phrase } from './dialogueScenes';
import './dailySession.css';

type Props = {
  scene: number;
  scope: string;
  level: number;
  onScene: (index: number) => void;
  onFinish: (result: DailyResult) => void;
  independent?: boolean;
  turns?: ('hit' | 'miss')[];
  onTurns?: (turns: ('hit' | 'miss')[]) => void;
};

function Sample({ phrase: [cn, py, vi] }: { phrase: Phrase }) {
  return <button className="dialogue-sample" type="button" onClick={() => speakChinese(cn)}>
    <strong className="font-hanzi" lang="zh-Hans">{cn} <Volume2 size={19} aria-label="Nghe"/></strong>
    <span lang="zh-Latn-pinyin">{py}</span><small>{vi}</small>
  </button>;
}

function Scene({ scene, scope, level, onFinish, independent, turns = [], onTurns }: Props) {
  const row = dialogueScenes[scene];
  const [focusWord, focus] = useState<SceneWord>();
  const [wave, signal] = useState(0);
  const [ai, setAI] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [turn, setTurn] = useState(() => Math.min(turns.length, row.turns.length - 1));
  const [ready, setReady] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const [options] = useState(() => row.turns.map(({ response }, i) => {
    // The distractor answers a different question. In particular, don't offer
    // two equally sensible purchases in the supermarket.
    const other = dialogueScenes[(scene + 1) % dialogueScenes.length];
    return shuffle([response, other.turns[i].response]);
  }));
  const line = row.turns[turn];
  const [choice, choose] = useState<Phrase | undefined>(() => turns[turn] === 'hit' ? line.response :
    turns[turn] === 'miss' ? options[turn].find(p => p !== line.response) : undefined);
  const picked = focusWord && sceneWord(focusWord);
  const right = choice === line.response;
  const last = turn === row.turns.length - 1;
  const done = ai ? answered : last && !!choice;
  const reaction = ai ? (answered ? 'celebrate' : undefined) : choice && (right ? 'celebrate' : 'encourage');
  useEffect(() => () => cancelChineseSpeech(), [turn, ai]);

  function pick(key: SceneWord) {
    if (!row.words.includes(key)) return;
    const word = sceneWord(key);
    focus(key);
    signal(v => v + 1);
    speakChinese(word.hanzi, undefined, word.pinyin);
  }

  function respond(option: Phrase) {
    if (choice || scope !== tutorKey()) return;
    choose(option);
    onTurns?.([...turns.slice(0, turn), line.response === option ? 'hit' : 'miss']);
    if (line.response === option) speakChinese(option[0]);
    focusNext(next);
  }

  function advance() {
    if (scope !== tutorKey()) return;
    cancelChineseSpeech();
    if (done) onFinish('practice');
    else if (choice && !ai) {
      choose(undefined);
      setTurn(turn + 1);
      requestAnimationFrame(() => {
        const title = question.current;
        if (!title) return;
        title.focus({ preventScroll: true });
        if (title.getBoundingClientRect().top < 80) title.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
    }
  }

  return <div className="dialogue-grid">
    <div className="dialogue-visual">
      <Toy file={row.actor === 'teacher' ? 'campus' : 'jobs'} item={row.actor} setting={row.id}
        label={row.name} interactive onPick={pick} onReady={setReady} wave={wave} focusWord={focusWord} reaction={reaction}/>
      <div className="dialogue-words" role="group" aria-label="Từ trong cảnh">
        {row.words.map(word => <button type="button" key={word} aria-pressed={word === focusWord} onClick={() => pick(word)}>
          <span className="font-hanzi" lang="zh-Hans">{sceneWord(word).hanzi}</span>
        </button>)}
      </div>
      <p role="status">{picked ? <><b lang="zh-Latn-pinyin">{picked.pinyin}</b> · {picked.meaning}</>
        : ready ? 'Chạm vào đồ vật hoặc chọn từ để nghe.' : 'Chọn một từ để nghe cách đọc.'}</p>
    </div>
    <div className="dialogue-chat">
      <div className="dialogue-modes" role="group" aria-label="Cách luyện hội thoại">
        <button type="button" aria-pressed={!ai} onClick={() => setAI(false)}>Câu mẫu</button>
        <button type="button" aria-pressed={ai} onClick={() => setAI(true)}><MessagesSquare size={16}/> Hội thoại AI</button>
      </div>
      {ai ? (scope === tutorKey() && currentFirebaseUid()
        ? <Conversation situation={[row.name, ...row.turns[0].question]} level={level} onReply={() => { setAnswered(true); focusNext(next); }}/>
        : <div className="dialogue-signin">
          <Sample phrase={row.turns[0].question}/>
          <p><Link to="/dang-nhap">Đăng nhập</Link> bằng tài khoản giáo viên hoặc học viên đã vào lớp để trò chuyện với AI.</p>
          <button type="button" onClick={() => setAI(false)}>Luyện miễn phí với câu mẫu</button>
        </div>) : <>
        <h3 tabIndex={-1} ref={question}>Lượt {turn + 1}/{row.turns.length} · Chọn câu trả lời</h3>
        <Sample phrase={line.question}/>
        <div className="daily-picks" data-testid="dialogue-choices">
          {options[turn].map(option => <button key={option[0]} type="button"
            disabled={!!choice} data-mark={choice && (option === line.response ? 'hit' : option === choice ? 'miss' : '')}
            onClick={() => respond(option)}>
            <b className="font-hanzi" lang="zh-Hans">{option[0]}</b>
            <span lang="zh-Latn-pinyin">{option[1]}</span>
          </button>)}
        </div>
        {choice && <div role="status" className="dialogue-answer">
          <p>{right ? 'Đúng rồi! Hãy đọc theo.' : 'Thử nghe và nhắc lại câu phù hợp.'}</p>
          <Sample phrase={line.response}/>
        </div>}
      </>}
      {(done || (!ai && choice)) && <button type="button" className="daily-next" data-testid="dialogue-next"
        ref={next} onClick={advance}>{done ? independent ? 'Tình huống tiếp theo' : 'Sang phần kiểm tra' : 'Lượt tiếp theo'} <ArrowRight size={17}/></button>}
      {!independent && !done && <button type="button" className="sound-skip" onClick={() => onFinish('skip')}>Bỏ qua hội thoại</button>}
    </div>
  </div>;
}

export function DialogueLesson(props: Props) {
  return <section className="dialogue-lesson">
    {props.independent && <h2 className="sr-only">{dialogueScenes[props.scene].name}</h2>}
    <label>Tình huống
      <select value={props.scene} onChange={event => props.onScene(Number(event.target.value))}>
        {dialogueScenes.map(({ name, id }, i) => <option key={id} value={i}>{name}</option>)}
      </select>
    </label>
    <Scene key={props.scene} {...props}/>
  </section>;
}

export default function DialogueStudio({ level }: { level: number }) {
  const [params, setParams] = useSearchParams();
  const index = Math.max(0, dialogueScenes.findIndex(x => x.id === params.get('canh')));
  function open(scene: number) {
    setParams({ muc: 'hoi-thoai', canh: dialogueScenes[scene].id }, { replace: true });
  }
  return <section className="daily-session">
    <header><h1>Hội thoại theo tình huống</h1></header>
    <div className="daily-panel">
      <DialogueLesson independent scene={index} onScene={open} level={level} scope={tutorKey()}
        onFinish={() => open((index + 1) % dialogueScenes.length)}/>
    </div>
  </section>;
}
