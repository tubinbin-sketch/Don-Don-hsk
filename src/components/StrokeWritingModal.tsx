import React, { useState } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import type { VocabSlide } from '../data/chineseData';
import { useSlideCharacters } from '../hooks/useSlideCharacters';
import { speakChinese } from '../utils/speech';
import { StrokeWritingStudio } from './lesson/StrokeWritingStudio';
import { useWritingSpeed, WritingSpeed } from './lesson/WritingSpeed';
import { Dialog } from './ui/Dialog';

interface StrokeWritingModalProps {
  slide: VocabSlide;
  initialIndex?: number;
  onClose: () => void;
  onToggleLearned: (slideId: string) => void;
}

/** Use the same handwriting checks and per-character progress as the writing room. */
export function StrokeWritingModal({ slide, initialIndex = 0, onClose, onToggleLearned }: StrokeWritingModalProps) {
  const { characters, strokeRequest } = useSlideCharacters(slide);
  const [activeIndex, setActiveIndex] = useState(() => characters[initialIndex] ? initialIndex : 0);
  const { strokeSpeedMs, speechRate } = useWritingSpeed();

  return (
    <Dialog isOpen onClose={onClose} labelledBy="stroke-writing-modal-title"
      maxWidthClass="max-w-lg" testId="stroke-writing-dialog">
      <div className="writing-dialog rounded-3xl bg-surface text-ink shadow-2xl">
        <header className="flex items-center gap-2 pb-3">
          <h2 id="stroke-writing-modal-title" className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-ink-muted">Luyện viết</span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <strong lang="zh-Hans" className="text-2xl font-hanzi">{slide.hanzi}</strong>
              <span lang="zh-Latn-pinyin" className="text-lg font-semibold text-primary-text">{slide.pinyin}</span>
            </span>
          </h2>
          <button type="button" className="study-icon text-primary-text"
            aria-label={`Nghe từ ${slide.hanzi}`} onClick={() => speakChinese(slide.hanzi, speechRate, slide.pinyin)}>
            <Volume2 aria-hidden="true" size={21} />
          </button>
          <button type="button" data-autofocus="true" className="study-icon" onClick={onClose} aria-label="Đóng cửa sổ tập viết">
            <X aria-hidden="true" size={21} />
          </button>
        </header>

        <div className="writing-board">
          {characters.length ? (
            <StrokeWritingStudio
              word={slide.hanzi}
              pinyin={slide.pinyin}
              characters={characters}
              strokeRequest={strokeRequest}
              activeIndex={activeIndex}
              onActiveIndexChange={setActiveIndex}
              strokeSpeedMs={strokeSpeedMs}
              speedControl={<WritingSpeed value={strokeSpeedMs} />}
              speechRate={speechRate}
            />
          ) : <p role="status">Từ này chưa có chữ Hán để luyện viết.</p>}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 pt-3">
          <button type="button" onClick={() => onToggleLearned(slide.id)} aria-pressed={Boolean(slide.learned)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold cursor-pointer aria-pressed:bg-primary-soft aria-pressed:text-primary-text">
            <Check size={16} aria-hidden="true" /> {slide.learned ? 'Đã học từ này' : 'Đánh dấu đã học'}
          </button>
          <button type="button" className="rounded-xl px-4 text-sm font-semibold bg-primary text-on-primary cursor-pointer" onClick={onClose}>Đóng</button>
        </footer>
      </div>
    </Dialog>
  );
}
