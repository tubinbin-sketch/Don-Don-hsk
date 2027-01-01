import { useState } from 'react';
import { speakChinese } from '../../utils/speech';
import type { WordExample } from './WordDetailCard';
import { sentencePuzzle } from './sentencePuzzle';

export function ExamplePuzzle({ examples, word }: { examples: WordExample[]; word: string }) {
  for (const example of examples) {
    const puzzle = sentencePuzzle(example.hanzi, word);
    if (puzzle && example.meaning.trim()) return <Arrange key={example.hanzi} example={example} {...puzzle}/>;
  }
  return null;
}

function Arrange({ example, tiles, answer }: { example: WordExample; tiles: string[]; answer: string }) {
  const [picks, setPicks] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const attempt = picks.map(i => tiles[i]).join('');
  const matched = attempt === answer;
  const done = matched || revealed;
  return <section aria-label="Ghép câu mẫu" className="grid gap-2 border-b border-primary/20 pb-3">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <strong>Ghép câu mẫu</strong>
      <button type="button" className="min-h-11 px-2 font-semibold"
        onClick={() => speakChinese(example.hanzi, undefined, example.pinyin)}>Nghe câu mẫu</button>
    </div>
    <p>{example.meaning}</p>
    <div role="status" className="rounded-xl bg-surface p-3">
      {attempt && <p lang="zh-Hans" className="text-xl">{attempt}</p>}
      {matched ? 'Đã ghép đúng câu mẫu!' : revealed ? 'Đáp án mẫu' :
        picks.length === tiles.length ? 'Chưa khớp câu mẫu. Thử đổi thứ tự các cụm.' :
        picks.length ? 'Chọn cụm tiếp theo.' : 'Chọn các cụm theo thứ tự bạn nghe được.'}
      {revealed && <p lang="zh-Hans" className="text-xl">{example.hanzi}</p>}
      {done && <p>{example.pinyin}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {!done && tiles.map((tile, i) => <button type="button" key={i} lang="zh-Hans"
        className="min-h-11 rounded-xl bg-primary/10 px-3 text-lg disabled:opacity-40"
        disabled={picks.includes(i)} onClick={() => setPicks(prev => prev.includes(i) ? prev : [...prev, i])}>{tile}</button>)}
      {!done && picks.length > 0 && <button type="button" className="min-h-11 px-2"
        onClick={() => setPicks(prev => prev.slice(0, -1))}>Bỏ cụm cuối</button>}
      {!done && picks.length > 1 && <button type="button" className="min-h-11 px-2"
        onClick={() => setPicks([])}>Chọn lại</button>}
      <button type="button" className="min-h-11 px-2 font-semibold"
        onClick={() => { setPicks([]); setRevealed(!done); }}>{done ? 'Ghép lại' : 'Xem đáp án'}</button>
    </div>
  </section>;
}
