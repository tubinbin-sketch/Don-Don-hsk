import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb, Volume2 } from 'lucide-react';
import { DAILY_TIPS, tipIndexForDate } from '../../data/dailyTips';
import { speakChinese } from '../../utils/speech';

export function DailyTipCard() {
  const [index, setIndex] = useState(() => tipIndexForDate());
  const tip = DAILY_TIPS[index];
  const step = (delta: number) => setIndex((i) => (i + delta + DAILY_TIPS.length) % DAILY_TIPS.length);

  return (
    <section
      aria-labelledby="daily-tip-heading"
      data-testid="home-daily-tip-card"
      data-skill="grammar"
      className="skill-card overflow-hidden rounded-2xl bg-surface border border-border p-5 shadow-(--ds-shadow-card) animate-rise-in"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="daily-tip-heading" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Lightbulb className="w-4 h-4 skill-text" aria-hidden="true" />
          Mẹo hằng ngày
        </h2>
        <div className="flex items-center gap-1 text-xs text-ink-subtle">
          <button type="button" onClick={() => step(-1)} aria-label="Mẹo trước" className="w-8 h-8 grid place-items-center rounded-full hover:bg-surface-2 cursor-pointer">
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span data-testid="daily-tip-counter">{index + 1}/{DAILY_TIPS.length}</span>
          <button type="button" onClick={() => step(1)} aria-label="Mẹo sau" className="w-8 h-8 grid place-items-center rounded-full hover:bg-surface-2 cursor-pointer">
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm font-semibold skill-text">{tip.title}</p>
      <p className="mt-1 text-sm text-ink-muted leading-relaxed">{tip.body}</p>
      {tip.zh && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-surface-2/80 p-3">
          <div>
            <p lang="zh-CN" className="font-hanzi text-lg text-ink">{tip.zh}</p>
            {tip.pinyin && <p className="text-xs skill-text">{tip.pinyin}</p>}
          </div>
          <button type="button" onClick={() => speakChinese(tip.zh!)} aria-label={`Nghe ${tip.zh}`} className="w-9 h-9 rounded-full skill-chip hover:opacity-80 grid place-items-center cursor-pointer">
            <Volume2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
