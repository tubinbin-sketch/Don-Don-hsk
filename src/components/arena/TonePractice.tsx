import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Headphones, RotateCcw, Snail, Volume2, X } from 'lucide-react';
import { cancelChineseSpeech, getSlowSpeechRate, speakChineseAsync } from '../../utils/speech';
import { buildRound, connectedTones, optionReading, pairedTones, singleTones, toneReferences, type ToneWord } from './toneDrill';
import { readTutorProgress, tutorKey } from '../../utils/tutorProgress';
import { rememberSound, soundReview, type SoundKey } from '../../utils/soundReview';
import { SoundPractice } from './SoundChallenge';
import { soundPrompt, toneLabel } from './soundPairs';
import './tone-practice.css';

const paths = ['', 'M4 5H48', 'M4 17 Q20 22 48 3', 'M4 10 Q26 38 48 4', 'M4 4 Q16 4 48 23', 'M22 14h8'];
const names = ['', 'Cao ngang', 'Đi lên', 'Xuống rồi lên', 'Đi xuống', 'Nhẹ'];
const modes = [
  { label: 'Một âm', words: singleTones, prompt: 'Bạn nghe thấy thanh nào?' },
  { label: 'Hai âm', words: pairedTones, prompt: 'Hai âm mang thanh nào?' },
  { label: 'Đọc liền', words: connectedTones, prompt: 'Khi đọc liền, bạn nghe thấy hai thanh nào?' },
];

function Contour({ tone }: { tone: number }) {
  return <svg aria-hidden="true" viewBox="0 0 52 28" width="46" height="26">
    <path d={paths[tone]} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
  </svg>;
}

export default function TonePractice() {
  const [scope] = useState(tutorKey);
  const [practice, setPractice] = useState<SoundKey[] | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const review = soundReview(readTutorProgress(scope).sounds);
  const due = review.due.map(row => row.target).filter(soundPrompt);
  const [mode, setMode] = useState(modes[0]);
  const [round, setRound] = useState(() => buildRound(singleTones));
  const [index, setIndex] = useState(0);
  const [missed, setMissed] = useState<ToneWord[]>([]);
  const [answer, setAnswer] = useState('');
  const [playing, setPlaying] = useState('');
  const [reference, setReference] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [showWord, setShowWord] = useState(false);
  const generation = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const question = round[index];
  const count = index + Number(!!answer);
  const correct = count - missed.length;
  const finished = !question;

  useEffect(() => () => {
    generation.current++;
    cancelChineseSpeech();
  }, []);

  function stop() {
    generation.current++;
    cancelChineseSpeech();
    setPlaying('');
    setUnavailable(false);
  }
  function play(word: Pick<ToneWord, 'hanzi' | 'reading'>, id: string, speed?: number) {
    if (playing === id && id.startsWith('sample-')) return stop();
    const request = ++generation.current;
    setPlaying(id);
    setUnavailable(false);
    void speakChineseAsync(word.hanzi, speed, {
      reading: word.reading,
      onUnavailable() { if (generation.current === request) setUnavailable(true); },
    }).finally(() => { if (generation.current === request) setPlaying(''); });
  }
  function moveTo(i: number) {
    stop();
    setShowWord(false);
    setAnswer('');
    setIndex(i);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      if ((heading.current?.getBoundingClientRect().top ?? 100) < 76) {
        heading.current?.scrollIntoView({ block: 'start' });
      }
    });
  }
  function start(nextMode: typeof mode, words = nextMode.words) {
    setMode(nextMode);
    setRound(buildRound(words));
    setMissed([]);
    moveTo(0);
  }
  function choose(pattern: string) {
    if (answer) return;
    setAnswer(pattern);
    setSaveFailed(!rememberSound(scope, { kind: 'tone', word: question.word.hanzi }, pattern !== question.answer));
    if (pattern !== question.answer) setMissed(prev => [...prev, question.word]);
    requestAnimationFrame(() => {
      const button = next.current;
      if (!button) return;
      button.focus({ preventScroll: true });
      if (button.getBoundingClientRect().bottom > window.innerHeight - 90) {
        button.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  if (practice) return <section className="tone-lab" data-testid="practice-tone-drill-section">
    <SoundPractice review={practice} close={() => {
      cancelChineseSpeech();
      setPractice(null);
      requestAnimationFrame(() => heading.current?.focus());
    }}/>
  </section>;

  return <section className="tone-lab" data-testid="practice-tone-drill-section" aria-labelledby="tone-title">
    <header className="tone-top">
      <h2 id="tone-title" ref={heading} tabIndex={-1}>Luyện nghe thanh điệu</h2>
      <div role="group" aria-label="Kiểu bài nghe">
        {modes.map(m => <button key={m.label} type="button" aria-pressed={mode === m}
          onClick={() => { if (mode !== m) start(m); }}>{m.label}</button>)}
      </div>
    </header>
    <div className="sound-launch">
      <button type="button" data-testid="sound-pairs" onClick={() => { stop(); setPractice([]); }}>
        <Headphones size={18}/> Phân biệt cặp âm <ArrowRight size={16}/>
      </button>
      {due.length > 0 ? <button type="button" data-testid="sound-due" onClick={() => { stop(); setPractice(due); }}>
        Ôn {due.length} âm dễ nhầm
      </button> : <span>zh / z · ch / c · sh / s · n / l · an / ang</span>}
    </div>
    {saveFailed && <p role="alert">Chưa lưu được kết quả luyện âm.</p>}
    <div className="tone-layout">
      <div className="tone-session">
        <div className="tone-progress" aria-live="polite">
          <span>{finished ? 'Hoàn tất' : 'Câu ' + (index + 1) + ' / ' + round.length}</span>
          <div aria-hidden="true">{round.map((q, i) => <i key={q.word.hanzi}
            data-state={i < count ? missed.includes(q.word) ? 'miss' : 'hit' : i === index ? 'now' : ''}/>)}</div>
          <span>{correct} đúng</span>
        </div>
        {finished ? <div className="tone-summary" role="status">
          <img alt="" src="/illustrations/words/cheer.webp" width="220" height="132"/>
          <h3>Bạn nghe đúng {correct}/{round.length} câu</h3>
          {!!missed.length && <p>Cần luyện thêm {missed.map(w => w.hanzi + ' (' + w.reading + ')').join(', ')}.</p>}
          {!!missed.length && !saveFailed && <p>Ngày mai, Don Don sẽ gợi ý ôn lại các âm này.</p>}
          <div className="tone-controls">
            {!!missed.length && <button type="button" className="tone-main" onClick={() => start(mode, missed)}>
              <Headphones size={18}/> Ôn {missed.length} câu sai
            </button>}
            {mode !== modes[2] && !missed.length && <button type="button" className="tone-main" onClick={() => start(mode === modes[0] ? modes[1] : modes[2])}>
              {mode === modes[0] ? 'Luyện hai âm' : 'Luyện đọc liền'} <ArrowRight size={18}/>
            </button>}
            <button type="button" onClick={() => start(mode)}><RotateCcw size={17}/> Làm lại từ đầu</button>
          </div>
        </div> : <>
          <div className="tone-listen">
            <div>
              <h3>{mode.prompt}</h3>
              <div className="tone-controls">
                <button className="tone-main" type="button" data-testid="tone-play" onClick={() => play(question.word, 'normal')}>
                  <Volume2 size={20}/> {playing === 'normal' ? 'Đang phát' : 'Nghe mẫu'}
                </button>
                <button type="button" onClick={() => play(question.word, 'slow', getSlowSpeechRate())}>
                  <Snail size={18}/> {playing === 'slow' ? 'Đang phát' : 'Nghe chậm'}
                </button>
              </div>
              {showWord || answer || unavailable
                ? <p className="tone-word"><b className="font-hanzi" lang="zh-Hans">{question.word.hanzi}</b> · {question.word.meaning}</p>
                : <button className="tone-reveal" type="button" onClick={() => setShowWord(true)}>Gợi ý chữ Hán</button>}
            </div>
          </div>
          {unavailable && <p className="tone-warning" role="alert">Không phát được âm mẫu. Kiểm tra mạng rồi nhấn nghe lại.</p>}
          <div className="tone-choices" role="group" aria-label="Chọn thanh điệu">
            {question.options.map(option => {
              const right = !!answer && option === question.answer;
              const wrong = answer === option && !right;
              return <button key={option} type="button" disabled={!!answer}
                data-testid={'tone-option-' + option} data-mark={right ? 'right' : wrong ? 'wrong' : ''}
                onClick={() => choose(option)}>
                <span className="tone-lines">{option.split('-').map((t, i) => <Contour key={i} tone={Number(t)}/>)}</span>
                <strong>{toneLabel(option)}</strong>
                <small>{mode === modes[0] ? names[Number(option)] : optionReading(question.word, option)}</small>
                {right ? <Check aria-label="Đúng" size={18}/> : wrong && <X aria-label="Sai" size={18}/>}
              </button>;
            })}
          </div>
          {answer && <div className="tone-result">
            <p role="status"><strong>{answer === question.answer ? 'Đúng rồi!' : 'Cùng nghe lại nhé.'} <span lang="zh-Latn">
              {question.word.citation && question.word.citation !== question.word.reading && question.word.citation + ' → '}
              {question.word.reading}</span> · {toneLabel(question.answer)}</strong>
              {question.word.tip}</p>
            <button type="button" ref={next} className="tone-main" onClick={() => moveTo(index + 1)}>
              {index + 1 === round.length ? 'Xem kết quả' : 'Câu tiếp'} <ArrowRight size={18}/>
            </button>
          </div>}
        </>}
      </div>
      <details className="tone-guide" open onToggle={e => {
        if (!e.currentTarget.open && playing.startsWith('sample-')) stop();
      }}>
        <summary><Headphones size={19} aria-hidden="true"/> Nghe đối chiếu <ChevronDown size={18}/></summary>
        <select data-testid="tone-reference" aria-label="Chọn nhóm âm mẫu" value={reference}
          onChange={e => { stop(); setReference(Number(e.target.value)); }}>
          {toneReferences.map((set, i) => <option key={set.label} value={i}>{set.label}</option>)}
        </select>
        {toneReferences[reference].words.map((w, i) => <button key={w.hanzi} type="button"
          data-testid={'tone-sample-' + (i + 1)} data-playing={playing === 'sample-' + w.hanzi}
          onClick={() => play(w, 'sample-' + w.hanzi)}>
          <Contour tone={i + 1}/>
          <b className="font-hanzi" lang="zh-Hans">{w.hanzi}</b>
          <span><strong><span lang="zh-Latn">{w.reading}</span> · {w.meaning}</strong><small>Thanh {i + 1} · {names[i + 1]}</small></span>
          <Volume2 size={19} aria-hidden="true"/>
        </button>)}
        {reference === 0 && <button type="button" data-testid="tone-sample-5"
          data-playing={playing === 'sample-ma'} onClick={() => play({ hanzi: '你忙吗？', reading: 'nǐ máng ma' }, 'sample-ma')}>
          <Contour tone={5}/>
          <b className="font-hanzi" lang="zh-Hans">吗</b>
          <span><strong><span lang="zh-Latn">ma</span> · thanh nhẹ</strong>
            <small lang="zh-Hans">你忙吗？</small><small>Bạn bận không?</small>
          </span>
          <Volume2 size={19} aria-hidden="true"/>
        </button>}
      </details>
    </div>
    {finished && unavailable && <p className="tone-warning" role="alert">Không phát được âm mẫu. Kiểm tra mạng rồi nhấn nghe lại.</p>}
  </section>;
}
