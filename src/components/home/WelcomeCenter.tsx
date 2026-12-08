import React from 'react';
import { Clock, Flame, Snowflake, Target } from 'lucide-react';
import { SheepLogo } from '../brand/SheepLogo';
import { formatVietnameseDate } from '../../utils/dashboardSummary';
import type { DailyGoalTarget } from '../../utils/hskStudyHelpers';

export interface WelcomeCenterProps {
  greeting: { vi: string; zh: string; pinyin: string };
  name: string;
  /** Lowest HSK level with unlearned words, or null when there is nothing to infer. */
  currentLevel: number | null;
  streakDays: number;
  freezeCards: number;
  reviewedToday: number;
  dailyGoal: DailyGoalTarget;
  onSelectGoal: (goal: DailyGoalTarget) => void;
  /** Phút học thật hôm nay (đo khi đang ở màn học, không ước lượng). */
  minutesToday?: number;
  /** Mục tiêu phút mỗi ngày chọn trong Cài đặt. */
  goalMinutes?: number;
  avatarUrl?: string;
}

const GOALS: DailyGoalTarget[] = [5, 10, 20];

/** Welcome Center: greeting, date, level, streak and the daily goal — all from persisted progress. */
export function WelcomeCenter({
  greeting,
  name,
  currentLevel,
  streakDays,
  freezeCards,
  reviewedToday,
  dailyGoal,
  onSelectGoal,
  minutesToday,
  goalMinutes,
  avatarUrl,
}: WelcomeCenterProps) {
  const showMinutes = typeof minutesToday === 'number' && typeof goalMinutes === 'number' && goalMinutes > 0;
  const pct = Math.min(100, Math.round((reviewedToday / Math.max(1, dailyGoal)) * 100));
  const done = reviewedToday >= dailyGoal;
  return (
    <section
      data-testid="home-welcome-center"
      aria-labelledby="welcome-center-heading"
      className="glass-surface-strong rounded-3xl p-4 sm:p-6"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span className="grid h-14 w-14 sm:h-16 sm:w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-tint-rose">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <SheepLogo className="h-12 w-12 sm:h-14 sm:w-14" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs text-ink-muted" data-testid="home-welcome-date">
              {formatVietnameseDate()}
            </p>
            <h2 id="welcome-center-heading" className="truncate text-lg sm:text-2xl font-bold text-ink">
              {greeting.vi}, {name}!
            </h2>
            <p className="text-sm text-ink-muted">
              <span lang="zh-CN">{greeting.zh}</span> · {greeting.pinyin}
            </p>
          </div>
        </div>

        <dl className={`grid gap-2 sm:gap-3 lg:w-auto ${showMinutes ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <dt className="text-[11px] text-ink-muted">Cấp độ</dt>
            <dd className="text-base font-bold text-ink tabular-nums" data-testid="home-welcome-level">
              {currentLevel ? `HSK ${currentLevel}` : '—'}
            </dd>
          </div>
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <dt className="text-[11px] text-ink-muted inline-flex items-center gap-1">
              <Flame className="h-3 w-3 text-cinnabar" aria-hidden="true" /> Chuỗi ngày
            </dt>
            <dd className="text-base font-bold text-ink tabular-nums" data-testid="home-welcome-streak">
              {streakDays > 0 ? `${streakDays} ngày` : 'Chưa có'}
            </dd>
            {freezeCards > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-ink-muted" title="Thẻ đóng băng chuỗi">
                <Snowflake className="h-3 w-3" aria-hidden="true" /> {freezeCards}
              </span>
            )}
          </div>
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <dt className="text-[11px] text-ink-muted inline-flex items-center gap-1">
              <Target className="h-3 w-3 text-primary" aria-hidden="true" /> Hôm nay
            </dt>
            <dd className="text-base font-bold text-ink tabular-nums" data-testid="home-welcome-goal">
              {reviewedToday}/{dailyGoal} từ
            </dd>
          </div>
          {showMinutes && (
            <div className="rounded-2xl bg-surface-2 px-3 py-2.5" title="Chỉ tính lúc đang ở màn học và có thao tác">
              <dt className="text-[11px] text-ink-muted inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-primary" aria-hidden="true" /> Thời gian học
              </dt>
              <dd className="text-base font-bold text-ink tabular-nums" data-testid="home-welcome-minutes">
                {minutesToday}/{goalMinutes} phút
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span>{done ? 'Đã đạt mục tiêu từ hôm nay 🎉' : `Mục tiêu từ ôn hôm nay · ${reviewedToday}/${dailyGoal}`}</span>
          <span role="group" aria-label="Chọn mục tiêu từ mỗi ngày" className="inline-flex gap-1">
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onSelectGoal(g)}
                aria-pressed={g === dailyGoal}
                data-testid={`welcome-goal-btn-${g}`}
                className={`min-h-8 rounded-full px-2.5 text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                  g === dailyGoal ? 'bg-primary text-white' : 'text-ink hover:bg-surface-2'
                }`}
              >
                {g}
              </button>
            ))}
          </span>
        </div>
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-label="Tiến độ mục tiêu từ ôn hôm nay"
          aria-valuemin={0}
          aria-valuemax={dailyGoal}
          aria-valuenow={Math.min(reviewedToday, dailyGoal)}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${done ? 'bg-success' : 'bg-primary'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </section>
  );
}
