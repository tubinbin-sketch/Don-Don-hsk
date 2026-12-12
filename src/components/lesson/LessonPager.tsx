import { useEffect, useRef } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';

interface Props {
  words: VocabSlide[];
  position: number;
  onSelect: (word: VocabSlide) => void;
  onMove: (delta: number) => void;
}

export function LessonPager({ words, position, onSelect, onMove }: Props) {
  const picker = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (picker.current && !picker.current.contains(event.target as Node)) picker.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const dismiss = () => {
    if (picker.current) picker.current.open = false;
    summary.current?.focus();
  };
  return (
    <nav className="lesson-pager" aria-label="Chuyển từ">
      <button type="button" aria-label="Từ trước" disabled={words.length < 2} onClick={() => onMove(-1)}>
        <ChevronLeft size={19} />
      </button>
      <details ref={picker} onKeyDown={(event) => {
        if (event.key === 'Escape') dismiss();
      }} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
        <summary ref={summary} title="Danh sách từ trong bài">
          <span aria-live="polite">Từ {position + 1}/{words.length}</span>
          <ChevronDown size={15} />
        </summary>
        <div className="lesson-word-list" data-testid="horizontal-vocab-pill-strip">
          {words.map((word, i) => (
            <button key={word.id} type="button" aria-current={position === i ? 'true' : undefined}
              onClick={() => { dismiss(); onSelect(word); }}>
              <small>{i + 1}</small>
              <span lang="zh-Hans" className="font-hanzi">{word.hanzi}</span>
              {word.learned && <Check size={15} data-testid={`learned-green-dot-${word.hanzi}`} aria-label="Đã thuộc" />}
            </button>
          ))}
        </div>
      </details>
      <button type="button" aria-label="Từ tiếp theo" disabled={words.length < 2} onClick={() => onMove(1)}>
        <ChevronRight size={19} />
      </button>
    </nav>
  );
}
