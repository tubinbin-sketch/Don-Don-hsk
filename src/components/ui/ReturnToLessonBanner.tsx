import React, { useEffect, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import {
  clearLearningReturnContext,
  getLearningReturnContext,
  RETURN_CONTEXT_EVENT,
  type LearningReturnContext,
} from '../../utils/learningReturnContext';

interface ReturnToLessonBannerProps {
  currentPathWithSearch: string;
  onReturn: (path: string, context: LearningReturnContext) => void;
}

function isReadingOrPicture(ctx: LearningReturnContext | null) {
  return ctx?.route === '/gioi-thieu' || ctx?.route === '/' || ctx?.route === '/doc';
}

/**
 * Thanh quay lại ngữ cảnh học tập trước đó (Cross-Feature Navigation).
 * Hiện khi người học nhảy từ Shadowing / Video / Bài học sang Từ điển, Luyện viết hoặc Flashcard.
 */
export function ReturnToLessonBanner({
  currentPathWithSearch,
  onReturn,
}: ReturnToLessonBannerProps) {
  const [ctx, setCtx] = useState<LearningReturnContext | null>(() => getLearningReturnContext());

  useEffect(() => {
    const sync = () => setCtx(getLearningReturnContext());
    window.addEventListener(RETURN_CONTEXT_EVENT, sync);
    return () => window.removeEventListener(RETURN_CONTEXT_EVENT, sync);
  }, []);

  const isShortVisit = isReadingOrPicture(ctx);
  const isTool = ['/tu-dien', '/flashcard'].includes(currentPathWithSearch.split('?')[0]);
  useEffect(() => {
    // Only clear on navigation away from tools. The save event fires before the link navigates.
    if (!isTool && isReadingOrPicture(getLearningReturnContext())) clearLearningReturnContext();
  }, [isTool]);
  if (!ctx || (isShortVisit && !isTool)) return null;

  // Nếu đã quay lại đúng trang nguồn thì tự ẩn thanh quay lại
  const normalizedCurrent = currentPathWithSearch.split('#')[0];
  const normalizedSaved = ctx.path.split('#')[0];
  if (normalizedCurrent === normalizedSaved) return null;

  return (
    <div
      role="region"
      aria-label="Quay lại bài đang học"
      data-testid="return-to-lesson-banner"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary-soft/55 px-3.5 py-2.5 text-xs sm:text-sm shadow-xs animate-rise-in"
    >
      <div className="flex flex-1 items-center gap-2.5 min-w-0">
        <button
          type="button"
          data-testid="return-to-lesson-btn"
          onClick={() => {
            const target = ctx;
            clearLearningReturnContext();
            onReturn(target.path, target);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {ctx.route === '/doc' ? 'Về bài đọc' : isShortVisit ? 'Về thẻ tranh' : 'Quay lại bài đang học'}
        </button>
        <div className="min-w-0 truncate text-ink hidden sm:block">
          <span className="font-semibold">{ctx.label}</span>
          {ctx.subtitle && <span className="text-ink-muted"> · {ctx.subtitle}</span>}
        </div>
      </div>

      <button
        type="button"
        aria-label="Đóng thanh quay lại"
        onClick={() => clearLearningReturnContext()}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
