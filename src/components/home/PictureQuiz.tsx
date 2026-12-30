import React, { useRef, useState } from 'react';
import { ArrowRight, Check, RefreshCw, Volume2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PictureWord } from '../../data/pictureWords';
import { pictureRound } from '../../utils/pictureQuiz';
import { recordStudyActivity } from '../../utils/hskStudyHelpers';
import { speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';

export function PictureQuiz({ cards, listen, onClose, showcase }: {
  showcase?: boolean;
  cards: PictureWord[];
  listen: boolean;
  onClose: () => void;
}) {
  const [questions, setQuestions] = useState(() => pictureRound(cards));
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<PictureWord | null>(null);
  const [missed, setMissed] = useState<PictureWord[]>([]);
  const [hint, setHint] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const finished = step === questions.length;
  const total = questions.length;

  function restart(retry?: PictureWord[]) {
    setQuestions(pictureRound(cards, retry));
    setStep(0);
    setMissed([]);
    setHint(false);
    setPicked(null);
    title.current?.focus();
  }

  function advance() {
    if (!picked) return;
    if (step + 1 === total) {
      recordStudyActivity([], new Date(), { type: 'other', id: listen ? 'picture-listen' : 'picture-read' });
    }
    setPicked(null);
    setStep(step + 1);
    setHint(false);
    title.current?.focus();
  }

  const Heading = showcase ? 'h3' : 'h2';
  const current = questions[step];
  return (
    <div className="picture-quiz">
      <Heading tabIndex={-1} ref={title} aria-live="polite">
        {finished ? `Bạn trả lời đúng ${total - missed.length}/${total} câu` :
          `Câu ${step + 1}/${total} · ${listen ? 'Nghe và chọn tranh' : 'Chọn từ đúng với tranh'}`}
      </Heading>
      {finished ? (
        <div className="quiz-summary">
          <ProgressiveImage src={`/illustrations/words/${missed.length ? 'study' : 'cheer'}.webp`} alt="" />
          <div>
            <p>{missed.length ? 'Xem lại các từ còn nhầm' : 'Bạn đã nhớ hết các từ trong lượt này.'}</p>
            {missed.map(c => <Link key={c.word} to={`/tu-dien?q=${encodeURIComponent(c.word)}`}>
              <span lang="zh-Hans">{c.word}</span> {c.pinyin} · {c.meaning}
            </Link>)}
            <div className="picture-actions">
              <button type="button" onClick={() => restart(missed.length ? missed : undefined)}>
                <RefreshCw size={16}/> {missed.length ? 'Ôn lại câu sai' : 'Chơi lượt mới'}
              </button>
              <button type="button" onClick={onClose}>Xem thẻ</button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className={listen ? 'quiz-audio' : 'quiz-visual'}>
            {listen ? (
              <div className="quiz-prompt">
                <button type="button" onClick={() => speakChinese(current.answer.word)}>
                  <Volume2 size={20}/> Nghe từ
                </button>
                <button type="button" onClick={() => setHint(true)} disabled={hint}>
                  {hint ? current.answer.pinyin : 'Gợi ý Pinyin'}
                </button>
              </div>
            ) : (
              <ProgressiveImage key={current.answer.image} className="quiz-main" src={current.answer.image}
                alt={current.answer.alt} fallback={current.answer.meaning} />
            )}
            <div className="quiz-choices">
              {current.choices.map(c => {
                const state = picked ? c === current.answer ? 'right' : c === picked ? 'wrong' : undefined : undefined;
                return (
                  <button type="button" key={c.word} disabled={!!picked} data-verdict={state}
                    onClick={() => {
                      setPicked(c);
                      if (c !== current.answer) setMissed([...missed, current.answer]);
                    }}>
                    {listen ? <ProgressiveImage src={c.image} alt={c.alt} fallback={c.meaning} /> :
                      <span className="font-hanzi" lang="zh-Hans">{c.word}</span>}
                    {state === 'right' && <Check size={22} aria-label="Đúng" />}
                    {state === 'wrong' && <X size={22} aria-label="Sai" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="quiz-feedback" role="status">
            {picked && <>
              <p>{picked === current.answer ? 'Chính xác!' : 'Đáp án đúng là'} <b lang="zh-Hans">{current.answer.word}</b> · {current.answer.pinyin} · {current.answer.meaning}</p>
              <button type="button" onClick={advance}>{step + 1 === total ? 'Xem kết quả' : 'Câu tiếp'} <ArrowRight size={16}/></button>
            </>}
          </div>
        </>
      )}
    </div>
  );
}
