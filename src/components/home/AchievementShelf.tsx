import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, Check, Lock, Target } from 'lucide-react';
import {
  computeAchievements,
  loadSeenAchievements,
  newlyUnlocked,
  nextAchievement,
  remainingLabel,
  saveSeenAchievements,
  type AchievementStats,
} from '../../utils/achievements';

const TONE_CLASS = {
  violet: 'bg-tint-violet text-tint-violet-fg',
  amber: 'bg-tint-amber text-tint-amber-fg',
  green: 'bg-tint-green text-tint-green-fg',
  blue: 'bg-tint-blue text-tint-blue-fg',
  rose: 'bg-tint-rose text-tint-rose-fg',
} as const;

/**
 * Dải huy hiệu thành tích. Tiến độ từng cấp HSK nằm ở bản đồ chữ Hán.
 *
 * Mọi huy hiệu tính từ số liệu thật; huy hiệu chưa đạt vẫn hiện kèm tiến độ để
 * người học biết còn bao xa. Hiệu ứng ăn mừng chỉ chạy **một lần** cho mỗi huy
 * hiệu mới — lần sau mở lại trang sẽ không reo nữa.
 */
export function AchievementShelf({
  stats,
  className,
}: {
  stats: AchievementStats;
  className?: string;
}) {
  const achievements = useMemo(() => computeAchievements(stats), [stats]);
  const [celebrating, setCelebrating] = useState<Set<string>>(new Set());

  useEffect(() => {
    const seen = loadSeenAchievements();
    const fresh = newlyUnlocked(achievements, seen);
    if (fresh.length === 0) return;
    setCelebrating(new Set(fresh.map((a) => a.id)));
    saveSeenAchievements([...seen, ...fresh.map((a) => a.id)]);
    // Gỡ lớp hiệu ứng sau khi chạy xong để không giữ animation treo mãi.
    const timer = window.setTimeout(() => setCelebrating(new Set()), 1200);
    return () => window.clearTimeout(timer);
  }, [achievements]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  // Chưa có huy hiệu nào: chỉ ra đích gần nhất thay vì để một hàng ổ khoá xám.
  const next = unlockedCount === 0 ? nextAchievement(achievements) : null;

  return (
    <section
      data-testid="home-achievement-shelf"
      aria-labelledby="achievements-heading"
      className={`rounded-2xl border border-border bg-surface p-4 shadow-(--ds-shadow-card) ${className ?? ''}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3
          id="achievements-heading"
          className="flex items-center gap-2 text-sm font-bold text-ink"
        >
          <Award className="h-4 w-4 text-primary" aria-hidden="true" />
          Thành tích
        </h3>
        <span className="text-xs font-semibold tabular-nums text-ink-muted">
          {unlockedCount}/{achievements.length} huy hiệu
        </span>
      </div>

      {next && (
        <div
          data-testid="achievement-next"
          className={`mb-3 flex items-center gap-3 rounded-xl p-3 ${TONE_CLASS[next.tone]}`}
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-surface/70">
            <Target className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              Huy hiệu gần nhất
            </p>
            <p className="flex flex-wrap items-center gap-1 text-sm font-bold">
              {remainingLabel(next)}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">để mở</span>
              {next.title}
            </p>
            <span
              aria-hidden="true"
              className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-surface/60"
            >
              <span
                className="progress-smooth block h-full rounded-full bg-current"
                style={{ width: `${Math.round((next.progress / next.target) * 100)}%` }}
              />
            </span>
          </div>
        </div>
      )}

      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
        {achievements.map((a) => {
          const pct = Math.round((a.progress / a.target) * 100);
          return (
            <li
              key={a.id}
              data-testid={`achievement-${a.id}`}
              data-unlocked={a.unlocked ? 'true' : 'false'}
              title={`${a.title} — ${a.requirement}${
                a.unlocked ? ' (đã đạt)' : ` (${a.progress}/${a.target})`
              }`}
              className={`relative flex flex-col items-center gap-1 rounded-xl p-2 text-center ${
                celebrating.has(a.id) ? 'celebrate-pop celebrate-ring' : ''
              }`}
            >
              <span
                className={`grid h-11 w-11 place-items-center rounded-2xl ${
                  a.unlocked ? TONE_CLASS[a.tone] : 'bg-surface-2 text-ink-subtle'
                }`}
              >
                {a.unlocked ? (
                  <Check className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <span
                className={`text-[11px] font-semibold leading-tight ${
                  a.unlocked ? 'text-ink' : 'text-ink-subtle'
                }`}
              >
                {a.title}
              </span>
              {/* Chưa đạt thì hiện còn bao xa, thay vì chỉ để mờ đi. */}
              {!a.unlocked && (
                <span className="w-full">
                  <span className="sr-only">
                    {a.requirement}: {a.progress} trên {a.target}
                  </span>
                  <span
                    aria-hidden="true"
                    className="block h-1 w-full overflow-hidden rounded-full bg-surface-2"
                  >
                    <span
                      className="progress-smooth block h-full rounded-full bg-primary/50"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </span>
              )}
            </li>
          );
        })}
      </ul>

    </section>
  );
}
