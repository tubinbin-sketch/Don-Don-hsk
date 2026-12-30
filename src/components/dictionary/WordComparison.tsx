import { useState } from 'react';
import { ArrowRight, Volume2 } from 'lucide-react';
import { pinyinReadingKey } from '../../utils/pinyinSyllables';
import { speakChinese } from '../../utils/speech';
import { listeningPairs, sentencePairs } from './wordComparisons';

export function WordComparison({ word, reading, onAnalyze }: { word: string; reading?: string; onAnalyze?: (zh: string) => void }) {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const pair = sentencePairs.find(group => group.words.includes(word));
  const audio = listeningPairs.find(group => group.keys.includes(word));
  if (!pair && !audio) return null;
  return (
    <details className="border-t border-border text-sm" data-testid="word-contrast">
      <summary className="cursor-pointer font-semibold text-primary-text py-3">
        {pair ? 'Phân biệt ' + pair.words.join(' và ') : audio?.prompt}
      </summary>
      {audio && <div className="grid grid-cols-2 gap-2">
        {[...audio.examples, ...(audio.more ?? [])].map(([text, pinyin, vi], i) => (
          <button key={text} type="button" onClick={() => speakChinese(text, undefined, pinyin)}
            className="cursor-pointer rounded-xl p-2.5 bg-surface-2 hover:bg-primary-soft text-left flex flex-col gap-0.5">
            {audio.readings && <span className="text-xs text-ink-muted">
              {audio.readings[i % 2]}{word === audio.keys[0] && reading && pinyinReadingKey(reading) === audio.readings[i % 2] && ' · đang tra'}
            </span>}
            <span className="flex items-center flex-wrap gap-x-1 text-primary-text font-hanzi text-lg">
              <span lang="zh-CN">{text}</span><Volume2 size={16} aria-label="Nghe"/>
            </span>
            <span className="font-medium">{pinyin}</span>
            <span className="text-xs text-ink-muted">{vi}</span>
          </button>
        ))}
      </div>}
      {pair && <div className="rounded-2xl p-3.5 bg-surface-2 space-y-2.5" data-testid="word-choice">
        <p className="text-xs text-ink-muted">Chọn từ điền vào chỗ trống · {index + 1}/2</p>
        <p lang="zh-CN" className="font-hanzi text-xl">{choice === null
          ? pair.examples[index].zh.replace(pair.words[index], '____') : pair.examples[index].zh}</p>
        <p>{pair.examples[index].vi}</p>
        <div className="flex flex-wrap gap-2">
          {pair.words.map((w, i) => <button key={w} type="button" lang="zh-CN" aria-pressed={choice === i}
            className="min-h-11 px-5 text-lg font-hanzi bg-surface cursor-pointer border border-border rounded-xl aria-pressed:border-primary aria-pressed:text-primary-text"
            onClick={() => setChoice(i)}>{w}</button>)}
        </div>
        <div role="status">
          {choice !== null && <>
            <p><strong>{index === choice ? 'Đúng rồi.' : 'Ở đây dùng ' + pair.words[index] + '.'}</strong> {pair.tips[index]}</p>
            <p className="text-ink-muted mt-1">{pair.examples[index].pinyin}</p>
          </>}
        </div>
        {choice !== null && <div className="flex flex-wrap gap-x-4 justify-between text-primary-text font-semibold">
          {onAnalyze && <button type="button" className="min-h-11 cursor-pointer"
            onClick={() => onAnalyze(pair.examples[index].zh)}>Phân tích câu</button>}
          <button type="button" className="min-h-11 inline-flex items-center gap-1 cursor-pointer"
            onClick={() => { setChoice(null); setIndex(1 - index); }}>
            {index ? 'Làm lại' : 'Câu tiếp'} <ArrowRight size={15} aria-hidden="true"/>
          </button>
        </div>}
      </div>}
    </details>
  );
}
