import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowLeft, Check, Headphones, Volume2, Focus, Minimize } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { VocabSlide } from '../../data/chineseData';
import { useJourney } from '../../utils/journeyStore';
import { answerOptions, steps, saveStep, resumeStep } from '../../utils/guidedStudy';
import { cancelChineseSpeech, getSlowSpeechRate, speakChinese } from '../../utils/speech';
import { pictureByWord } from '../../data/pictureWords';
import { WordModel } from '../toys/WordModel';
import { ProgressiveImage } from '../ProgressiveImage';
import { outfits, readPassport, updatePassport } from '../../utils/passport';
import ToneCoach from './ToneCoach';

interface GuidedStudyProps {
  word: VocabSlide; words: VocabSlide[]; exit: () => void; next?: () => void;
  rate: (correct: boolean) => void; children: ReactNode;
}

// The workspace lasts until the learner exits. Quiz state belongs to one word.
export default function GuidedStudy(props: GuidedStudyProps) {
  const [focused, setFocused] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!focused) return;
    function leave(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return;
      if (document.querySelector('dialog[open], [role="dialog"], [data-display-mode="docked"]')) return;
      setFocused(false);
      toggle.current?.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', leave);
    return () => document.removeEventListener('keydown', leave);
  }, [focused]);
  return <GuidedWord key={props.word.id} {...props} focused={focused}
    focusButton={<button type="button" ref={toggle} className="guide-focus" data-testid="guided-focus-toggle"
      aria-pressed={focused} title={focused ? 'Thoát tập trung (Esc)' : 'Ẩn thanh điều hướng khi luyện từ'}
      onClick={() => setFocused(!focused)}>
      {focused ? <Minimize size={16} aria-hidden="true"/> : <Focus size={16} aria-hidden="true"/>}
      {focused ? 'Thoát' : 'Tập trung'}
    </button>}/>;
}

function GuidedWord({ word, words, exit, next, rate, children, focused, focusButton }:
  GuidedStudyProps & { focused: boolean; focusButton: ReactNode }) {
  const [step, setStep] = useState(() => resumeStep([word])?.step ?? 0);
  const { position } = useJourney();
  const touched = useRef(false);
  // Let a late account sync restore this word until the learner acts.
  useEffect(() => {
    if (!touched.current && position?.id === word.id && position.hanzi === word.hanzi && steps[position.step]) {
      setStep(position.step);
    }
  }, [position, word.id, word.hanzi]);
  const [listened, setListened] = useState(false);
  const [wrong, setWrong] = useState('');
  const [bonus, setBonus] = useState(false);
  const [answer, setAnswer] = useState('');
  const [choices] = useState(() => [answerOptions(word, words, 'hanzi'), answerOptions(word, words, 'meaning')]);
  const [hint, setHint] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pic = pictureByWord.get(word.hanzi);
  const finished = !!answer;
  const correct = answer === word.meaning;
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const panel = heading.current?.closest('section');
    // Keep the entire brand bar or none of it on screen, even after the image loads.
    if (panel && panel.getBoundingClientRect().top + window.scrollY < 100) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else panel?.scrollIntoView({ block: 'start', behavior: 'instant' });
    return () => cancelChineseSpeech();
  }, [step, finished, word.id]);
  function go(n: number) {
    touched.current = true;
    saveStep(word, n);
    setWrong(''); setHint(false); setListened(false); setStep(n);
  }
  const sound = (speed?: number) => {
    speakChinese(word.hanzi, speed, word.pinyin);
    if (step === 1) setListened(true);
  };
  const titles = ['Làm quen với từ mới', 'Bạn nghe thấy chữ nào?', 'Đọc từng âm', 'Viết theo thứ tự nét', 'Chọn nghĩa của từ'];
  const title = finished ? (correct ? 'Bạn đã nhớ đúng!' : 'Cùng ôn lại từ này nhé') : titles[step];
  return <section className="study-shell guided lesson-sheet" aria-label="Luyện một từ" data-testid="guided-study" data-focus-mode={focused}>
    <header>
      <button type="button" onClick={exit}><ArrowLeft size={16}/> Bài đầy đủ</button>
      <span>{finished ? 'Hoàn tất' : 'Bước ' + (step + 1) + '/5'}</span>
      {focusButton}
    </header>
    <ol aria-label="Các bước luyện từ">
      {steps.map((s, i) => <li key={s} aria-current={!finished && step === i ? 'step' : undefined}>
        <button type="button" disabled={finished || i >= step} onClick={() => go(i)}>{s}</button>
      </li>)}
    </ol>
    <h2 ref={heading} tabIndex={-1} aria-live="polite">{title}</h2>
    {step !== 1 && step !== 3 && <div className="guided-word">
      {step === 0 && pic && <div className="guided-picture">
        <ProgressiveImage src={pic.image} alt={pic.alt} width={480} height={300}/>
        <WordModel word={word.hanzi}/>
      </div>}
      <div>
        <div className="guided-hanzi">
          <span className="font-hanzi" lang="zh-Hans">{word.hanzi}</span>
          <button type="button" className="study-icon" aria-label="Nghe từ" onClick={() => sound()}><Volume2 size={20}/></button>
        </div>
        {(step === 0 || finished) && <>
          <p className="guided-meaning"><span lang="zh-Latn-pinyin">{word.pinyin}</span> · {word.meaning}</p>
          {word.exampleHanzi && <button className="model-example" type="button" onClick={() => speakChinese(word.exampleHanzi)}>
            <span lang="zh-Hans" className="font-hanzi">{word.exampleHanzi} <Volume2 size={16}/></span>
            {word.exampleMeaning}
          </button>}
        </>}
      </div>
    </div>}
    {step === 1 && <>
      <div className="guided-sound">
        <button type="button" className="study-btn primary" onClick={() => sound()}><Headphones size={20}/> Nghe từ</button>
        <button type="button" className="study-btn" onClick={() => sound(getSlowSpeechRate())}>Nghe chậm</button>
      </div>
      {listened && choices[0].length > 1 && <div className="guided-choices">
        {choices[0].map(x => <button type="button" key={x} lang="zh-Hans" className="study-btn font-hanzi"
          onClick={() => x === word.hanzi ? go(2) : setWrong(x)}>{x}</button>)}
      </div>}
      {wrong && <p role="status">Chưa đúng. Nghe lại rồi chọn chữ có âm “{word.pinyin}”.</p>}
      <button type="button" className="guided-skip" onClick={() => go(2)}>Bỏ qua phần nghe</button>
    </>}
    {step === 2 && <ProgressiveImage className="round-buddy" src={'/models/' + outfits[readPassport().outfit].model + '.webp'}
      width={64} height={60} loading="lazy" alt="" />}
    {step === 2 && <ToneCoach key={word.id} hanzi={word.hanzi} pinyin={word.pinyin} />}
    {step === 3 && <div className="lesson-workspace">{children}</div>}
    {step === 4 && !finished && (choices[1].length > 1 ?
      <div className="guided-choices">{choices[1].map(x =>
        <button type="button" key={x} className="study-btn" onClick={() => finish(x)}>{x}</button>)}</div> :
      hint ? <><p>{word.meaning}</p><div className="guided-sound">
        <button className="study-btn" onClick={() => finish(' ')}>Chưa nhớ</button>
        <button className="study-btn" onClick={() => finish(word.meaning)}>Đã nhớ</button>
      </div></> : <button className="study-btn" onClick={() => setHint(true)}>Tự nhắc nghĩa rồi xem đáp án</button>)}
    {bonus && <p className="daily-bonus">+10 xu · Mở tủ đồ Don Don ở Tổng quan</p>}
    {finished && <p role="status">{correct ? 'Đã lưu vào lịch ôn Flashcard.' : 'Đã thêm vào nhóm Hay quên để ôn lại.'}</p>}
    <footer>
      {finished ? <>
        <Link to="/" className="study-btn">Tổng quan</Link>
        {next && <button type="button" className="study-btn primary" onClick={next}>Từ tiếp theo <ArrowRight size={18}/></button>}
      </> : step !== 1 && step !== 4 && <button type="button" className="study-btn primary" onClick={() => go(step + 1)}>
        {step === 3 && <Check size={16}/>} {['Luyện nghe', '', 'Sang phần viết', 'Tự kiểm tra'][step]} <ArrowRight size={17}/>
      </button>}
      {step === 1 && choices[0].length === 1 && listened && <button className="study-btn" onClick={() => go(2)}>Luyện nói</button>}
    </footer>
  </section>;

  function finish(selected: string) {
    if (finished) return;
    if (selected === word.meaning) {
      const before = readPassport().coins;
      setBonus((updatePassport({ kind: 'lesson' })?.coins ?? 0) > before);
    }
    setAnswer(selected);
    saveStep(word, steps.length);
    rate(selected === word.meaning);
  }
}
