import React from 'react';
import { Flame, Gift } from 'lucide-react';
import { STREAK_MILESTONES, streakMilestoneProgress } from '../../utils/streakMilestones';

export function StreakMilestoneCard({ streakDays, embedded = false }: { streakDays: number; embedded?: boolean }) {
  const { reached, next, percent, remaining } = streakMilestoneProgress(streakDays);
  return (
    <section
      aria-labelledby="streak-milestone-heading"
      data-testid="home-streak-milestones"
      className={
        embedded
          ? 'mt-4 border-t border-border pt-3'
          : 'rounded-2xl bg-surface border border-border p-5 shadow-(--ds-shadow-card) animate-rise-in'
      }
    >
      <h2 id="streak-milestone-heading" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
        <Flame className="w-4 h-4 text-primary" aria-hidden="true" />
        Quà chuỗi ngày
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        {next
          ? `Còn ${remaining} ngày nữa để nhận: ${next.reward}`
          : 'Bạn đã mở hết quà chuỗi ngày. Tuyệt vời!'}
      </p>
      <div
        className="mt-3 h-2 rounded-full bg-surface-2 overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Tiến độ đến mốc tiếp theo"
      >
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
      <ol className="mt-3 flex flex-wrap gap-1.5">
        {STREAK_MILESTONES.map((m) => {
          const got = reached.some((r) => r.days === m.days);
          return (
            <li
              key={m.days}
              title={m.reward}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                got ? 'bg-primary text-on-primary' : 'bg-surface-2 text-ink-subtle'
              }`}
            >
              <Gift className="w-3 h-3" aria-hidden="true" />
              {m.days} ngày
            </li>
          );
        })}
      </ol>
    </section>
  );
}
