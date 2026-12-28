import React from 'react';
import { Link } from 'react-router-dom';
import { useReveal } from '../../hooks/useReveal';
import { Check, ChevronRight, Clock, Route } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import {
  estimateMinutes,
  type LearningPathSummary,
  type NextLessonPick,
} from '../../utils/dashboardSummary';

interface LearningPathCardProps {
  path: LearningPathSummary;
  next: NextLessonPick | null;
  onPickSlide: (index: number) => void;
  onOpenDictionary: () => void;
}

const STATUS_LABEL = { done: 'Hoàn thành', current: 'Đang học', upcoming: 'Sắp tới', empty: 'Chưa có từ' } as const;

/** HSK 1–6 path built only from the learner's current word set and its `learned` flags. */
export function LearningPathCard({ path, next, onPickSlide, onOpenDictionary }: LearningPathCardProps) {
  const remaining = path.totalWords - path.learnedWords;
  useReveal([path.totalWords]);
  return (
    <section
      data-testid="home-learning-path"
      aria-labelledby="learning-path-heading"
      data-skill="read"
      className="skill-card reveal @container rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-(--ds-shadow-card)"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="learning-path-heading" className="inline-flex items-center gap-2 text-sm font-bold text-ink">
          <span className="skill-chip skill-card-icon h-7 w-7 !rounded-lg" aria-hidden="true">
            <Route className="h-4 w-4" />
          </span>
          Lộ trình HSK
        </h3>
        <span className="text-xs text-ink-muted tabular-nums">
          {path.learnedWords}/{path.totalWords} từ
        </span>
      </div>

      <p className="mt-2 text-sm text-ink-muted">Chọn một cấp để học mẫu câu và nghe ví dụ.</p>
      <ol className="level-trail" aria-label="Tiến độ từng cấp HSK">
        {path.levels.map((l) => {
          const pct = l.total ? Math.round((l.learned / l.total) * 100) : 0;
          const tone =
            l.status === 'done'
              ? 'bg-success text-on-primary'
              : l.status === 'current'
                ? 'bg-primary text-on-primary ring-2 ring-primary/30'
                : l.status === 'upcoming'
                  ? 'bg-surface-2 text-ink'
                  : 'bg-surface-2 text-ink-subtle opacity-60';
          return (
            <li
              key={l.level}
              data-testid={`learning-path-level-${l.level}`}
              data-status={l.status}
              className="flex flex-col items-center gap-1"
              title={`HSK ${l.level}: ${STATUS_LABEL[l.status]}${l.total ? ` (${l.learned}/${l.total})` : ''}`}
            >
              <Link to={`/van-hoc?hsk=${l.level}`}>
                <span className="sr-only">Học ngữ pháp HSK {l.status === 'done' ? l.level : ''} </span>
                <span className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold ${tone}`}>
                  {l.status === 'done' ? <Check className="h-4 w-4" aria-hidden="true" /> : l.level}
                </span>
                <span className="text-[10px] text-ink-muted tabular-nums">{l.total ? `${pct}%` : '—'}</span>
                <span className="sr-only"> · {STATUS_LABEL[l.status]}</span>
              </Link>
            </li>
          );
        })}
      </ol>

      {path.totalWords === 0 ? (
        <div className="mt-3 rounded-xl bg-surface-2 p-4 text-sm text-ink-muted" data-testid="home-learning-path-empty">
          Bạn chưa có bộ từ nào. Mở Từ điển để thêm từ vào bài học đầu tiên.
          <button
            type="button"
            onClick={onOpenDictionary}
            className="mt-2 block font-semibold text-primary hover:underline cursor-pointer"
          >
            Mở Từ điển
          </button>
        </div>
      ) : (
        <>
          {next ? (
            <button
              type="button"
              data-testid="home-learning-path-next"
              onClick={() => onPickSlide(next.index)}
              className="mt-4 flex w-full items-center gap-3 rounded-xl bg-surface-2 p-3 text-left hover:bg-tint-rose transition-colors cursor-pointer"
            >
              <span lang="zh-CN" className="max-w-[35%] break-all text-2xl font-bold text-ink">
                {next.slide.hanzi}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-ink-muted">Từ tiếp theo nên học · {next.slide.hskLevel}</span>
                <span className="block truncate text-sm font-semibold text-ink">
                  {next.slide.pinyin} — {next.slide.meaning}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            </button>
          ) : (
            <p className="mt-4 rounded-xl bg-tint-green p-3 text-sm text-tint-green-fg" data-testid="home-learning-path-complete">
              Bạn đã thuộc toàn bộ từ trong bộ hiện tại. Thêm từ mới từ Từ điển để đi tiếp.
            </p>
          )}

          {remaining > 0 && (
            <p className="mt-2 inline-flex items-center gap-1 text-xs text-ink-muted">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Còn {remaining} từ · ước tính ~{estimateMinutes(remaining)} phút
            </p>
          )}
        </>
      )}
    </section>
  );
}

export type { VocabSlide };
