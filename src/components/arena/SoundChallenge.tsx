import { useEffect, useMemo, useRef, useState } from 'react';
import { focusNext } from '../ui/focusNext';
import { ArrowRight, Headphones, Snail, Volume2 } from 'lucide-react';
import { cancelChineseSpeech, getSlowSpeechRate, speakChineseAsync } from '../../utils/speech';
import { rememberSound, soundId, type SoundKey } from '../../utils/soundReview';
import { tutorKey } from '../../utils/tutorProgress';
import { contrasts, pairRound, soundPrompt, type ModelSound } from './soundPairs';
import './soundChallenge.css';

type Props = {
  target: SoundKey;
  scope: string;
  onAnswer: (missed: boolean) => void;
  next: () => void;
  nextLabel: string;
  allowSkip?: boolean;
};

export function SoundChallenge({ target, scope, onAnswer, next, nextLabel, allowSkip }: Props) {
  const [question] = useState(() => soundPrompt(target));
  const [answer, setAnswer] = useState('');
  const [heard, setHeard] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [speaking, setSpeaking] = useState('');
  const nextButton = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  useEffect(() => () => {
    generation.current++;
    cancelChineseSpeech();
  }, []);

  function play(model: ModelSound, id: string, slow = false) {
    const request = ++generation.current;
    setUnavailable(false);
    setSpeaking(id);
    void speakChineseAsync(model.hanzi, slow ? getSlowSpeechRate() : undefined, {
      reading: model.reading,
      onStart: () => { if (generation.current === request) setHeard(true); },
      onUnavailable: () => { if (generation.current === request) setUnavailable(true); },
    }).finally(() => { if (generation.current === request) setSpeaking(''); });
  }

  function choose(option: string) {
    if (answer || !question || !heard) return;
    const missed = option !== question.answer;
    setAnswer(option);
    setSaveError(!rememberSound(scope, target, missed));
    onAnswer(missed);
    focusNext(nextButton);
  }

  if (!question) return <button type="button" onClick={next}>Bỏ qua âm không còn trong bộ</button>;
  const pair = target.kind === 'pair';
  return <div className="sound-question" data-testid="sound-question">
    <h3>{pair ? 'Bạn nghe thấy âm nào?' : 'Bạn nghe thấy thanh nào?'}</h3>
    <div className="sound-actions">
      <button type="button" className="sound-play" data-testid="sound-play" onClick={() => play(question.target, 'model')}>
        <Headphones size={19}/>{speaking === 'model' ? 'Đang phát' : 'Nghe mẫu'}
      </button>
      <button type="button" onClick={() => play(question.target, 'slow', true)}>
        <Snail size={19}/> {speaking === 'slow' ? 'Đang phát' : 'Nghe chậm'}
      </button>
    </div>
    {unavailable && <p role="alert">Không nghe được âm mẫu. Kiểm tra âm thanh và kết nối, rồi thử lại.</p>}
    <div className="sound-answers" role="group" aria-label="Chọn âm vừa nghe">
      {question.options.map(option => <button key={option} type="button" disabled={!heard || !!answer}
        lang={pair ? 'zh-Latn-pinyin' : 'vi'} onClick={() => choose(option)}
        data-correct={answer ? option === question.answer ? 'yes' : option === answer ? 'no' : undefined : undefined}>
        {option}
      </button>)}
    </div>
    {!answer && (allowSkip || unavailable) && <button className="sound-skip" type="button" onClick={next}>Bỏ qua câu nghe</button>}
    {answer && <>
      <p role="status" className="sound-feedback">{answer === question.answer ? 'Đúng rồi!' : 'Đáp án là ' + question.answer + '.'} {question.tip}</p>
      <div className="sound-models">
        {question.models.map(model => <button type="button" key={model.hanzi} onClick={() => play(model, model.reading)}>
          <span lang="zh-Hans" className="font-hanzi">{model.hanzi}</span>
          <span><b lang="zh-Latn-pinyin">{model.reading}</b><small>{model.meaning}</small></span>
          <Volume2 size={18} aria-label="Nghe"/>
        </button>)}
      </div>
      {saveError && <p role="alert">Chưa lưu được kết quả luyện âm.</p>}
      <button ref={nextButton} type="button" className="sound-play" data-testid="sound-next" onClick={next}>
        {nextLabel}<ArrowRight size={18}/>
      </button>
    </>}
  </div>;
}

export function SoundPractice({ review, close }: { review?: SoundKey[]; close: () => void }) {
  const [scope] = useState(tutorKey);
  const [contrast, setContrast] = useState(review?.length ? '' : contrasts[0]);
  const [items, setItems] = useState(() => review?.length ? review : pairRound(contrasts[0]));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(0);
  const [misses, setMisses] = useState<SoundKey[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const target = items[index];
  const item = useMemo(() => target && soundPrompt(target), [target]);

  function start(group: string, keys: SoundKey[]) {
    cancelChineseSpeech();
    setContrast(group);
    setItems(keys);
    setPicked(0);
    setMisses([]);
    setIndex(0);
    heading.current?.focus();
  }
  return <section className="sound-lab" data-testid="sound-lab" aria-labelledby="sound-group-name">
    <div className="sound-title">
      <h3 id="sound-group-name" tabIndex={-1} ref={heading}>{contrast ? 'Phân biệt cặp âm' : 'Ôn âm dễ nhầm'}</h3>
      <button type="button" onClick={close}>Về thanh điệu</button>
    </div>
    <div className="sound-groups" role="group" aria-label="Chọn cặp âm">
      {contrasts.map(letters => <button key={letters} type="button" aria-pressed={contrast === letters}
        onClick={() => { if (letters !== contrast) start(letters, pairRound(letters)); }}>{letters}</button>)}
    </div>
    {target && item ? <>
      <p className="sound-progress" role="status">Câu {index + 1}/{items.length} · {item.label}</p>
      <SoundChallenge key={index + soundId(target)} scope={scope} target={target}
        onAnswer={missed => { setPicked(n => n + 1); if (missed) setMisses(rows => [...rows, target]); }}
        next={() => { setIndex(index + 1); heading.current?.focus(); }}
        nextLabel={index + 1 < items.length ? 'Câu tiếp' : 'Xem kết quả'}/>
    </> : <div className="sound-summary">
      <p role="status">Đúng {picked - misses.length}/{items.length} câu{picked < items.length ? ' · Bỏ qua ' + (items.length - picked) + ' câu' : ''}.</p>
      {misses.length > 0 && <p>Ngày mai, Don Don sẽ nhắc bạn ôn lại các âm đã nhầm.</p>}
      <button type="button" className="sound-play" onClick={() => start(contrast, misses.length ? misses : items)}>
        {misses.length ? 'Ôn ' + misses.length + ' câu sai' : 'Luyện lại'}
      </button>
    </div>}
  </section>;
}
