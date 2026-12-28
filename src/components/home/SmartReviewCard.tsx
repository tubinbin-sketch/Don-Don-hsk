import React from 'react';
import { AlertCircle, Brain, ChevronRight, Layers } from 'lucide-react';
import type { SrsWordRecord } from '../../utils/hskStudyHelpers';

interface SmartReviewCardProps {
  dueCount: number;
  mistakes: SrsWordRecord[];
  reviewedRecords: number;
  onReview: () => void;
}

/** Smart Review: due SRS words + mistake notebook, only from persisted SRS records. */
export function SmartReviewCard({ dueCount, mistakes, reviewedRecords, onReview }: SmartReviewCardProps) {
  const top = mistakes.slice(0, 4);
  return (
    <section
      data-testid="home-smart-review"
      data-skill="vocab"
      aria-labelledby="smart-review-heading"
      className="skill-card overflow-hidden rounded-2xl border border-border bg-surface p-5 shadow-(--ds-shadow-card)"
    >
      <h3 id="smart-review-heading" className="inline-flex items-center gap-2 text-sm font-bold text-ink">
        <Brain className="h-4 w-4 skill-text" aria-hidden="true" /> Ôn tập thông minh
      </h3>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-surface-2 p-2.5">
          <dt className="text-[11px] text-ink-muted">Đến hạn ôn</dt>
          <dd className="text-lg font-bold tabular-nums text-ink" data-testid="smart-review-due">{dueCount}</dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-2.5">
          <dt className="text-[11px] text-ink-muted">Từ hay sai</dt>
          <dd className="text-lg font-bold tabular-nums text-ink" data-testid="smart-review-mistakes">{mistakes.length}</dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-2.5">
          <dt className="text-[11px] text-ink-muted">Đã ôn qua</dt>
          <dd className="text-lg font-bold tabular-nums text-ink">{reviewedRecords}</dd>
        </div>
      </dl>

      {top.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Từ cần chú ý">
          {top.map((m) => (
            <li
              key={m.slideId}
              className="inline-flex items-center gap-1 rounded-full bg-tint-rose px-2.5 py-1 text-xs text-ink"
              title={`${m.pinyin} — ${m.meaning}`}
            >
              <AlertCircle className="h-3 w-3 text-cinnabar" aria-hidden="true" />
              <span lang="zh-CN" className="font-semibold">{m.hanzi}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-ink-muted">
          {reviewedRecords === 0
            ? 'Chưa có lịch sử ôn tập. Lật vài thẻ Flashcard để hệ thống bắt đầu nhắc ôn.'
            : 'Không có từ nào trong sổ từ sai. Tốt lắm!'}
        </p>
      )}

      <button
        type="button"
        onClick={onReview}
        data-testid="smart-review-cta"
        className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 cursor-pointer"
      >
        <Layers className="h-4 w-4" aria-hidden="true" />
        {dueCount > 0 ? `Ôn ${dueCount} từ ngay` : 'Mở Flashcard'}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
