import React from 'react';
import {
  AudioLines,
  BookmarkCheck,
  Check,
  Layers,
  PenTool,
  Plus,
  Volume2,
} from 'lucide-react';
import type { UnifiedWordStatus } from '../../utils/unifiedVocab';
import { getSlowSpeechRate, speakChinese } from '../../utils/speech';

interface WordLearningActionBarProps {
  hanzi: string;
  status: UnifiedWordStatus;
  onQuickAddToFlashcards?: () => void;
  onAddToDeck?: () => void;
  onOpenFlashcards?: () => void;
  onPracticeWriting?: () => void;
  onPracticeSpeaking?: () => void;
  compact?: boolean;
}

const STAGE_BADGE_STYLES: Record<UnifiedWordStatus['stage'], string> = {
  unseen: 'bg-surface-2 text-ink-muted border-border',
  learning: 'bg-primary-soft/70 text-primary border-primary/30',
  due: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  mastered: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
};

/**
 * Word Learning Action System dùng chung toàn hệ thống (Từ điển, Bài học, Shadowing, Video).
 * Hiển thị đúng trạng thái hợp nhất của từ vựng (đã học, trong bộ từ, trong SRS) và 1 chạm chuyển bước học.
 */
export function WordLearningActionBar({
  hanzi,
  status,
  onQuickAddToFlashcards,
  onAddToDeck,
  onOpenFlashcards,
  onPracticeWriting,
  onPracticeSpeaking,
  compact = false,
}: WordLearningActionBarProps) {
  return (
    <div
      data-testid="word-learning-action-bar"
      className={`rounded-2xl border border-border bg-surface-2/55 ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          Các bước học từ này
        </span>
        <span
          data-testid="word-unified-status-badge"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STAGE_BADGE_STYLES[status.stage]}`}
        >
          {status.stage === 'mastered' && <Check className="h-3 w-3" aria-hidden="true" />}
          {status.stageLabel}
          {status.reviewCount > 0 && ` · Đã ôn ${status.reviewCount} lần`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="dictionary-speak-btn"
          onClick={() => speakChinese(hanzi)}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface hover:bg-primary-soft text-ink text-xs font-semibold border border-border active:scale-95 transition cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          Nghe phát âm
        </button>

        <button
          type="button"
          data-testid="dictionary-speak-slow-btn"
          onClick={() => speakChinese(hanzi, getSlowSpeechRate())}
          title="Nghe chậm hơn tốc độ đã chọn"
          className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl bg-surface hover:bg-primary-soft text-ink text-xs font-semibold border border-border transition cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          Nghe chậm
        </button>

        {onPracticeWriting && (
          <button
            type="button"
            data-testid="dictionary-practice-writing-btn"
            onClick={onPracticeWriting}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface hover:bg-primary-soft text-ink text-xs font-semibold border border-border transition cursor-pointer"
          >
            <PenTool className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            Luyện viết
          </button>
        )}

        {onPracticeSpeaking && (
          <button
            type="button"
            data-testid="word-action-speaking-btn"
            onClick={onPracticeSpeaking}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface hover:bg-primary-soft text-ink text-xs font-semibold border border-border transition cursor-pointer"
          >
            <AudioLines className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            Luyện nói
          </button>
        )}

        {onQuickAddToFlashcards && (
          <button
            type="button"
            data-testid="dictionary-quick-add-flashcard-btn"
            onClick={onQuickAddToFlashcards}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
              status.inFlashcards && status.inDeck
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {status.inFlashcards && status.inDeck ? (
              <>
                <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Đã lưu Flashcard
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Lưu nhanh Flashcard
              </>
            )}
          </button>
        )}

        {onAddToDeck && (
          <button
            type="button"
            data-testid="dictionary-add-deck-btn"
            disabled={status.inDeck}
            onClick={onAddToDeck}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface hover:bg-primary-soft disabled:opacity-60 text-ink text-xs font-semibold border border-border transition cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            {status.inDeck ? 'Đã có trong danh sách học' : 'Thêm vào bộ từ'}
          </button>
        )}

        {onOpenFlashcards && (
          <button
            type="button"
            data-testid="dictionary-add-flashcard-btn"
            onClick={onOpenFlashcards}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface hover:bg-primary-soft text-primary text-xs font-semibold border border-primary/30 transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            Kiểm tra trí nhớ (SRS)
          </button>
        )}
      </div>
    </div>
  );
}
