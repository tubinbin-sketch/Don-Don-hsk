import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight, Clock3, RotateCcw, Volume2 } from 'lucide-react';
import { focusNext } from '../ui/focusNext';
import { Link } from 'react-router-dom';
import type { VocabSlide } from '../../data/chineseData';
import { useSlideCharacters } from '../../hooks/useSlideCharacters';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { recordDailyWordReview, type SrsWordRecord } from '../../utils/hskStudyHelpers';
import { answerOptions } from '../../utils/guidedStudy';
import { rememberPractice, tutorKey } from '../../utils/tutorProgress';
import { beginDailyRun, dailyRunKey, dailyStages, readRun, runActivities, saveRun, type DailyResult, type DailyRun } from '../../utils/dailyRun';
import { SoundChallenge } from '../arena/SoundChallenge';
import { StrokeWritingStudio } from '../lesson/StrokeWritingStudio';
import { useWritingSpeed, WritingSpeed } from '../lesson/WritingSpeed';
import { DialogueLesson } from './DialogueLesson';
import './dailySession.css';

type Props = { level: number; slides: VocabSlide[]; records: Record<string, SrsWordRecord> };
type Next = (result: DailyResult) => void;

function WordCheck({ word, slides, retest, next, scope, checkpoint }: {
  word: VocabSlide; slides: VocabSlide[]; retest: boolean; next: Next; scope: string; checkpoint: Next;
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
        onClick={() => next(picked === correct ? 'hit' : 'miss')}>Tiếp tục <ArrowRight size={17}/></button>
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

function Finished({ run, slides, restart }: { run: DailyRun; slides: VocabSlide[]; restart: () => void }) {
  const { results } = run;
  const hit = results.filter(x => x === 'hit').length;
  const miss = results.filter(x => x === 'miss').length;
  const skip = results.filter(x => x === 'skip').length;
  const review = new Set<string>();
  results.forEach((answer, i) => {
    const { task } = runActivities({ ...run, results: results.slice(0, i) });
    if (answer === 'miss' && task?.type === 'sound') review.add(task.sound.word);
    if (answer === 'miss' && task?.type === 'word') {
      const word = slides.find(x => x.id === task.id);
      if (word) review.add(word.hanzi + ' · ' + word.pinyin);
    }
  });
  return <div className="daily-finish" data-testid="daily-finish">
    <img alt="" src="/illustrations/words/cheer.webp" width="315" height="186"/>
    <h2>Kết quả buổi học</h2>
    {hit + miss > 0 && <p>Bạn trả lời đúng <strong>{hit}/{hit + miss}</strong> câu đã làm.</p>}
    {!!skip && <p>Đã bỏ qua {skip} lượt. Những lượt này không tính điểm.</p>}
    {!!review.size && <p>Đã từng nhầm trong buổi này<br/><b>{[...review].join('， ')}</b></p>}
    <div>
      <Link to="/?muc=gia-su">Ôn cùng gia sư <ChevronRight size={16}/></Link>
      <button type="button" onClick={restart}><RotateCcw size={17}/> Học lượt mới</button>
    </div>
    <Link className="daily-next" to="/" replace>Về trang chủ</Link>
  </div>;
}

export default function DailySession({ level, slides, records }: Props) {
  const [key] = useState(dailyRunKey);
  const [scope] = useState(tutorKey);
  const [run, setRun] = useState(() => readRun(slides) || beginDailyRun(slides, records, level));
  const [storageError, setStorageError] = useState(false);
  const [soundScore, setSoundScore] = useState<DailyResult>('skip');
  const heading = useRef<HTMLHeadingElement>(null);
  const { task, index, cursor, count } = runActivities(run);
  const word = task && 'id' in task ? slides.find(s => s.id === task.id) : null;
  const stage = dailyStages[index];

  useEffect(() => {
    if (slides.length) setStorageError(!saveRun(key, run));
  }, [key, run, slides.length]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    return () => cancelChineseSpeech();
  }, [run.results.length]);

  function checkpoint(result: DailyResult) {
    // A graded answer has already entered tutor history. Closing the tab on
    // feedback should resume on the next question, not grade the answer twice.
    setStorageError(!saveRun(key, { ...run, results: [...run.results, result] }));
  }
  function advance(result: DailyResult) {
    setSoundScore('skip');
    setRun({ ...run, results: [...run.results, result] });
  }
  if (!slides.length) return <p>Thêm từ vào bộ học để bắt đầu. <Link to="/tu-dien">Mở từ điển</Link></p>;
  return <section className="daily-session" data-testid="daily-session" aria-labelledby="session-heading">
    <header>
      <h1 id="session-heading" tabIndex={-1} ref={heading}>Buổi học hôm nay</h1>
      <span><Clock3 size={17}/> Khoảng 15 phút</span>
    </header>
    <ol className="daily-stages" aria-label="Năm phần của buổi học">
      {dailyStages.map((step, i) => <li key={step.title} aria-current={i === index ? 'step' : undefined} data-done={i < index}>
        <span>{i < index ? <Check size={16} aria-label="Đã qua"/> : i + 1}</span>
        <b>{i === 4 ? 'Kiểm tra' : step.title}</b><small>{step.minutes} phút</small>
      </li>)}
    </ol>
    {storageError && <p className="daily-notice" role="alert">Chưa lưu được vị trí học trên máy này.</p>}
    <div key={run.results.length} className="daily-panel">
      {stage && <h2 className="daily-counter">Phần {index + 1}/5 · {stage.title}{count > 1 && ' · Câu ' + (cursor + 1) + '/' + count}</h2>}
      {!task ? <Finished run={run} slides={slides} restart={() => setRun(beginDailyRun(slides, records, level))}/>
        : task.type === 'sound' ? <SoundChallenge target={task.sound} allowSkip scope={scope}
          onAnswer={missed => {
            const value = missed ? 'miss' : 'hit';
            checkpoint(value);
            setSoundScore(value);
          }} next={() => advance(soundScore)} nextLabel="Tiếp tục"/>
        : task.type === 'speak' ? <DialogueLesson scene={run.scene} level={run.level} scope={scope}
          onScene={scene => setRun({ ...run, scene })} onFinish={advance}/>
        : word && task.type === 'write' ? <WritePractice word={word} next={advance}/>
        : word ? <WordCheck word={word} slides={slides} retest={index === 4} next={advance} checkpoint={checkpoint} scope={scope}/>
        : <button className="daily-next" type="button" onClick={() => advance('skip')}>Từ đã thay đổi · Bỏ qua</button>}
    </div>
    {task && <p className="daily-notice">{!storageError && 'Vị trí học được lưu trên máy này đến hết ngày. '}
      <Link to="/" replace>Tạm dừng</Link></p>}
  </section>;
}
