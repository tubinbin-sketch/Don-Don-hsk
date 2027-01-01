import { ExamplePuzzle } from "./ExamplePuzzle";
import type { WordExample } from "./WordDetailCard";
import { useState } from 'react';
import { appStore } from '../../context/AppStoreContext';
import { speakChinese } from '../../utils/speech';
import { sentenceHint } from './sentenceHint';

export function WordPractice({ word, reading, examples }: { word: string; reading: string; examples: WordExample[] }) {
  const [sentence, setSentence] = useState('');
  const hint = sentenceHint(word, sentence);
  return <details onToggle={event => {
    const panel = event.currentTarget;
    if (panel.open && panel.getBoundingClientRect().bottom > window.innerHeight - 84) {
      panel.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }} style={{ scrollMarginTop: '6rem' }} className="rounded-xl bg-surface-2 px-4 text-sm text-ink">
    <summary className="cursor-pointer py-3 font-semibold">Đặt câu với <span lang="zh-Hans">{word}</span> · {reading}</summary>
    <div className="grid gap-2 pb-4">
      <ExamplePuzzle examples={examples} word={word}/>
      <label>Viết một câu tiếng Trung có từ vừa tra
        <input className="mt-2 w-full rounded-xl border border-primary/20 bg-surface p-3 text-lg"
          lang="zh-Hans" maxLength={180} value={sentence} onKeyDown={event => event.stopPropagation()}
          onChange={event => setSentence(event.target.value)} />
      </label>
      <p role="status" className="text-xs text-ink-muted">{hint || 'Đã có từ cần luyện. Bạn có thể xem lại câu trước khi gửi cho trợ giảng.'}</p>
      <div className="flex flex-wrap gap-3 font-semibold">
        <button type="button" className="py-3" onClick={() => speakChinese(word, undefined, reading)}>Nghe từ</button>
        <button type="button" className="rounded-xl bg-primary/10 px-3 py-3 disabled:opacity-50" disabled={!!hint}
          onClick={() => appStore.askBinBinQuestion({ draftOnly: true,
            questionPrompt: 'Kiểm tra cách dùng “' + word + '” (' + reading + ') trong câu «' + sentence.trim() +
              '». Nếu cần, hãy sửa câu, ghi pinyin và giải thích ngắn bằng tiếng Việt.' })}>Mở trợ giảng để sửa câu</button>
      </div>
    </div>
  </details>;
}
