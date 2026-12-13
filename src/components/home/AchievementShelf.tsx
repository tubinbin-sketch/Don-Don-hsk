import { useJourney } from '../../utils/journeyStore';
import { TrophyCase } from '../toys/TrophyCase';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, Check, Flame, Lock, Target } from 'lucide-react';
import {
  computeAchievements,
  loadSeenAchievements,
  newlyUnlocked,
  actionLabel,
  nextAchievement,
  remainingLabel,
  saveSeenAchievements,
  streakWarning,
  msUntilNextStreakCheck,
  timeLeftLabel,
  freezeCardHint,
  type Achievement,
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
  onAction,
  studiedToday,
  now,
  reminderHour,
  freezeCards,
}: {
  stats: AchievementStats;
  /** Hôm nay đã học chưa. Không truyền thì suy từ số từ đã ôn hôm nay. */
  studiedToday?: boolean;
  /** Thời điểm hiện tại — để test cố định giờ. */
  now?: Date;
  /** Giờ bắt đầu nhắc giữ chuỗi (người học chọn trong Cài đặt). Mặc định 18h. */
  reminderHour?: number;
  /** Số thẻ đóng băng còn lại — nói rõ trên thẻ cảnh báo nếu lỡ hôm nay. */
  freezeCards?: number;
  /** Bấm nút trên thẻ "huy hiệu gần nhất" — mở đúng màn để tiến tới huy hiệu đó. */
  onAction?: (a: Achievement) => void;
  className?: string;
}) {
  const { medals } = useJourney();
  const achievements = useMemo(() => computeAchievements(stats).map(m =>
    medals.includes(m.id) ? { ...m, unlocked: true, progress: m.target } : m
  ).sort((a, b) => Number(b.unlocked) - Number(a.unlocked)), [stats, medals]);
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
  // Luôn chỉ ra đích gần nhất; chưa có huy hiệu nào thì thẻ nổi bật hơn.
  const next = nextAchievement(achievements);
  const prominent = unlockedCount === 0;
  // Không truyền `now` thì tự đếm giờ: cảnh báo hiện đúng giờ nhắc dù trang đang mở,
  // và "còn X giờ" cập nhật mỗi đầu giờ.
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (now) return;
    const timer = window.setTimeout(() => setClock(new Date()), msUntilNextStreakCheck(clock, reminderHour));
    return () => window.clearTimeout(timer);
  }, [now, clock, reminderHour]);
  const current = now ?? clock;
  const warning = streakWarning(stats.streakDays, studiedToday ?? stats.reviewedToday > 0, current, reminderHour);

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

      <TrophyCase achievements={achievements} />
      {warning ? (
        <StreakWarningCard message={warning} timeLeft={timeLeftLabel(current)} freezeHint={freezeCardHint(freezeCards ?? 0)} onAction={onAction && next ? () => onAction(next) : undefined} />
      ) : (
        next && <NextAchievementCard next={next} prominent={prominent} onAction={onAction} />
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

/** Thẻ "huy hiệu gần nhất": nổi bật khi chưa có huy hiệu nào, gọn khi đã có. */
export function NextAchievementCard({
  next,
  prominent,
  onAction,
}: {
  next: Achievement;
  prominent: boolean;
  onAction?: (a: Achievement) => void;
}) {
  return (
    <div
      data-testid="achievement-next"
      data-prominent={prominent ? 'true' : 'false'}
      className={`mb-3 flex items-center gap-3 rounded-xl ${
        prominent ? `p-3 ${TONE_CLASS[next.tone]}` : 'border border-border bg-surface-2 p-2 text-ink'
      }`}
    >
      <span
        className={`grid shrink-0 place-items-center rounded-2xl ${
          prominent ? 'h-10 w-10 bg-surface/70' : `h-8 w-8 ${TONE_CLASS[next.tone]}`
        }`}
      >
        <Target className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {prominent && (
          <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
            Huy hiệu gần nhất
          </p>
        )}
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
      {onAction && (
        <button
          type="button"
          data-testid="achievement-next-action"
          onClick={() => onAction(next)}
          className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-on-primary shadow-sm transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {actionLabel(next)}
        </button>
      )}
    </div>
  );
}

/** Thay thẻ huy hiệu khi đã tối mà hôm nay chưa học: nhắc giữ chuỗi. */
export function StreakWarningCard({
  message,
  timeLeft,
  freezeHint,
  onAction,
}: {
  message: string;
  /** Ví dụ "còn 3 giờ" — hạn chót cụ thể để giữ chuỗi. */
  timeLeft?: string;
  /** Ví dụ "Lỡ hôm nay sẽ tự dùng 1 thẻ đóng băng (còn 2 thẻ)". */
  freezeHint?: string | null;
  onAction?: () => void;
}) {
  return (
    <div
      data-testid="achievement-streak-warning"
      role="status"
      className="mb-3 flex items-center gap-3 rounded-xl bg-tint-rose p-3 text-tint-rose-fg"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-surface/70">
        <Flame className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{message}</p>
        {timeLeft && (
          <p data-testid="achievement-streak-time-left" className="text-xs font-semibold opacity-80">
            Hôm nay {timeLeft}
          </p>
        )}
        {freezeHint && (
          <p data-testid="achievement-streak-freeze" className="text-xs font-semibold opacity-80">
            {freezeHint}
          </p>
        )}
      </div>
      {onAction && (
        <button
          type="button"
          data-testid="achievement-streak-warning-action"
          onClick={onAction}
          className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-on-primary shadow-sm transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Học hôm nay
        </button>
      )}
    </div>
  );
}
