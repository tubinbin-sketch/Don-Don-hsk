import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookOpenCheck,
  PenTool,
  Plus,
  Volume2,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { loadStoredSrsRecords, type SrsWordRecord } from '../../utils/hskStudyHelpers';
import { speakChinese } from '../../utils/speech';
import {
  getWordLearningStatus,
  quickAddWordToPersonalFlashcards,
  type UnifiedWordInput,
} from '../../utils/unifiedVocab';

export interface WordQuickActionsProps {
  word: UnifiedWordInput;
  playbackText?: string;
  slides: VocabSlide[];
  onAddSlides?: (newSlides: VocabSlide[]) => void;
  onPracticeWriting?: (hanzi: string) => void;
  onLookupDetail?: (hanzi: string) => void;
  onSavedToFlashcards?: (hanzi: string, alreadyExisted: boolean) => void;
  compact?: boolean;
  showStatusBadge?: boolean;
  className?: string;
}

/**
 * Component dùng chung WordQuickActions chuẩn hóa theo `wordId` thống nhất:
 * Nghe phát âm · Luyện viết · Lưu Flashcard (tự nhận biết "Đã lưu" & tránh trùng) · Tra chi tiết.
 */
export function WordQuickActions({
  word,
  playbackText = word.hanzi,
  slides,
  onAddSlides,
  onPracticeWriting,
  onLookupDetail,
  onSavedToFlashcards,
  compact = false,
  showStatusBadge = false,
  className = '',
}: WordQuickActionsProps) {
  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides)
  );

  useEffect(() => {
    const sync = () => setSrsRecords(loadStoredSrsRecords(slides));
    sync();
    window.addEventListener('hanu_srs_updated', sync);
    return () => window.removeEventListener('hanu_srs_updated', sync);
  }, [slides]);

  const status = useMemo(
    () => getWordLearningStatus(word.hanzi, slides, srsRecords, undefined, word.pinyin),
    [word.hanzi, word.pinyin, slides, srsRecords]
  );

  const isSavedInSrs = status.inFlashcards;
  const btnHeight = compact ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs';

  const handleQuickSave = () => {
    const result = quickAddWordToPersonalFlashcards(word, slides, onAddSlides);
    setSrsRecords(loadStoredSrsRecords(slides));
    onSavedToFlashcards?.(status.canonicalHanzi || word.hanzi, result.alreadyInSrs);
  };

  return (
    <div
      data-testid="word-quick-actions"
      data-word-id={status.wordId}
      className={`flex flex-wrap items-center gap-1.5 ${className}`}
    >
      <button
        type="button"
        data-testid="word-quick-speak-btn"
        onClick={() => speakChinese(playbackText, undefined, playbackText === word.hanzi ? word.pinyin : undefined)}
        className={`inline-flex ${btnHeight} items-center gap-1.5 rounded-xl bg-surface hover:bg-primary-soft text-ink font-semibold border border-border active:scale-95 transition cursor-pointer`}
      >
        <Volume2 className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
        <span>{playbackText === word.hanzi ? 'Nghe phát âm' : 'Nghe trong câu'}</span>
      </button>

      {onPracticeWriting && (
        <button
          type="button"
          data-testid="word-quick-writing-btn"
          onClick={() => onPracticeWriting(status.canonicalHanzi || word.hanzi)}
          className={`inline-flex ${btnHeight} items-center gap-1.5 rounded-xl bg-surface hover:bg-primary-soft text-ink font-semibold border border-border transition cursor-pointer`}
        >
          <PenTool className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
          <span>Luyện viết</span>
        </button>
      )}

      <button
        type="button"
        data-testid="word-quick-flashcard-btn"
        onClick={handleQuickSave}
        className={`inline-flex ${btnHeight} items-center gap-1.5 rounded-xl font-semibold transition cursor-pointer ${
          isSavedInSrs
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
            : 'bg-primary text-on-primary hover:bg-primary-hover'
        }`}
      >
        {isSavedInSrs ? (
          <>
            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Đã lưu</span>
          </>
        ) : (
          <>
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Lưu Flashcard</span>
          </>
        )}
      </button>

      {onLookupDetail && (
        <button
          type="button"
          data-testid="word-quick-detail-btn"
          onClick={() => onLookupDetail(status.canonicalHanzi || word.hanzi)}
          className={`inline-flex ${btnHeight} items-center gap-1.5 rounded-xl bg-surface hover:bg-primary-soft text-primary font-semibold border border-primary/30 transition cursor-pointer`}
        >
          <BookOpenCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Tra chi tiết</span>
        </button>
      )}

      {showStatusBadge && (
        <span
          data-testid="word-quick-status-badge"
          className="inline-flex items-center rounded-full bg-surface-2 border border-border px-2 py-0.5 text-[11px] font-medium text-ink-muted"
        >
          {status.stageLabel}
        </span>
      )}
    </div>
  );
}

export default WordQuickActions;
