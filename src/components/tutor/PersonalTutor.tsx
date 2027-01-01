import { missions } from "../../data/cityMissions";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Headphones, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import type { SrsWordRecord } from '../../utils/hskStudyHelpers';
import { cancelChineseSpeech, getSlowSpeechRate, speakChineseAsync } from '../../utils/speech';
import { applyTutorProgress, readTutorProgress, rememberPractice, tutorKey, tutorUpdated, type TutorProgress } from '../../utils/tutorProgress';
import { answerMode, makeSession, retryMisses, shortMeaning, type TutorWord } from '../../utils/tutorSession';
import { cities } from '../toys/collection';
import { Phrase, TutorWriting } from './TutorWriting';
import { levelDeck } from '../../utils/tutorLevels';
import { soundReview } from '../../utils/soundReview';
import { practiceKey } from '../../utils/readingContexts';
import { tutorPlan, deckHistory, skillReviews, skills } from '../../utils/tutorCoach';
import { ReviewPairs } from './ReviewPairs';
import { summarizeRound } from '../../utils/roundReview';
import { TutorSync } from './TutorSync';
import './tutor.css';

const labels: Record<string, string> = {
  listening: 'nghe', reading: 'đọc', writing: 'viết', grammar: 'ngữ pháp', vocabulary: 'từ vựng', speaking: 'nói',
};
type Props = { quick?: boolean; slides: TutorWord[]; records: Record<string, SrsWordRecord>; level: number; focus: string };

export default function PersonalTutor(props: Props) {
  const quick = props.quick;
  const [params] = useSearchParams();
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
      <div><h1>{quick ? 'Nghe nhanh' : params.get('phut') === '5' ? 'Ôn nhanh · 5 phút' : 'Gia sư cá nhân'}</h1>
        <p>{quick ? 'Tối đa 3 từ mỗi lượt. Ưu tiên từ bạn nghe nhầm.' : params.get('phut') === '5' ? 'Ôn tối đa 5 từ rồi xem lại những từ còn nhầm.' : 'Bài ôn ngắn dựa trên những từ bạn đang học.'}</p>
      </div>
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
    <TutorRound {...props} slides={deck.words} drafts={drafts.current} key={[level, history.clearedAt, quick].join('-')} level={level}
      history={history} lock={lock} locked={locked} scope={scope}/>
  </section>;
}

function TutorRound({ quick, slides, records, level, focus, history, lock, locked, scope, drafts }: Props & {
  drafts: Map<string, string>; history: TutorProgress; lock: () => void; locked: boolean; scope: string;
}) {
  const plan = useMemo(() => {
    const answers = deckHistory(history.answers, slides);
    return tutorPlan({ ...history, answers }, level, focus);
  }, [slides, history, level, focus]);
  const { recent, weakest, passes, practice, skill, total, correct } = plan;
  const [round, setRound] = useState(() => makeSession(slides, records, history.answers, level, quick ? 'quick-listen' : skill));
  const previous = useRef({ history, slides, skill });
  useEffect(() => {
    const before = previous.current;
    if (!locked && (before.slides !== slides || before.skill !== skill ||
        (history !== before.history && JSON.stringify(history.answers) !== JSON.stringify(before.history.answers)))) {
      setRound(makeSession(slides, records, history.answers, level, quick ? 'quick-listen' : skill));
    }
    previous.current = { history, slides, skill };
  }, [locked, history, slides, records, level, skill, quick]);
  const [picks, setPicks] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [writing, setWriting] = useState(false);
  const [revealed, reveal] = useState(false);
  const [heard, setHeard] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [readInstead, setReadInstead] = useState<number[]>([]);
  const [storageError, setStorageError] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const question = round[index];
  const picked = picks[index];
  const word = question?.word;
  const { listening, reading, review } = summarizeRound(round, picks, readInstead);
  const missed = review.filter(item => item.wrong).map(item => item.question);
  const mode = question && answerMode(question.mode, heard, revealed);
  const assisted = review.some(item => item.viaReading);
  const city = cities[level - 1];
  const memory = useMemo(() => skillReviews(deckHistory(quick
    ? history.answers.filter(a => a.mode === 'listen') : history.answers, slides)), [history, quick, slides]);
  const pending = new Set([...memory].filter(([, value]) => value.last.missed).map(([key]) => key));
  const sounds = soundReview(history.sounds);
  const writingFocus = (word: TutorWord) => {
    const row = memory.get(practiceKey(word.hanzi, word.pinyin));
    return row?.last.missed ? { focus: skills[row.last.mode], repeated: row.errors >= 2 } : { focus: skill };
  };
  const reviewDelay = !question && round.length ? Math.min(...round.map(q =>
    memory.get(practiceKey(q.word.hanzi, q.word.pinyin))?.next ?? Infinity)) - Date.now() : 0;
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

  function play(slow = false) {
    setAudioFailed(false);
    void speakChineseAsync(word.hanzi, slow ? getSlowSpeechRate() : undefined, {
      reading: word.pinyin,
      onStart: () => setHeard(true),
      onUnavailable: () => { setHeard(false); setAudioFailed(true); },
    });
  }
  function resetView() {
    cancelChineseSpeech();
    setHeard(false);
    setAudioFailed(false);
    reveal(false);
    panel.current?.focus({ preventScroll: true });
    if ((panel.current?.getBoundingClientRect().top ?? 0) < 66) panel.current?.scrollIntoView({ block: 'start' });
  }
  function answer(hanzi: string) {
    if (picked || !mode) return;
    if (question.mode === 'listen' && mode === 'meaning') setReadInstead([...readInstead, index]);
    setPicks([...picks, hanzi]);
    const saved = rememberPractice(scope, {
      word: word.hanzi, reading: word.pinyin, mode, missed: word.hanzi !== hanzi, at: Date.now(),
    });
    if (!saved) setStorageError(true);
  }
  function start(retry: boolean, onlyMissed = false) {
    const nextRound = retry ? retryMisses(round, picks, Math.random, readInstead)
      : makeSession(slides, records, readTutorProgress(scope).answers, level, quick ? 'quick-listen' : skill);
    setRound(onlyMissed ? nextRound.filter(q => pending.has(practiceKey(q.word.hanzi, q.word.pinyin))) : nextRound);
    setWriting(false);
    setStorageError(false);
    setReadInstead([]);
    setPicks([]);
    setIndex(0);
    resetView();
  }
  function tab(showWriting: boolean) {
    cancelChineseSpeech();
    // The writing prompt shows the target, so it can no longer be scored as listening.
    if (showWriting && question?.mode === 'listen' && !picked) reveal(true);
    setWriting(showWriting);
  }

  return <div className="tutor-layout" data-quick={!!quick}>
    <div className="tutor-card" onClickCapture={lock} ref={panel} tabIndex={-1}>
      {!quick && <div className="tutor-tabs">
        <button type="button" aria-pressed={!writing} onClick={() => tab(false)}>Ôn từ</button>
        <button type="button" aria-pressed={writing} disabled={!target} onClick={() => tab(true)}>
          <Sparkles size={17}/> AI chữa câu
        </button>
      </div>}
      {storageError && <p role="alert">Trình duyệt chưa lưu được kết quả. Bạn vẫn có thể làm tiếp.</p>}
      {writing && target ? <TutorWriting drafts={drafts} start={target} scope={scope} level={level} focusFor={writingFocus}
        words={round.length ? round.map(q => q.word) : [target]}/> :
        !round.length ? <p>Hãy thêm ít nhất hai từ khác nghĩa vào bộ học để ôn. <Link to="/tu-dien">Tra từ</Link></p> :
        question ? <div className="tutor-quiz" key={index}>
          <div className="tutor-count"><span>Câu {index + 1}/{round.length}</span><span>{question.reason}</span></div>
          <progress value={picks.length} max={round.length} aria-label="Số câu đã làm"/>
          <div className="tutor-prompt" aria-live="polite">
            <h2>{revealed ? 'Đọc và chọn nghĩa đúng' : { meaning: 'Từ này có nghĩa gì?', listen: 'Nghe và chọn nghĩa đúng', character: 'Chọn chữ Hán phù hợp' }[question.mode]}</h2>
            {question.mode === 'character' ? <strong>{shortMeaning(word)}</strong> : <>
              {(question.mode === 'meaning' || revealed || picked) && <strong className="font-hanzi" lang="zh-Hans">{word.hanzi}</strong>}
              <div className="tutor-actions">
                <button type="button" className={question.mode === 'listen' && !picked && !revealed ? 'tutor-next' : undefined}
                  onClick={() => play()}><Volume2 size={18}/> {heard || audioFailed ? 'Nghe lại' : 'Nghe'}</button>
                <button type="button" onClick={() => play(true)}>Nghe chậm</button>
              </div>
              {audioFailed && <p role="status" className="tutor-note">Chưa phát được âm thanh. Bạn có thể thử lại.</p>}
              {question.mode === 'listen' && !picked && (revealed ?
                <p className="tutor-note">Câu này chỉ tính vào phần đọc nghĩa.</p> :
                <button type="button" className="tutor-read" onClick={() => { cancelChineseSpeech(); reveal(true); }}>
                  Hiện chữ để đọc thay
                </button>)}
            </>}
          </div>
          <div className="tutor-answers">
            {question.choices.map((choice, i) => {
              const correct = word.hanzi === choice.hanzi;
              const mark = picked && (correct ? 'yes' : picked === choice.hanzi ? 'no' : '');
              return <button type="button" key={choice.hanzi} data-mark={mark} disabled={!!picked || !mode} onClick={() => answer(choice.hanzi)}>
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
              {!quick && <button type="button" onClick={() => tab(true)}>Đặt câu</button>}
            </div>
          </>}
        </div> :
        <div className="tutor-finish">
          <div role="status">
            {quick ? <>
              <h2>Đã ôn {round.length} từ</h2>
              {listening.total > 0 && <p>Nghe đúng {listening.correct}/{listening.total} câu</p>}
              {reading.total > 0 && <p>Đọc đúng {reading.correct}/{reading.total} câu</p>}
            </> : <h2>Đúng {reading.correct + listening.correct}/{round.length} câu</h2>}
          </div>
          {!review.length && !quick && <p>Bạn đã nhớ hết từ trong lượt này. Thử dùng một từ để đặt câu nhé!</p>}
          {!review.length && reviewDelay > 0 && Number.isFinite(reviewDays) && !storageError &&
            <p className="tutor-note">Ôn lại nhóm từ này sau {reviewDays} ngày. Từ nhớ tốt sẽ được ôn thưa dần.</p>}
          {!review.length && reviewDelay <= 0 && !storageError &&
            <p className="tutor-note">Một số từ còn kỹ năng khác đến lượt ôn. Chọn “Bài ôn mới” để luyện tiếp.</p>}
          <div className="tutor-actions">
            {!!review.length && <button type="button" className="tutor-next" onClick={() => start(true)}>
              <RotateCcw size={18}/> {assisted ? 'Ôn lại ' + review.length + ' câu' : 'Ôn ' + missed.length + ' câu sai'}
            </button>}
            <button type="button" onClick={() => start(false)}>Bài ôn mới</button>
            {quick ? <Link to="/?muc=ke-hoach" replace>Về kế hoạch hôm nay</Link> :
              <button type="button" onClick={() => tab(true)}>{missed.length ? 'Đặt câu với từ sai' : 'Thử đặt câu'}</button>}
          </div>
          {review.length > 0 && <ReviewPairs items={review}/>}
        </div>}
    </div>
    {quick ? <div className="tutor-quick-footer">
      <Link to="/?muc=gia-su" replace>Về gia sư cá nhân</Link>
      <TutorSync scope={scope}/>
    </div> : <section className="tutor-guide" aria-label="Gợi ý ôn tập">
      <Link className="tutor-quick-link" to="/?muc=gia-su&on=nghe"><Headphones size={18}/> Nghe nhanh · 1 phút</Link>
      <img onError={e => { e.currentTarget.hidden = true; }} src="/models/welcome.webp" alt="" width="90" height="78"/>
      <h2>Ưu tiên {labels[skill]}</h2>
      <p>{practice ? 'Bạn nhầm ' + practice.missed + '/' + practice.total + ' câu ' +
        ({ listen: 'nghe', character: 'chọn chữ Hán', meaning: 'chọn nghĩa' })[practice.mode] +
        ' gần đây. Gia sư sẽ tăng luyện phần này trong bài tiếp theo.' : weakest ? 'Bạn làm đúng ' + weakest.correct + '/' + weakest.total + ' câu ' + labels[weakest.skill] +
        ' trong các đề gần đây. Đây là kỹ năng cần ôn nhất.' :
        'Bài ôn ưu tiên từ vừa nhầm, thẻ khó và thẻ đến hạn, sau đó chọn từ theo cấp HSK trong bộ học.'}</p>
      {pending.size > 0 && <div className="tutor-note" data-testid="tutor-pending-skills">
        <p>Còn {pending.size} từ cần ôn. Gia sư sẽ hỏi lại đúng phần bạn đã nhầm.</p>
        {[...memory.values()].filter(row => row.last.missed && row.errors >= 2).slice(0, 3).map(row =>
          <p key={practiceKey(row.last.word, row.last.reading)} data-testid="repeat-weakness">
            {row.last.word} {row.last.reading} · {labels[skills[row.last.mode]]} · nhầm {row.errors} lần
          </p>)}
        {round.length > 0 && (!picks.length || !question) && !writing &&
          <button type="button" className="tutor-missed" onClick={() => { lock(); start(false, true); }}>
            Ôn riêng từ đã nhầm <ArrowRight size={16}/>
          </button>}
      </div>}
      {(sounds.due.length > 0 || sounds.tomorrow.length > 0) &&
        <Link to="/luyen-tap/phan-xa-thanh"><Headphones size={17}/>
          {sounds.due.length ? 'Đến hạn ôn ' + sounds.due.length + ' âm'
            : 'Ngày mai ôn lại ' + sounds.tomorrow.length + ' âm'}
        </Link>}
      {total > 0 && <div className="tutor-evidence">
        <small>Trong bộ từ này · 14 ngày qua · tối đa 30 câu</small>
        <strong>Đúng {correct}/{total} câu</strong>
        <progress aria-label="Số câu trả lời đúng gần đây" max={total} value={correct}/>
      </div>}
      <h3>Lộ trình HSK {level}</h3>
      <p>1 · {review.length ? 'Luyện lại ' + review.length + ' từ vừa nhầm' : 'Ôn ' + labels[skill]} ngay trong bài này.</p>
      <Link to="/?muc=buoi-hoc">2 · Học theo 5 bước <ArrowRight size={16}/></Link>
      <p>3 · {missions[level - 1].name} ở {city.name}. {missions[level - 1].turns[0].task}</p>
      <Link to={'/shadowing?city=' + city.model}><Headphones size={18}/> Hội thoại ở {city.name} · 3D</Link>
      <hr/>
      <Link to="/?muc=hoi-thoai">Luyện hội thoại tình huống <ArrowRight size={16}/></Link>
      <h3>Thi thử HSK {level}</h3>
      <p>{recent.length ? 'Đạt ' + passes + '/' + recent.length + ' đề gần nhất.' : 'Làm một đề có bấm giờ để tìm kỹ năng cần ôn.'}
        {recent.length === 1 && ' Hãy làm thêm một đề khác để đối chiếu.'}</p>
      <details><summary>Cách tính kết quả</summary>
        <p>Tính tối đa 3 đề khác nhau cùng cấp HSK trong 90 ngày, lấy lần làm gần nhất cho mỗi đề. Chỉ tính đề đầy đủ có bấm giờ, đã trả lời ít nhất 80% và không bật gợi ý.</p>
        <p>Điểm thi thử không dự báo điểm thi thật.</p>
      </details>
      <Link to="/luyen-tap">Luyện thi HSK <ArrowRight size={16}/></Link>
      <Link to="/?muc=tien-do">{history.examGoal?.date ? 'Lịch thi HSK ' + history.examGoal.level : 'Đặt ngày thi HSK'}</Link>
      <TutorSync scope={scope}/>
    </section>}
  </div>;
}
