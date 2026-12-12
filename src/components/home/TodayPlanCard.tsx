import React from 'react';
import { BookOpen, Check, ChevronRight, ListChecks, Mic, PenLine, RotateCcw, Sparkles } from 'lucide-react';
import type { NextLessonPick, PlanItem, PlanItemId } from '../../utils/dashboardSummary';
import { loadStudyTimeLog, studyMinutesOn } from '../../utils/studyTime';
import { lastSevenDays } from '../../utils/dashboardSummary';

interface TodayPlanCardProps {
  items: PlanItem[];
  /** Word at the learner's saved position, if any. */
  resume: { hanzi: string; pinyin: string; meaning: string; position: number; total: number } | null;
  next: NextLessonPick | null;
  activeDates?: string[];
  onContinue: () => void;
  onPickSlide: (index: number) => void;
  onOpen: (id: PlanItemId) => void;
}

const SKILL: Record<PlanItemId, string> = { vocab: 'vocab', srs: 'vocab', writing: 'write', shadowing: 'listen' };

const ICONS: Record<PlanItemId, React.ComponentType<{ className?: string }>> = {
  vocab: BookOpen,
  srs: RotateCcw,
  writing: PenLine,
  shadowing: Mic,
};

/** "Học hôm nay": resume point + today's plan + 7-day activity strip, all from persisted progress. */
export function TodayPlanCard({ items, resume, next, activeDates, onContinue, onPickSlide, onOpen }: TodayPlanCardProps) {
  const doneCount = items.filter((i) => i.completed).length;
  const log = loadStudyTimeLog();
  const week = lastSevenDays(activeDates).map(day => ({
    ...day, minutes: studyMinutesOn(log, day.key), active: day.active || log[day.key] > 0,
  }));
  const minutes = week.reduce((sum, day) => sum + day.minutes, 0);
  const maxMinutes = Math.max(1, ...week.map(day => day.minutes));
  return (
    <section
      data-testid="home-today-plan"
      aria-labelledby="today-plan-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-(--ds-shadow-card)"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id="today-plan-heading" className="inline-flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <ListChecks className="h-4 w-4 text-primary" aria-hidden="true" /> Học hôm nay
        </h3>
        <span className="text-xs text-ink-muted tabular-nums" data-testid="today-plan-count">
          {doneCount}/{items.length} xong
        </span>
      </div>

      {/* Continue learning */}
      {resume ? (
        <button
          type="button"
          onClick={onContinue}
          data-testid="today-plan-continue"
          className="mt-3 flex w-full items-center gap-3 rounded-xl bg-primary p-3 text-left text-on-primary hover:opacity-95 cursor-pointer"
        >
          <span lang="zh-CN" className="text-2xl font-bold">{resume.hanzi}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs opacity-85">
              Tiếp tục học · từ {resume.position}/{resume.total}
            </span>
            <span className="block truncate text-sm font-semibold">
              {resume.pinyin} — {resume.meaning}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      ) : next ? (
        <button
          type="button"
          onClick={() => onPickSlide(next.index)}
          data-testid="today-plan-start"
          className="mt-3 flex w-full items-center gap-3 rounded-xl bg-primary p-3 text-left text-on-primary cursor-pointer"
        >
          <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm font-semibold">
            Bắt đầu với từ <span lang="zh-CN">{next.slide.hanzi}</span> ({next.slide.hskLevel})
          </span>
          <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      ) : null}

      <ul className="mt-3 divide-y divide-border">
        {items.map((it) => {
          const Icon = ICONS[it.id];
          return (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => onOpen(it.id)}
                data-testid={`today-plan-item-${it.id}`}
                data-completed={it.completed}
                data-skill={SKILL[it.id]}
                className="skill-row flex min-h-12 w-full items-center gap-3 py-2 text-left cursor-pointer hover:bg-surface-2 rounded-lg px-1"
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                    it.completed ? 'bg-success text-white' : 'skill-chip'
                  }`}
                >
                  {it.completed ? <Check className="h-4 w-4" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold ${it.completed ? 'text-ink-muted line-through' : 'text-ink'}`}>
                    {it.label}
                  </span>
                  <span className="block text-xs text-ink-muted">{it.detail}</span>
                </span>
                <span className="sr-only">{it.completed ? 'Đã xong' : 'Chưa xong'}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      {week.some((d) => d.active) ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs text-ink-muted">7 ngày qua · {minutes} phút · {week.filter((d) => d.active).length} ngày có học</p>
          <ol className="mt-2 grid grid-cols-7 gap-1.5" aria-label="Hoạt động 7 ngày qua" data-testid="today-plan-week">
            {week.map((d) => (
              <li key={d.key} className="flex flex-col items-center gap-1">
                <span className="text-xs text-ink-muted tabular-nums">{d.minutes || '–'}</span>
                <span className="week-track" aria-label={`${d.key}, ${d.minutes} phút, ${d.active ? 'có học' : 'chưa học'}`}>
                  <span style={{ height: d.active ? `max(4px, ${100 * d.minutes / maxMinutes}%)` : 0 }} />
                </span>
                <span className={`text-[10px] ${d.isToday ? 'font-bold text-ink' : 'text-ink-muted'}`}>{d.label}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="mt-3 border-t border-border pt-3 text-xs text-ink-muted" data-testid="today-plan-week-empty">
          Hoàn thành mục đầu tiên ở trên để bắt đầu chuỗi ngày học của bạn.
        </p>
      )}
    </section>
  );
}
