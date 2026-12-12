import React, { useState } from 'react';
import { Box, ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { objects } from './collection';
import { ModelDialog } from './ModelDialog';
import { Toy } from './Toy';

export function WordModel({ word, library = false }: { word: string; library?: boolean }) {
  const [index, setIndex] = useState<number | null>(null);
  const start = objects.findIndex(item => item.word === word.trim());
  if (start === -1 && !library) return null;
  const item = objects[index ?? 0];
  function select(next: number | null) {
    if (index !== null) cancelChineseSpeech();
    setIndex(next === null ? null : (next + objects.length) % objects.length);
  }
  return <>
    <button type="button" className="toy-link" data-testid="open-word-model" aria-haspopup="dialog"
      onClick={() => select(Math.max(start, 0))}>
      <Box size={17} aria-hidden="true" />{start < 0 ? 'Kho từ 3D' : 'Xem 3D'}
    </button>
    {index !== null && <ModelDialog title={'Học qua vật mẫu · ' + (index + 1) + '/' + objects.length} close={() => select(null)}>
      <Toy file="objects" item={item.model} label={'Minh họa cho ' + item.meaning} interactive/>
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
          {objects.map((o, i) => <option key={o.model} value={i}>{o.word} · {o.meaning}</option>)}
        </select>
        <button type="button" className="study-icon" aria-label="Vật mẫu tiếp theo" onClick={() => select(index + 1)}><ChevronRight size={19}/></button>
      </footer>
    </ModelDialog>}
  </>;
}
