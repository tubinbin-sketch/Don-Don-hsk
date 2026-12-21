import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Headphones, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import type { SrsWordRecord } from '../../utils/hskStudyHelpers';
import { cancelChineseSpeech, getSlowSpeechRate, speakChinese } from '../../utils/speech';
import { applyTutorProgress, readTutorProgress, rememberPractice, tutorKey, tutorUpdated, type TutorProgress } from '../../utils/tutorProgress';
import { makeSession, retryMisses, shortMeaning, type TutorWord } from '../../utils/tutorSession';
import { cities } from '../toys/collection';
import { Phrase, TutorWriting } from './TutorWriting';
import { levelDeck } from '../../utils/tutorLevels';
import { tutorPlan, wordMemory } from '../../utils/tutorCoach';
import { TutorSync } from './TutorSync';
import './tutor.css';

const labels: Record<string, string> = {
  listening: 'nghe', reading: 'đọc', writing: 'viết', grammar: 'ngữ pháp', vocabulary: 'từ vựng', speaking: 'nói',
};
type Props = { slides: TutorWord[]; records: Record<string, SrsWordRecord>; level: number; focus: string };

export default function PersonalTutor(props: Props) {
  const [scope] = useState(tutorKey);
  const [history, setHistory] = useState(() => readTutorProgress(scope));
  const [choice, setChoice] = useState<number>();
  const [locked, setLocked] = useState(false);
  const savedLevel = history.selected?.level ?? props.level;
  const level = choice ?? savedLevel;
  const deck = useMemo(() => levelDeck(props.slides, level), [props.slides, level]);
  const drafts = useRef(new Map<string, string>());
  const [levelFailed, setLevelFailed] = useState(false);

  useEffect(() => {
    function receive() {
      if (tutorKey() !== scope) return;
      const value = readTutorProgress(scope);
      if (value.clearedAt !== history.clearedAt) {
        drafts.current.clear();
        setLevelFailed(false);
        setChoice(undefined);
        setLocked(false);
      }
      setHistory(value);
    }
    function fromTab(e: StorageEvent) { if (e.key === scope || !e.key) receive(); }
    window.addEventListener(tutorUpdated, receive);
    window.addEventListener('storage', fromTab);
    return () => {
      window.removeEventListener(tutorUpdated, receive);
      window.removeEventListener('storage', fromTab);
    };
  }, [scope, history.clearedAt]);

  function choose(n: number) {
    setLocked(false);
    const at = Math.max(Date.now(), (history.selected?.at ?? 0) + 1, (history.clearedAt ?? 0) + 1);
    const saved = applyTutorProgress(scope, { selected: { level: n, at } });
    // A device with a slightly newer clock can win the merge. Keep the
    // learner's explicit choice on this screen and disclose the mismatch.
    setChoice(n);
    setLevelFailed(!saved);
  }
  // Once the learner interacts, a sync response must not change the word,
  // level or draft underneath them. New evidence is used in the next round.
  function lock() {
    if (!locked) { setLocked(true); setChoice(level); }
  }
  return <section className="tutor" data-testid="personal-tutor">
    <header>
      <div><h1>Gia sư cá nhân</h1><p>Bài ôn ngắn dựa trên những từ bạn đang học.</p></div>
      <select aria-label="Chọn cấp HSK để ôn" value={level} onChange={e => choose(Number(e.target.value))}>
        {[1,2,3,4,5,6].map(n => <option key={n} value={n}>HSK {n}</option>)}
      </select>
    </header>
    {deck.mixed && <p className="tutor-note">Bộ học có ít hơn hai từ HSK {level}. Lượt này sẽ ôn từ nhiều cấp trong bộ học.</p>}
    {levelFailed && <p role="alert">Chưa lưu được cấp HSK. Bạn vẫn có thể học tiếp.</p>}
    {!levelFailed && level !== savedLevel && <div className="tutor-actions tutor-change">
      <span>Cấp đã đồng bộ là HSK {savedLevel}. Bạn vẫn đang ôn HSK {level}.</span>
      <button type="button" onClick={() => { setChoice(undefined); setLocked(false); }}>Chuyển sang HSK {savedLevel}</button>
    </div>}
    <TutorRound {...props} slides={deck.words} drafts={drafts.current} key={level + '-' + (history.clearedAt ?? 0)} level={level}
      history={history} lock={lock} locked={locked} scope={scope}/>
  </section>;
}

function TutorRound({ slides, records, level, focus, history, lock, locked, scope, drafts }: Props & {
  drafts: Map<string, string>; history: TutorProgress; lock: () => void; locked: boolean; scope: string;
}) {
  const plan = useMemo(() => {
    const words = new Set(slides.map(word => word.hanzi));
    const answers = history.answers.filter(row => words.has(row.word));
    return tutorPlan({ ...history, answers }, level, focus);
  }, [slides, history, level, focus]);
  const { recent, weakest, passes, practice, skill, total, correct } = plan;
  const [round, setRound] = useState(() => makeSession(slides, records, history.answers, level, skill));
  const previous = useRef({ history, slides, skill });
  useEffect(() => {
    const before = previous.current;
    if (!locked && (before.slides !== slides || before.skill !== skill ||
        (history !== before.history && JSON.stringify(history.answers) !== JSON.stringify(before.history.answers)))) {
      setRound(makeSession(slides, records, history.answers, level, skill));
    }
    previous.current = { history, slides, skill };
  }, [locked, history, slides, records, level, skill]);
  const [picks, setPicks] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [writing, setWriting] = useState(false);
  const [revealed, reveal] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const question = round[index];
  const picked = picks[index];
  const word = question?.word;
  const missed = round.filter(({word}, i) => picks[i] && picks[i] !== word.hanzi);
  const city = cities[level - 1];
  const { memory } = wordMemory(history.answers);
  const reviewDelay = !question && round.length ? Math.min(...round.map(q =>
    memory.get(q.word.hanzi)?.next ?? Infinity)) - Date.now() : 0;
  const reviewDays = Math.max(1, Math.ceil(reviewDelay / 86400000));
  const target = word ?? missed[0]?.word ?? round[0]?.word ?? slides.find(w => /^\p{Script=Han}{1,16}$/u.test(w.hanzi));
  useEffect(() => () => cancelChineseSpeech(), []);

  // The bottom navigation overlaps the last 84px on small phones.
  useLayoutEffect(() => {
    if (!picked || writing || !next.current) return;
    next.current.focus({ preventScroll: true });
    if (next.current.getBoundingClientRect().bottom > window.innerHeight - 90) {
      next.current.scrollIntoView({ block: 'end', behavior: 'instant' });
    }
  }, [picked, writing]);

  function resetView() {
    cancelChineseSpeech();
    reveal(false);
    panel.current?.focus({ preventScroll: true });
    if ((panel.current?.getBoundingClientRect().top ?? 0) < 66) panel.current?.scrollIntoView({ block: 'start' });
  }
  function answer(hanzi: string) {
    if (picked) return;
    setPicks([...picks, hanzi]);
    setStorageError(!rememberPractice(scope, {
      word: word.hanzi, mode: question.mode, missed: word.hanzi !== hanzi, at: Date.now(),
    }));
  }
  function start(retry: boolean) {
    setRound(retry ? retryMisses(round, picks) : makeSession(slides, records, readTutorProgress(scope).answers, level, skill));
    setPicks([]);
    setIndex(0);
    resetView();
  }
  function tab(showWriting: boolean) { setWriting(showWriting); resetView(); }

  return <div className="tutor-layout">
    <div className="tutor-card" onClickCapture={lock} ref={panel} tabIndex={-1}>
      <div className="tutor-tabs">
        <button type="button" aria-pressed={!writing} onClick={() => tab(false)}>Ôn từ</button>
        <button type="button" aria-pressed={writing} disabled={!target} onClick={() => tab(true)}>
          <Sparkles size={17}/> AI chữa câu
        </button>
      </div>
      {storageError && <p role="alert">Trình duyệt chưa lưu được kết quả. Bạn vẫn có thể làm tiếp.</p>}
      {writing && target ? <TutorWriting drafts={drafts} start={target} scope={scope} level={level} focus={skill}
        words={round.length ? round.map(q => q.word) : [target]}/> :
        !round.length ? <p>Hãy thêm ít nhất hai từ khác nghĩa vào bộ học để ôn. <Link to="/tu-dien">Tra từ</Link></p> :
        question ? <div className="tutor-quiz" key={index}>
          <div className="tutor-count"><span>Câu {index + 1}/{round.length}</span><span>{question.reason}</span></div>
          <progress value={picks.length} max={round.length} aria-label="Số câu đã làm"/>
          <div className="tutor-prompt" aria-live="polite">
            <h2>{{ meaning: 'Từ này có nghĩa gì?', listen: 'Nghe và chọn nghĩa đúng', character: 'Chọn chữ Hán phù hợp' }[question.mode]}</h2>
            {question.mode === 'character' ? <strong>{shortMeaning(word)}</strong> : <>
              {(question.mode === 'meaning' || revealed || picked) && <strong className="font-hanzi" lang="zh-Hans">{word.hanzi}</strong>}
              <div className="tutor-actions">
                <button type="button" onClick={() => speakChinese(word.hanzi)}><Volume2 size={18}/> Nghe</button>
                <button type="button" onClick={() => speakChinese(word.hanzi, getSlowSpeechRate())}>Nghe chậm</button>
                {question.mode === 'listen' && !revealed && !picked &&
                  <button type="button" onClick={() => reveal(true)}>Hiện chữ</button>}
              </div>
            </>}
          </div>
          <div className="tutor-answers">
            {question.choices.map((choice, i) => {
              const correct = word.hanzi === choice.hanzi;
              const mark = picked && (correct ? 'yes' : picked === choice.hanzi ? 'no' : '');
              return <button type="button" key={choice.hanzi} data-mark={mark} disabled={!!picked} onClick={() => answer(choice.hanzi)}>
                <span aria-hidden="true">{mark === 'yes' ? <Check size={17}/> : mark === 'no' ? <X size={17}/> : 'ABCD'[i]}</span>
                {question.mode === 'character' ? <b lang="zh-Hans" className="font-hanzi">{choice.hanzi}</b> : shortMeaning(choice)}
              </button>;
            })}
          </div>
          {picked && <>
            <div role="status" className="tutor-result" data-right={picked === word.hanzi}>
              <h3>{picked === word.hanzi ? 'Đúng rồi!' : 'Cùng ghi nhớ lại nhé'}</h3>
              <p><b className="font-hanzi" lang="zh-Hans">{word.hanzi}</b> · {word.pinyin} · {word.meaning}</p>
              {word.exampleHanzi && <Phrase text={word.exampleHanzi} meaning={word.exampleMeaning}/>}
            </div>
            <div className="tutor-actions">
              <button type="button" ref={next} className="tutor-next" onClick={() => { setIndex(index + 1); resetView(); }}>
                {index + 1 === round.length ? 'Xem kết quả' : 'Câu tiếp'} <ArrowRight size={17}/>
              </button>
              <button type="button" onClick={() => tab(true)}>Đặt câu</button>
            </div>
          </>}
        </div> :
        <div className="tutor-finish" role="status">
          <h2>Đúng {round.length - missed.length}/{round.length} câu</h2>
          {missed.length ? <p>Ôn lại {missed.map(q => q.word.hanzi).join(' · ')}</p> :
            <p>Bạn đã nhớ hết từ trong lượt này. Thử dùng một từ để đặt câu nhé!</p>}
          {!missed.length && Number.isFinite(reviewDays) && !storageError &&
            <p className="tutor-note">Ôn lại nhóm từ này sau {reviewDays} ngày. Từ nhớ tốt sẽ được ôn thưa dần.</p>}
          <div className="tutor-actions">
            {!!missed.length && <button type="button" className="tutor-next" onClick={() => start(true)}>
              <RotateCcw size={18}/> Ôn {missed.length} câu sai
            </button>}
            <button type="button" onClick={() => start(false)}>Bài ôn mới</button>
            <button type="button" onClick={() => tab(true)}>{missed.length ? 'Đặt câu với từ sai' : 'Thử đặt câu'}</button>
          </div>
        </div>}
    </div>
    <aside className="tutor-guide">
      <img onError={e => { e.currentTarget.hidden = true; }} src="/models/welcome.webp" alt="" width="90" height="78"/>
      <h2>Ưu tiên {labels[skill]}</h2>
      <p>{practice ? 'Bạn nhầm ' + practice.missed + '/' + practice.total + ' câu ' +
        ({ listen: 'nghe', character: 'chọn chữ Hán', meaning: 'chọn nghĩa' })[practice.mode] +
        ' gần đây. Gia sư sẽ tăng luyện phần này trong bài tiếp theo.' : weakest ? 'Bạn làm đúng ' + weakest.correct + '/' + weakest.total + ' câu ' + labels[weakest.skill] +
        ' trong các đề gần đây. Đây là kỹ năng cần ôn nhất.' :
        'Bài ôn ưu tiên từ vừa nhầm, thẻ khó và thẻ đến hạn, sau đó chọn từ theo cấp HSK trong bộ học.'}</p>
      {total > 0 && <div className="tutor-evidence">
        <small>Trong bộ từ này · 14 ngày qua · tối đa 30 câu</small>
        <strong>Đúng {correct}/{total} câu</strong>
        <progress aria-label="Số câu trả lời đúng gần đây" max={total} value={correct}/>
      </div>}
      <Link to={'/shadowing?city=' + city.model}><Headphones size={18}/> Hội thoại ở {city.name}</Link>
      <hr/>
      <h3>Thi thử HSK {level}</h3>
      <p>{recent.length ? 'Đạt ' + passes + '/' + recent.length + ' đề gần nhất.' : 'Làm một đề có bấm giờ để tìm kỹ năng cần ôn.'}
        {recent.length === 1 && ' Hãy làm thêm một đề khác để đối chiếu.'}</p>
      <details><summary>Cách tính kết quả</summary>
        <p>Tính tối đa 3 đề khác nhau cùng cấp HSK trong 90 ngày, lấy lần làm gần nhất cho mỗi đề. Chỉ tính đề đầy đủ có bấm giờ, đã trả lời ít nhất 80% và không bật gợi ý.</p>
        <p>Điểm thi thử không dự báo điểm thi thật.</p>
      </details>
      <Link to="/luyen-tap">Luyện thi HSK <ArrowRight size={16}/></Link>
      <TutorSync scope={scope}/>
    </aside>
  </div>;
}
