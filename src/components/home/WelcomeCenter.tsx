import React, { useState } from 'react';
import type { PandaMood } from '../brand/pandaMood';
import { ArrowRight, Clock, Pencil, Flame, Snowflake, Target } from 'lucide-react';
import { formatVietnameseDate } from '../../utils/dashboardSummary';
import type { DailyGoalTarget } from '../../utils/hskStudyHelpers';
import { ProgressiveImage } from '../ProgressiveImage';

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
  primaryAction?: { label: string; onClick: () => void };
  avatarUrl?: string;
  mood?: PandaMood;
  currentWord?: string;
  onRename?: (name: string) => void;
  onPictures?: () => void;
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
  primaryAction,
  mood, currentWord, onRename, onPictures,
}: WelcomeCenterProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [curious, setCurious] = useState(false);
  const showMinutes = typeof minutesToday === 'number' && typeof goalMinutes === 'number' && goalMinutes > 0;
  const pct = Math.min(100, Math.round((reviewedToday / Math.max(1, dailyGoal)) * 100));
  const done = reviewedToday >= dailyGoal;
  const pose = curious ? 'think' : done || mood === 'winning' || mood === 'cheering' ? 'cheer'
    : reviewedToday || minutesToday ? 'study' : 'hello';
  return (
    <section
      data-testid="home-welcome-center"
      aria-labelledby="welcome-center-heading"
      className="study-cover"
    >
      <div className="study-cover-art">
        <div className="study-cover-copy">
          <p className="study-date" data-testid="home-welcome-date">{formatVietnameseDate()}</p>
          <h1 id="welcome-center-heading">
            {greeting.vi}{name && `, ${name}`}
            {onRename && draft === null && (
              <button type="button" className="study-rename" onClick={() => setDraft(name)}
                data-testid="home-edit-name-btn" aria-label="Đổi tên hiển thị"><Pencil size={16}/></button>
            )}
          </h1>
          {draft !== null && <form className="study-name-form" onSubmit={event => {
            event.preventDefault();
            if (draft.trim()) { onRename?.(draft.trim()); setDraft(null); }
          }}>
            <input value={draft} autoFocus data-testid="home-name-input" aria-label="Tên hiển thị" maxLength={42}
              onKeyDown={e => { if (e.key === 'Escape') setDraft(null); }} onChange={e => setDraft(e.target.value)} />
            <button disabled={!draft.trim()}>Lưu</button>
            <button type="button" onClick={() => setDraft(null)}>Hủy</button>
          </form>}
          <p className="study-greeting">
            {avatarUrl && <ProgressiveImage src={avatarUrl} alt="" width="32" height="32" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" fallback={<span className="avatar-image-fallback">{name.trim().slice(0, 1).toLocaleUpperCase('vi')}</span>} />}
            <span lang="zh-CN">{greeting.zh}</span> · {greeting.pinyin}
          </p>
          <div className="study-choices">
            {primaryAction && <button type="button" data-testid="home-banner-cta-btn" onClick={primaryAction.onClick} className="study-action">
              {primaryAction.label} {currentWord && <span lang="zh-Hans">{currentWord}</span>}
              <ArrowRight size={17} aria-hidden="true" />
            </button>}
            {onPictures && <button type="button" onClick={onPictures}>Từ hôm nay</button>}
          </div>
          {curious && <p className="study-hint" role="status">Thử nghe câu mẫu rồi nhắc lại trước khi xem nghĩa nhé.</p>}
        </div>
        <button type="button" className="study-mascot" onClick={() => setCurious(!curious)}
          aria-label="Gợi ý từ DonDon" aria-expanded={curious}>
          <ProgressiveImage src={`/illustrations/words/${pose}.webp`} alt="" loading="eager" />
        </button>
      </div>
      <div className="study-summary">
        <dl className={`study-metrics grid gap-x-3 gap-y-2 ${showMinutes ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
          <div className="min-w-0">
            <dt className="text-[11px] text-ink-muted">Cấp độ</dt>
            <dd className="text-base font-bold text-ink tabular-nums" data-testid="home-welcome-level">
              {currentLevel ? `HSK ${currentLevel}` : '—'}
            </dd>
          </div>
          <div className="min-w-0">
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
          <div className="min-w-0">
            <dt className="text-[11px] text-ink-muted inline-flex items-center gap-1">
              <Target className="h-3 w-3 text-primary" aria-hidden="true" /> Hôm nay
            </dt>
            <dd className="text-base font-bold text-ink tabular-nums" data-testid="home-welcome-goal">
              {reviewedToday}/{dailyGoal} từ
            </dd>
          </div>
          {showMinutes && (
            <div className="min-w-0" title="Chỉ tính lúc đang ở màn học và có thao tác">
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

      <div className="study-goal">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span>{done ? 'Đã đạt mục tiêu từ hôm nay' : `Mục tiêu từ ôn hôm nay · ${reviewedToday}/${dailyGoal}`}</span>
          <span role="group" aria-label="Chọn mục tiêu từ mỗi ngày" className="inline-flex gap-1">
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onSelectGoal(g)}
                aria-pressed={g === dailyGoal}
                data-testid={`welcome-goal-btn-${g}`}
                className={`min-h-8 rounded-full px-2.5 text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                  g === dailyGoal ? 'bg-primary text-on-primary' : 'text-ink hover:bg-surface-2'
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
            className={`h-full rounded-full transition-transform duration-300 origin-left ${done ? 'bg-success' : 'bg-primary'}`}
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
      </div>
    </section>
  );
}
