import React, { useMemo, useState } from 'react';
import { Keyboard } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { suggestHanziFromPinyin } from '../../utils/pinyinInput';

const COMMON_PIECES = ['我', '你', '我们', '很', '的', '了', '在', '是', '不', '吗', '，', '。'];

/**
 * Quick-insert helpers under a Chinese answer box: tap hint characters, or
 * type pinyin ("wennuan") and pick the characters.
 */
export function EssayInputHelper({
  targetWord,
  slides,
  onInsert,
  testIdPrefix,
}: {
  targetWord: string;
  slides: VocabSlide[];
  onInsert: (text: string) => void;
  testIdPrefix: string;
}) {
  const [pinyin, setPinyin] = useState('');
  const candidates = useMemo(() => suggestHanziFromPinyin(pinyin, slides, 8), [pinyin, slides]);
  const hints = useMemo(() => Array.from(new Set([targetWord, ...COMMON_PIECES].filter(Boolean))), [targetWord]);

  const insert = (text: string) => {
    onInsert(text);
    setPinyin('');
  };

  return (
    <div className="space-y-2 rounded-xl liquid-glass-bar p-2.5" data-testid={`${testIdPrefix}-helper`}>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chữ gợi ý — bấm để chèn">
        {hints.map((h) => (
          <button
            key={h}
            type="button"
            lang="zh-CN"
            onClick={() => insert(h)}
            className={`min-h-9 rounded-lg px-2.5 font-hanzi text-base cursor-pointer transition-colors ${
              h === targetWord ? 'bg-primary text-on-primary hover:bg-primary-hover' : 'bg-surface text-ink hover:bg-primary-soft'
            }`}
          >
            {h}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="relative flex min-w-0 flex-1 basis-40 items-center">
          <Keyboard className="pointer-events-none absolute left-2.5 h-4 w-4 text-ink-subtle" aria-hidden="true" />
          <span className="sr-only">Gõ pinyin để chọn chữ Hán</span>
          <input
            type="text"
            inputMode="latin"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={pinyin}
            data-testid={`${testIdPrefix}-pinyin-input`}
            onChange={(e) => setPinyin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && candidates[0]) {
                e.preventDefault();
                insert(candidates[0].hanzi);
              }
            }}
            placeholder="Gõ pinyin, vd: wennuan"
            className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-2 text-sm text-ink placeholder:text-ink-subtle"
          />
        </label>
        {candidates.map((c, i) => (
          <button
            key={c.hanzi}
            type="button"
            data-testid={`${testIdPrefix}-candidate-${i}`}
            onClick={() => insert(c.hanzi)}
            title={c.pinyin}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface px-2 text-ink hover:bg-primary-soft cursor-pointer"
          >
            <span className="text-[10px] text-ink-subtle tabular-nums">{i + 1}</span>
            <span lang="zh-CN" className="font-hanzi text-base">{c.hanzi}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
