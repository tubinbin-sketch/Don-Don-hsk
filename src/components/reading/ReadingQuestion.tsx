import React, { useState } from 'react';
import { ArrowRight, Check, RotateCcw, Volume2, X } from 'lucide-react';
import { READING_CHECKS } from '../../data/readingChecks';
import type { ReadingPassage } from '../../data/readingLibrary';
import { recordStudyActivity } from '../../utils/hskStudyHelpers';
import { shuffle } from '../../utils/pictureQuiz';
import { speakChinese } from '../../utils/speech';

export function ReadingQuestion({ passage, next, onNext }: {
  passage: ReadingPassage;
  next?: ReadingPassage;
  onNext: () => void;
}) {
  const check = READING_CHECKS[passage.id];
  const [order] = useState(() => shuffle([0, 1, 2]));
  const [picked, setPicked] = useState<number | null>(null);
  if (!check) return null;
  const evidence = passage.lines.find(line => line.hanzi.includes(check.evidence));
  const correct = picked === check.correct;
  return (
    <section className="reader-check" aria-labelledby="check-title" data-testid="reading-check">
      <p className="text-sm text-primary-text font-semibold">Thử đọc hiểu</p>
      <h3 className="mt-2 text-lg font-semibold" id="check-title">{check.prompt}</h3>
      <div className="grid gap-2 mt-4">
        {order.map((id, index) => (
          <button type="button" key={id} disabled={picked !== null}
            data-result={id !== picked ? undefined : correct ? 'correct' : 'wrong'}
            onClick={() => {
              setPicked(id);
              if (id === check.correct) recordStudyActivity([], new Date(), { type: 'other', id: 'read-' + passage.id });
            }}>
            <span>{'ABC'[index]}</span><span>{check.options[id]}</span>
            {picked === id && (correct ? <Check size={19} aria-label="Đúng"/> : <X size={19} aria-label="Sai"/>)}
          </button>
        ))}
      </div>
      <div role="status">
        {picked !== null && evidence && (
          <div className="mt-4">
            <strong>{correct ? 'Chính xác!' : 'Chưa đúng. Đọc lại câu này nhé.'}</strong>
            <button type="button" className="reader-quote" onClick={() => speakChinese(evidence.hanzi)}>
              <Volume2 size={17} aria-hidden="true"/><span lang="zh-Hans">{evidence.hanzi}</span>
            </button>
            {correct && <p className="text-sm text-ink-muted">{evidence.meaning}</p>}
          </div>
        )}
      </div>
      {picked !== null && (
        <button type="button" className="reader-action mt-4" onClick={correct ? onNext : () => setPicked(null)}>
          {correct ? <>{next ? 'Bài tiếp theo · ' + next.titleVi : 'Về danh sách bài'} <ArrowRight size={17}/></>
            : <><RotateCcw size={16}/> Thử lại</>}
        </button>
      )}
    </section>
  );
}
