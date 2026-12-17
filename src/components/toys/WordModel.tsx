import React, { useRef, useState } from 'react';
import { Box, ChevronLeft, ChevronRight, Puzzle, Volume2 } from 'lucide-react';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { PICTURE_TOPICS } from '../../data/pictureWords';
import { objects } from './collection';
import { ModelDialog } from './ModelDialog';
import { ModelQuiz } from './ModelQuiz';
import { Toy } from './Toy';

const indices = new Map(objects.map((obj, i) => [obj.word, i]));

export function WordModel({ word, library = false }: { word: string; library?: boolean }) {
  const [index, setIndex] = useState<number | null>(null);
  const [quiz, setQuiz] = useState(false);
  const launch = useRef<HTMLButtonElement>(null);
  const start = indices.get(word.trim()) ?? -1;
  if (start === -1 && !library) return null;
  const item = objects[index ?? 0];
  function select(next: number | null) {
    if (index !== null) cancelChineseSpeech();
    setQuiz(false);
    setIndex(next === null ? null : (next + objects.length) % objects.length);
  }
  return <>
    <button type="button" className="toy-link" data-testid="open-word-model" aria-haspopup="dialog"
      onClick={() => select(Math.max(start, 0))}>
      <Box size={17} aria-hidden="true" />{start < 0 ? 'Kho từ 3D' : 'Xem 3D'}
    </button>
    {index !== null && <ModelDialog title={quiz ? 'Đoán từ qua mẫu 3D' : 'Học qua vật mẫu · ' + (index + 1) + '/' + objects.length} close={() => select(null)}>
      {quiz ? <ModelQuiz opening={item} leave={() => {
        select(index);
        requestAnimationFrame(() => launch.current?.focus());
      }}/> : <>
        <Toy key={item.file} file={item.file} item={item.model} label={'Minh họa cho ' + item.meaning} interactive/>
        <div className="model-caption" aria-live="polite">
          <div>
            <strong lang="zh-Hans" className="font-hanzi">{item.word}</strong>
            <button className="study-icon" type="button" aria-label={'Nghe ' + item.word} onClick={() => speakChinese(item.word)}>
              <Volume2 size={20} />
            </button>
          </div>
          <p><span lang="zh-Latn">{item.pinyin}</span> · {item.meaning}</p>
          <button type="button" onClick={() => speakChinese(item.example.hanzi)} className="model-example">
            <span lang="zh-Hans" className="font-hanzi">{item.example.hanzi} <Volume2 size={16}/></span>
            {item.example.meaning}
          </button>
        </div>
        <footer>
          <button type="button" className="study-icon" aria-label="Vật mẫu trước" onClick={() => select(index - 1)}><ChevronLeft size={19}/></button>
          <select aria-label="Chọn từ có mô hình" value={index} onChange={e => select(Number(e.target.value))}>
            {PICTURE_TOPICS.map(({ name, cards }) => <optgroup key={name} label={name}>
              {cards.map(o => <option key={o.word} value={indices.get(o.word)}>{o.word} · {o.meaning}</option>)}
            </optgroup>)}
          </select>
          <button type="button" className="study-icon" aria-label="Vật mẫu tiếp theo" onClick={() => select(index + 1)}><ChevronRight size={19}/></button>
        </footer>
        <button type="button" ref={launch} className="model-quiz-start" data-testid="model-quiz-start"
          onClick={() => { cancelChineseSpeech(); setQuiz(true); }}>
          <Puzzle size={17} aria-hidden="true" /> Đoán từ · 5 câu
        </button>
      </>}
    </ModelDialog>}
  </>;
}
