import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Lightbulb, RefreshCw, Volume2, X } from 'lucide-react';
import { recordStudyActivity } from '../../utils/hskStudyHelpers';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { modelRound, type ModelWord } from './modelRound';
import { Toy } from './Toy';
import './modelQuiz.css';

export function ModelQuiz({ opening, leave }: { opening: ModelWord; leave: () => void }) {
  const [round, setRound] = useState(() => modelRound(opening));
  const [step, setStep] = useState(0);
  const [missed, setMissed] = useState<ModelWord[]>([]);
  const [picked, setPicked] = useState('');
  const [hint, setHint] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const total = round.questions.length;
  const current = round.questions[step];

  useLayoutEffect(() => {
    if (picked) {
      feedback.current?.focus();
      feedback.current?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } else {
      heading.current?.focus();
      heading.current?.closest('dialog')?.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [round, step, picked]);

  function advance() {
    cancelChineseSpeech();
    if (step + 1 === total) recordStudyActivity([], new Date(), { type: 'other', id: 'picture-3d' });
    setStep(step + 1);
    setPicked('');
    setHint(false);
  }

  function restart(retry?: ModelWord[]) {
    cancelChineseSpeech();
    setRound(modelRound(opening, retry));
    setStep(0);
    setMissed([]);
  }

  return <div className="model-quiz" data-testid="model-quiz">
    <div className="model-quiz-line">
      <h3 ref={heading} tabIndex={-1}>
        {current ? `${round.name} · Câu ${step + 1}/${total}` : `Đúng ${total - missed.length}/${total} câu`}
      </h3>
      <button type="button" onClick={leave} data-testid="model-quiz-back">Xem mẫu</button>
    </div>
    {current ? <>
      <Toy key={current.answer.file} file={current.answer.file} item={current.answer.model}
        reaction={picked && (current.answer.file === 'jobs' || ['student', 'teacher'].includes(current.answer.model))
          ? picked === current.answer.word ? 'celebrate' : 'encourage' : undefined}
        label={'Vật mẫu cần gọi tên bằng tiếng Trung · ' + current.answer.meaning} interactive />
      {!picked && <div className="model-quiz-line">
        <span aria-live="polite">{hint ? current.answer.meaning : 'Chọn từ phù hợp'}</span>
        <button type="button" aria-pressed={hint} onClick={() => setHint(!hint)}>
          <Lightbulb size={16} aria-hidden="true"/>{hint ? 'Ẩn gợi ý' : 'Gợi ý'}
        </button>
      </div>}
      <div className="model-quiz-choices" role="group" aria-label={'Chọn từ tiếng Trung cho ' + current.answer.meaning}>
        {current.choices.map(card => {
          const verdict = !picked ? undefined
            : card === current.answer ? 'right' : card.word === picked ? 'wrong' : undefined;
          return <button type="button" key={card.word} disabled={!!picked} data-verdict={verdict}
            onClick={() => {
              setPicked(card.word);
              if (card !== current.answer) setMissed([...missed, current.answer]);
            }}>
            <span lang="zh-Hans" className="font-hanzi">{card.word}</span>
            {verdict === 'right' && <Check size={17} aria-label="Đúng"/>}
            {verdict === 'wrong' && <X size={17} aria-label="Sai"/>}
          </button>;
        })}
      </div>
      {picked && <div className="model-quiz-feedback">
        <p ref={feedback} tabIndex={-1}>{picked === current.answer.word ? 'Chính xác!' : 'Đáp án đúng là'}{' '}
          <strong lang="zh-Hans">{current.answer.word}</strong>{' '}
          <span lang="zh-Latn">{current.answer.pinyin}</span> · {current.answer.meaning}
        </p>
        <div>
          <button type="button" className="study-btn" onClick={() => speakChinese(current.answer.word)}>
            <Volume2 size={17} aria-hidden="true"/> Nghe từ
          </button>
          <button type="button" className="study-btn primary" data-testid="model-quiz-next" onClick={advance}>
            {step + 1 === total ? 'Xem kết quả' : 'Câu tiếp'} <ArrowRight size={16} aria-hidden="true"/>
          </button>
        </div>
      </div>}
    </> : <div className="model-quiz-end" data-testid="model-quiz-result">
      <p>{missed.length ? 'Các từ cần ôn lại' : 'Bạn đã nhớ hết các từ trong lượt này.'}</p>
      {missed.map(card => <button key={card.word} type="button" onClick={() => speakChinese(card.word)}>
        <span lang="zh-Hans" className="font-hanzi">{card.word}</span>
        <span><span lang="zh-Latn">{card.pinyin}</span> · {card.meaning}</span>
        <Volume2 size={16} aria-hidden="true"/>
      </button>)}
      <div>
        {!!missed.length && <button type="button" className="study-btn primary" data-testid="model-quiz-retry"
          onClick={() => restart(missed)}>Ôn {missed.length} câu sai</button>}
        <button type="button" className="study-btn" onClick={() => restart()}>
          <RefreshCw size={16} aria-hidden="true"/> Lượt mới
        </button>
      </div>
    </div>}
  </div>;
}
