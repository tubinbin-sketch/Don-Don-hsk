import React, { useEffect, useState } from 'react';
import { CheckCircle2, Timer } from 'lucide-react';

export interface ArenaStep {
  id: string;
  letter: string;
  label: string;
  answered: number;
  total: number;
  targetId: string;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Sticky glass bar above the homework: one step per part with its progress,
 * plus a countdown pill. Time running out only warns — answers are never
 * submitted behind the learner's back.
 */
export function ArenaProgressStepper({
  steps,
  limitSeconds,
  startedAt,
  stopped,
}: {
  steps: ArenaStep[];
  limitSeconds: number;
  startedAt: number;
  stopped: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (stopped) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [stopped]);

  const elapsed = (now - startedAt) / 1000;
  const remaining = limitSeconds - elapsed;
  const answered = steps.reduce((a, s) => a + s.answered, 0);
  const total = steps.reduce((a, s) => a + s.total, 0);
  const late = remaining <= 0;
  const urgent = !late && remaining <= 60;

  return (
    <div
      data-testid="arena-progress-stepper"
      className="sticky top-16 lg:top-[4.5rem] z-10 rounded-2xl liquid-glass-bar px-3 py-2.5 sm:px-4 space-y-2"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm text-ink-muted tabular-nums">
          Đã làm <strong className="text-ink">{answered}</strong>/{total} câu
        </div>
        <div
          role="timer"
          aria-live={urgent || late ? 'polite' : 'off'}
          data-testid="arena-countdown"
          data-state={late ? 'late' : urgent ? 'urgent' : 'ok'}
          className={`glass-pill h-8 px-3 text-sm font-semibold tabular-nums ${
            late ? 'text-accent' : urgent ? 'text-accent animate-pulse' : 'text-ink'
          }`}
        >
          <Timer className="h-4 w-4" aria-hidden="true" />
          {stopped ? 'Đã nộp' : late ? `Quá giờ ${formatClock(-remaining)}` : formatClock(remaining)}
        </div>
      </div>
      <ol className="flex items-center gap-1.5" aria-label="Tiến trình làm bài">
        {steps.map((step, i) => {
          const done = step.total > 0 && step.answered >= step.total;
          const pct = step.total ? Math.round((step.answered / step.total) * 100) : 0;
          return (
            <li key={step.id} className="flex min-w-0 flex-1 items-center gap-1.5">
              <button
                type="button"
                onClick={() => document.getElementById(step.targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1 text-left hover:bg-surface-2 cursor-pointer"
                aria-label={`Phần ${step.letter} ${step.label}: ${step.answered}/${step.total} câu`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    done ? 'bg-success text-on-primary' : step.answered > 0 ? 'bg-primary text-on-primary' : 'bg-surface-2 text-ink-muted'
                  }`}
                >
                  {done ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : step.letter}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="hidden sm:block truncate text-xs font-medium text-ink">{step.label}</span>
                  <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <span className="block h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
                  </span>
                </span>
              </button>
              {i < steps.length - 1 && <span className="hidden sm:block h-px w-3 bg-border" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
