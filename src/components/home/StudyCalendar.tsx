import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toDayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Thứ Hai = 0 … Chủ nhật = 6, khớp với thứ tự cột của lịch Việt Nam. */
function mondayFirstIndex(jsDay: number): number {
  return (jsDay + 6) % 7;
}

/**
 * Lịch học theo tháng: đánh dấu những ngày người học thực sự có hoạt động.
 *
 * Dữ liệu lấy từ `activeDates` và `frozenDates` trong tiến độ đã lưu — không
 * dựng ngày mẫu, nên người mới mở app sẽ thấy lịch trống đúng như thực tế.
 */
export function StudyCalendar({
  activeDates = [],
  frozenDates = [],
  todayKey,
  className,
  footer,
}: {
  activeDates?: string[];
  frozenDates?: string[];
  /** Ngày hôm nay dạng YYYY-MM-DD, truyền vào để test được. */
  todayKey: string;
  className?: string;
  footer?: React.ReactNode;
}) {
  const today = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return { year: y, month: (m ?? 1) - 1, day: d ?? 1 };
  }, [todayKey]);

  const [view, setView] = useState({ year: today.year, month: today.month });
  const activeSet = useMemo(() => new Set(activeDates), [activeDates]);
  const frozenSet = useMemo(() => new Set(frozenDates), [frozenDates]);

  const firstWeekday = mondayFirstIndex(new Date(view.year, view.month, 1).getDay());
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const shiftMonth = (delta: number) => {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const activeDaysThisMonth = cells.filter(
    (day) => day !== null && activeSet.has(toDayKey(view.year, view.month, day))
  ).length;

  return (
    <section
      data-testid="home-study-calendar"
      aria-label="Lịch học theo tháng"
      className={`rounded-2xl border border-border bg-surface p-4 shadow-(--ds-shadow-card) ${className ?? ''}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
          Lịch học
        </h3>
        <div className="flex max-w-full items-center justify-between gap-0.5 max-sm:grow">
          <button
            type="button"
            data-testid="home-calendar-prev"
            onClick={() => shiftMonth(-1)}
            aria-label="Tháng trước"
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg text-ink-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span aria-live="polite" className="min-w-0 px-1 text-center text-xs font-semibold text-ink tabular-nums">
            Tháng {view.month + 1}, {view.year}
          </span>
          <button
            type="button"
            data-testid="home-calendar-next"
            onClick={() => shiftMonth(1)}
            aria-label="Tháng sau"
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg text-ink-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label} className="text-[11px] font-semibold text-ink-subtle">
            {label}
          </span>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <span key={`blank-${index}`} aria-hidden="true" />;
          const key = toDayKey(view.year, view.month, day);
          const isToday =
            view.year === today.year && view.month === today.month && day === today.day;
          const studied = activeSet.has(key);
          const frozen = frozenSet.has(key);
          return (
            <span key={key} className="flex flex-col items-center gap-0.5 py-0.5">
              <span
                data-testid={isToday ? 'home-calendar-today' : undefined}
                title={
                  studied
                    ? `Ngày ${day}: đã học`
                    : frozen
                    ? `Ngày ${day}: giữ chuỗi bằng thẻ băng`
                    : `Ngày ${day}: chưa học`
                }
                className={`grid aspect-square w-7 max-w-full place-items-center rounded-full text-xs tabular-nums ${
                  isToday
                    ? 'bg-primary font-bold text-on-primary'
                    : studied
                    ? 'bg-primary-soft font-semibold text-primary-text'
                    : 'text-ink-muted'
                }`}
              >
                {day}
              </span>
              {/* Chấm dưới số: dấu hiệu thứ hai ngoài màu, cho người khó phân biệt màu. */}
              <span
                aria-hidden="true"
                className={`h-1 w-1 rounded-full ${
                  studied ? 'bg-primary' : frozen ? 'bg-highlight' : 'bg-transparent'
                }`}
              />
            </span>
          );
        })}
      </div>

      <p className="mt-2 text-[11px] text-ink-subtle">
        {activeDaysThisMonth > 0
          ? `Đã học ${activeDaysThisMonth} ngày trong tháng này.`
          : 'Chưa có ngày học nào trong tháng này.'}
      </p>
      {footer}
    </section>
  );
}
