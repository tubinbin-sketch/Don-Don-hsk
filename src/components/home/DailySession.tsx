import { FocusSlot } from '../layout/PomodoroTimer';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, CloudCheck, CloudOff, Volume2 } from 'lucide-react';
import { focusNext } from '../ui/focusNext';
import { cities } from '../toys/collection';
import { Link, useSearchParams } from 'react-router-dom';
import type { VocabSlide } from '../../data/chineseData';
import { useSlideCharacters } from '../../hooks/useSlideCharacters';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { recordDailyWordReview, type SrsWordRecord } from '../../utils/hskStudyHelpers';
import { answerOptions } from '../../utils/guidedStudy';
import { progressKeys } from '../../utils/learnerStorage';
import { retrySync, useSyncStatus } from '../../utils/journeyStore';
import { parseRun, type ReviewItem } from '../../utils/dailySessionState';
import { DailyResults } from './DailyResults';
import { rememberPractice, tutorKey, tutorReceived } from '../../utils/tutorProgress';
import { beginDailyRun, dailyRunKey, dailyStages, matchesDeck, readRun, runActivities, saveRun, type DailyResult, type DailyRun } from '../../utils/dailyRun';
import { SoundChallenge } from '../arena/SoundChallenge';
import { StrokeWritingStudio } from '../lesson/StrokeWritingStudio';
import { useWritingSpeed, WritingSpeed } from '../lesson/WritingSpeed';
import { DialogueLesson } from './DialogueLesson';
import './dailySession.css';

type Props = { level: number; slides: VocabSlide[]; records: Record<string, SrsWordRecord> };
type Next = (result: DailyResult) => void;

function WordCheck({ word, slides, retest, next, scope, checkpoint, nextLabel = 'Tiếp tục' }: {
  word: VocabSlide; slides: VocabSlide[]; retest: boolean; next: Next; scope: string; checkpoint: Next; nextLabel?: string;
}) {
  const field = retest ? 'hanzi' : 'meaning';
  const [choices] = useState(() => answerOptions(word, slides, field));
  const [picked, setPicked] = useState('');
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const selfCheck = choices.length < 2;
  const correct = word[field];
  const sound = () => speakChinese(word.hanzi, undefined, word.pinyin);
  function rate(answer: string) {
    if (picked || scope !== tutorKey()) return;
    setPicked(answer);
    setFailed(!rememberPractice(scope, { word: word.hanzi, reading: word.pinyin, mode: retest ? 'character' : 'meaning',
      missed: answer !== correct, at: Date.now() }));
    recordDailyWordReview(word.id, slides);
    checkpoint(answer === correct ? 'hit' : 'miss');
    focusNext(button);
  }
  return <div className="daily-check">
    <h3>{selfCheck ? 'Thử nhớ nghĩa trước khi lật thẻ' : retest ? 'Chọn chữ Hán đúng' : 'Chọn nghĩa đúng'}</h3>
    <div className="daily-prompt">
      {retest && !selfCheck ? <b>{word.meaning}</b> : <>
        <strong className="font-hanzi" lang="zh-Hans">{word.hanzi}</strong>
        <span lang="zh-Latn-pinyin">{word.pinyin}</span>
      </>}
      <button type="button" onClick={sound} aria-label="Nghe phát âm"><Volume2 size={21}/></button>
    </div>
    {selfCheck ? <details><summary>Xem nghĩa</summary><p>{word.meaning}</p>
      <div className="daily-picks">
        <button type="button" disabled={!!picked} onClick={() => rate(correct)}>Đã nhớ</button>
        <button type="button" disabled={!!picked} onClick={() => rate(' ')}>Chưa nhớ</button>
      </div></details> : <div className="daily-picks" data-testid="daily-choices">
      {choices.map(choice => <button key={choice} type="button" disabled={!!picked} onClick={() => rate(choice)}
        lang={retest ? 'zh-Hans' : 'vi'} data-mark={picked && (choice === correct ? 'hit' : choice === picked ? 'miss' : '')}>
        {choice}
      </button>)}
    </div>}
    {picked && <>
      <p role="status"><b>{picked === correct ? 'Đúng rồi!' : 'Cùng nhớ lại nhé.'}</b>{' '}
        <span className="font-hanzi" lang="zh-Hans">{word.hanzi}</span> · {word.pinyin} · {word.meaning}</p>
      {failed && <p role="alert">Chưa lưu được kết quả ôn từ.</p>}
      <button type="button" ref={button} className="daily-next" data-testid="word-next"
        onClick={() => next(picked === correct ? 'hit' : 'miss')}>{nextLabel} <ArrowRight size={17}/></button>
    </>}
  </div>;
}

function WritePractice({ word, next }: { word: VocabSlide; next: Next }) {
  const { strokeSpeedMs, speechRate } = useWritingSpeed();
  const { characters, strokeRequest } = useSlideCharacters(word);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  return <div className="daily-writing">
    <h3>Tập viết <span className="font-hanzi" lang="zh-Hans">{word.hanzi}</span> · {word.pinyin}</h3>
    <p>{word.meaning}</p>
    {characters.length > 0 ? (
      <StrokeWritingStudio word={word.hanzi} pinyin={word.pinyin} characters={characters} strokeRequest={strokeRequest}
        activeIndex={index} onActiveIndexChange={setIndex} speechRate={speechRate} strokeSpeedMs={strokeSpeedMs}
        speedControl={<WritingSpeed value={strokeSpeedMs} />} onWordPracticed={() => setCompleted(true)}/>
    ) : <p>Chưa có nét mẫu. Bạn có thể viết từ này trên giấy.</p>}
    <button type="button" className="daily-next" data-testid="writing-next" onClick={() => next('practice')}>
      {completed ? 'Đã viết xong' : 'Sang hội thoại'} <ArrowRight size={17}/>
    </button>
  </div>;
}

function SessionStatus({ guest, empty }: { guest: boolean; empty: boolean }) {
  const status = useSyncStatus();
  if (guest) return <>Bạn có thể học tiếp trên máy này trong hôm nay.</>;
  if (empty) return <>Buổi học sẽ đồng bộ sau câu đầu tiên.</>;
  if (status === 'retry') return <span><CloudOff size={16}/> Đã lưu trên máy. <button onClick={retrySync} type="button">Thử đồng bộ lại</button></span>;
  if (status !== 'saved') return <>Đã lưu trên máy. Đang đồng bộ…</>;
  return <span><CloudCheck size={16}/> Đã đồng bộ buổi học hôm nay</span>;
}

function samePosition(a: DailyRun, b: DailyRun) {
  const content = (run: DailyRun) => JSON.stringify(parseRun({ ...run, updatedAt: undefined, expiresAt: undefined }));
  return content(a) === content(b);
}

export default function DailySession({ level, slides, records }: Props) {
  const [params] = useSearchParams();
  const extended = params.get('phut') === '30';
  const focusSlot = React.useContext(FocusSlot);
  const [key] = useState(dailyRunKey);
  const [scope] = useState(tutorKey);
  const guest = key === progressKeys.session;
  const [run, setRun] = useState(() => readRun(slides) || beginDailyRun(slides, records, level));
  const [incoming, setIncoming] = useState<DailyRun | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [repair, setRepair] = useState<{ items: ReviewItem[]; at: number } | null>(null);
  const [version, setVersion] = useState(0);
  const latest = useRef(run);
  const heading = useRef<HTMLHeadingElement>(null);
  const { task, index, cursor, count } = runActivities(run);
  const correction = repair?.items[repair.at];
  const active = correction?.task ?? task;
  const word = active && 'id' in active ? slides.find(s => s.id === active.id) : null;
  const stage = dailyStages[index];
  const changedDeck = !matchesDeck(run, slides);
  const exerciseKey = [version, run.round, run.results.length, repair?.at ?? 'normal'].join('-');

  function adopt(next: DailyRun) {
    latest.current = next;
    setVersion(n => n + 1);
    setRun(next);
    setStorageError(false);
    setIncoming(null);
    setRepair(null);
  }

  useEffect(() => {
    // A signed-in device opening a deep link must fetch the learner's position
    // before it can replace anything. An untouched first question is local only.
    if (guest && !changedDeck && !run.results.length && !readRun(slides)) {
      setStorageError(!saveRun(key, run, slides));
    }
  }, [guest, key, changedDeck, run, slides]);

  useEffect(() => {
    const refresh = () => {
      if (key !== dailyRunKey()) return;
      const remote = readRun(slides);
      if (!remote || samePosition(remote, latest.current)) return;
      if (!latest.current.results.length) adopt(remote);
      else {
        cancelChineseSpeech();
        setIncoming(remote);
      }
    };
    const changed = (event: StorageEvent) => {
      if (event.key === (guest ? key : scope)) refresh();
    };
    window.addEventListener(tutorReceived, refresh);
    window.addEventListener('storage', changed);
    refresh();
    return () => {
      window.removeEventListener(tutorReceived, refresh);
      window.removeEventListener('storage', changed);
    };
  }, [key, scope, guest, slides]);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    return () => cancelChineseSpeech();
  }, [exerciseKey, incoming, changedDeck]);

  function persist(next: DailyRun) {
    if (key !== dailyRunKey()) return;
    latest.current = next;
    const written = saveRun(key, next, slides);
    setStorageError(!written);
    if (!written) {
      const saved = readRun(slides);
      if (saved && !samePosition(saved, next) && (
        (saved.round ?? 1) > (next.round ?? 1) ||
        ((saved.round ?? 1) === (next.round ?? 1) && saved.results.length >= next.results.length)
      )) setIncoming(saved);
    }
  }
  function update(next: DailyRun) {
    persist(next);
    setRun(next);
  }
  function checkpoint(result: DailyResult) {
    // Record on grading. Leaving feedback early must not count a second attempt.
    if (correction) {
      if (result === 'hit') update({ ...run, fixed: [...(run.fixed || []), correction.index] });
    } else persist({ ...run, results: [...run.results, result] });
  }
  function advance(result: DailyResult) {
    if (repair) {
      setRepair(repair.at + 1 < repair.items.length ? { ...repair, at: repair.at + 1 } : null);
      return;
    }
    if (latest.current.results.length > run.results.length) setRun(latest.current);
    else update({ ...run, results: [...run.results, result] });
  }
  if (changedDeck) return <section className="daily-session">
    <header><h1 ref={heading} tabIndex={-1}>Buổi học hôm nay</h1></header>
    <div className="daily-panel daily-check" role="status">
      {!slides.length ? <p>Thêm từ vào bộ học để bắt đầu. <Link to="/tu-dien">Mở từ điển</Link></p> : <>
        <p>Bộ từ đã thay đổi. Mở lại buổi học để luyện đúng các thẻ hiện tại.</p>
        <button className="daily-next" type="button" onClick={() => adopt(readRun(slides) ?? beginDailyRun(slides, records, level))}>
          Học theo bộ từ mới <ArrowRight size={17}/>
        </button>
      </>}
    </div>
  </section>;
  const nextLabel = repair && repair.at + 1 === repair.items.length ? 'Xem kết quả' : 'Tiếp tục';
  const city = cities[run.level - 1] ?? cities[0];
  return <section className="daily-session" data-testid="daily-session" aria-labelledby="session-heading">
    <header>
      <h1 id="session-heading" tabIndex={-1} ref={heading}>
        {incoming ? 'Buổi học đã thay đổi' : repair ? 'Ôn lại phần còn nhầm' : task ? 'Buổi học hôm nay' : 'Kết quả buổi học'}
      </h1>
      {task && !incoming && <span><Clock3 size={17}/> {extended ? '30 phút · Học và nhập vai' : 'Khoảng 15 phút'}</span>}
    </header>
    {extended && !incoming && <div className="daily-extension">
      {task ? <p>Phần 1 · Học 5 bước trong 15 phút. Sau đó luyện hội thoại ở {city.name}.</p> :
        <Link to={'/shadowing?city=' + city.model}>Phần 2 · Nhập vai 3D ở {city.name} · 15 phút →</Link>}
    </div>}
    {task && !incoming && <div ref={focusSlot}/>}
    {task && !incoming && <ol className="daily-stages" aria-label="Năm phần của buổi học">
      {dailyStages.map((step, i) => <li key={step.title} aria-current={i === index ? 'step' : undefined} data-done={i < index}>
        <span>{i < index ? <Check size={16} aria-label="Đã qua"/> : i + 1}</span>
        <b>{i === 4 ? 'Kiểm tra' : step.title}</b><small>{step.minutes} phút</small>
      </li>)}
    </ol>}
    {storageError && !incoming && <p className="daily-notice" role="alert">Chưa lưu được vị trí mới. Hãy kiểm tra bộ nhớ và tài khoản.</p>}
    <div key={exerciseKey} className="daily-panel" data-recap={!active && !incoming}>
      {incoming ? <div className="daily-check">
        <p role="status">Bạn đã học trên một tab hoặc thiết bị khác. Mở vị trí mới để tiếp tục.</p>
        <button className="daily-next" type="button" onClick={() => adopt(incoming)}>Mở vị trí mới <ArrowRight size={17}/></button>
      </div> : <>
        {stage && <h2 className="daily-counter">Phần {index + 1}/5 · {stage.title}{count > 1 && ' · Câu ' + (cursor + 1) + '/' + count}</h2>}
        {repair && <h2 className="daily-counter">Ôn lại · Câu {repair.at + 1}/{repair.items.length}</h2>}
        {!active ? <DailyResults run={run} slides={slides} retry={items => setRepair({ items, at: 0 })}
          restart={() => update({ ...beginDailyRun(slides, records, level), round: Math.min(99999, (run.round ?? 1) + 1) })}/>
          : active.type === 'sound' ? <SoundChallenge target={active.sound} allowSkip scope={scope}
            onAnswer={missed => checkpoint(missed ? 'miss' : 'hit')} next={() => advance('skip')} nextLabel={nextLabel}/>
          : active.type === 'speak' ? <DialogueLesson scene={run.scene} level={run.level} scope={scope}
            turns={run.turns} onTurns={turns => update({ ...run, turns })}
            onScene={scene => update({ ...run, scene, turns: undefined, sceneVersion: (run.sceneVersion ?? 0) + 1 })}
            onFinish={advance}/>
          : word && active.type === 'write' ? <WritePractice word={word} next={advance}/>
          : word ? <WordCheck word={word} slides={slides} retest={correction?.reverse ?? (index === 4)}
            next={advance} nextLabel={nextLabel} checkpoint={checkpoint} scope={scope}/>
          : <button className="daily-next" type="button" onClick={() => advance('skip')}>Từ đã thay đổi · Bỏ qua</button>}
      </>}
    </div>
    {!incoming && <div className="daily-notice">{!storageError && <SessionStatus guest={guest} empty={!run.results.length && run.round === 1}/>}
      {repair ? <button type="button" onClick={() => setRepair(null)}>Về kết quả</button>
        : task && <Link to="/" replace>Tạm dừng</Link>}
    </div>}
  </section>;
}
