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
      className="skill-card overflow-clip rounded-2xl bg-surface border border-border p-5 shadow-(--ds-shadow-card)"
    >
      <div className="daily-tip-header">
        <h2 id="daily-tip-heading" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Lightbulb size={16} className="skill-text" aria-hidden="true" />
          Mẹo hằng ngày
        </h2>
        <div className="daily-tip-controls">
          <button type="button" onClick={() => step(-1)} aria-label="Mẹo trước">
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span data-testid="daily-tip-counter">{index + 1}/{DAILY_TIPS.length}</span>
          <button type="button" onClick={() => step(1)} aria-label="Mẹo sau">
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="mt-2" aria-live="polite" aria-atomic="true">
        <h3 className="font-semibold skill-text">{tip.title}</h3>
        <p className="mt-1 text-sm text-ink-muted leading-relaxed">{tip.body}</p>
      </div>
      {tip.examples?.map(({ zh, pinyin, vi }) => (
        <button
          key={zh}
          type="button"
          className="daily-tip-example"
          onClick={() => speakChinese(zh)}
        >
          <span className="min-w-0">
            <span className="sr-only">Nghe </span>
            <span lang="zh-Hans" className="block font-hanzi text-xl font-semibold">{zh}</span>
            <span lang="zh-Latn-pinyin" className="block skill-text font-medium">{pinyin}</span>
            <span className="block mt-1">{vi}</span>
          </span>
          <Volume2 size={18} className="skill-text" aria-hidden="true" />
        </button>
      ))}
    </section>
  );
}
