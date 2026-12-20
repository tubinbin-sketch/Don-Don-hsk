import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Headphones, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import type { SrsWordRecord } from '../../utils/hskStudyHelpers';
import { cancelChineseSpeech, getSlowSpeechRate, speakChinese } from '../../utils/speech';
import { readTutorProgress, recentExams, rememberPractice, tutorKey } from '../../utils/tutorProgress';
import { makeSession, retryMisses, shortMeaning, type TutorWord } from '../../utils/tutorSession';
import { cities } from '../toys/collection';
import { Phrase, TutorWriting } from './TutorWriting';
import './tutor.css';

const labels: Record<string, string> = {
  listening: 'nghe', reading: 'đọc', writing: 'viết', grammar: 'ngữ pháp', vocabulary: 'từ vựng', speaking: 'nói',
};
type Props = { slides: TutorWord[]; records: Record<string, SrsWordRecord>; level: number; focus: string };

export default function PersonalTutor(props: Props) {
  const [choice, setChoice] = useState<number>();
  const level = choice ?? props.level;
  return <section className="tutor" data-testid="personal-tutor">
    <header>
      <div><h1>Gia sư cá nhân</h1><p>Bài ôn ngắn dựa trên những từ bạn đang học.</p></div>
      <select aria-label="Chọn cấp HSK để ôn" value={level} onChange={e => setChoice(Number(e.target.value))}>
        {[1,2,3,4,5,6].map(n => <option key={n} value={n}>HSK {n}</option>)}
      </select>
    </header>
    <TutorRound {...props} key={level} level={level}/>
  </section>;
}

function TutorRound({ slides, records, level, focus }: Props) {
  const [scope] = useState(tutorKey);
  const [history] = useState(() => readTutorProgress(scope));
  const { recent, weakest, passes } = recentExams(history.exams, level);
  const skill = weakest?.skill ?? focus;
  const [round, setRound] = useState(() => makeSession(slides, records, history.answers, level, skill));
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
    <div className="tutor-card" ref={panel} tabIndex={-1}>
      <div className="tutor-tabs">
        <button type="button" aria-pressed={!writing} onClick={() => tab(false)}>Ôn từ</button>
        <button type="button" aria-pressed={writing} disabled={!target} onClick={() => tab(true)}>
          <Sparkles size={17}/> AI chữa câu
        </button>
      </div>
      {storageError && <p role="alert">Trình duyệt chưa lưu được kết quả. Bạn vẫn có thể làm tiếp.</p>}
      {writing && target ? <TutorWriting start={target} scope={scope} level={level} focus={skill}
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
          <div className="tutor-actions">
            {!!missed.length && <button type="button" className="tutor-next" onClick={() => start(true)}>
              <RotateCcw size={18}/> Ôn {missed.length} câu sai
            </button>}
            <button type="button" onClick={() => start(false)}>Bài ôn mới</button>
          </div>
        </div>}
    </div>
    <aside className="tutor-guide">
      <img onError={e => { e.currentTarget.hidden = true; }} src="/models/welcome.webp" alt="" width="90" height="78"/>
      <h2>Ưu tiên {labels[skill]}</h2>
      <p>{weakest ? 'Bạn làm đúng ' + weakest.correct + '/' + weakest.total + ' câu ' + labels[weakest.skill] +
        ' trong các đề gần đây. Đây là kỹ năng cần ôn nhất.' :
        'Bài ôn ưu tiên từ vừa nhầm, thẻ khó và thẻ đến hạn, sau đó chọn từ theo cấp HSK trong bộ học.'}</p>
      <Link to={'/shadowing?city=' + city.model}><Headphones size={18}/> Hội thoại ở {city.name}</Link>
      <hr/>
      <h3>Thi thử HSK {level}</h3>
      <p>{recent.length ? 'Đạt ' + passes + '/' + recent.length + ' đề gần nhất.' : 'Làm một đề có bấm giờ để tìm kỹ năng cần ôn.'}
        {recent.length === 1 && ' Hãy làm thêm một đề khác để đối chiếu.'}</p>
      <details><summary>Cách tính kết quả</summary>
        <p>Tính tối đa 3 đề khác nhau cùng cấp HSK trong 90 ngày, lấy lần làm gần nhất cho mỗi đề. Chỉ tính đề đầy đủ có bấm giờ, đã trả lời ít nhất 80% và không bật gợi ý.</p>
        <p>Kết quả mới được lưu trên thiết bị này. Điểm thi thử không dự báo điểm thi thật.</p>
      </details>
      <Link to="/luyen-tap">Luyện thi HSK <ArrowRight size={16}/></Link>
    </aside>
  </div>;
}
