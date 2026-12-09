import React, { useEffect, useId, useRef } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { ACTIVE_HSK_LEVELS, dictionaryLevelShortLabel } from '../../utils/hskLevels';

/**
 * Chip lọc cấp chỉ còn HSK 1–6. Từ vượt cấp vẫn tra được khi gõ thẳng, nhưng
 * không có chip riêng vì đó không phải cấp ứng dụng đang dạy.
 */
export const DICT_LEVELS = ACTIVE_HSK_LEVELS;

/**
 * Ô tra từ: gõ được chữ Hán, pinyin (có dấu hay không), âm Hán Việt hoặc nghĩa
 * tiếng Việt. Phím ↑ ↓ chọn gợi ý, Enter mở từ, Esc xoá ô.
 */
export function DictionarySearchBar({
  value,
  onChange,
  onSubmit,
  onMoveSelection,
  onFocusInput,
  levels,
  onToggleLevel,
  busy,
  resultCount,
  inputRef,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onMoveSelection: (delta: number) => void;
  onFocusInput?: () => void;
  levels: number[];
  onToggleLevel: (level: number | null) => void;
  busy: boolean;
  resultCount: number | null;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const hintId = useId();
  const localRef = useRef<HTMLInputElement | null>(null);
  const ref = inputRef || localRef;

  // Gõ "/" ở bất kỳ đâu trong trang là nhảy vào ô tra từ.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      event.preventDefault();
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-subtle">
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <input
          ref={ref}
          data-testid="dictionary-search-input"
          type="search"
          value={value}
          onFocus={onFocusInput}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              onMoveSelection(1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              onMoveSelection(-1);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              onSubmit();
            } else if (event.key === 'Escape' && value) {
              event.preventDefault();
              onChange('');
            }
          }}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Tra từ tiếng Trung"
          aria-describedby={hintId}
          placeholder="Gõ chữ Hán, pinyin, âm Hán Việt hay nghĩa tiếng Việt"
          className="w-full min-h-14 rounded-2xl border border-border bg-surface pl-12 pr-11 text-lg text-ink placeholder:text-ink-subtle/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        {value && (
          <button
            type="button"
            data-testid="dictionary-clear-btn"
            onClick={() => {
              onChange('');
              ref.current?.focus();
            }}
            aria-label="Xoá ô tra từ"
            className="absolute right-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <p id={hintId} className="text-xs text-ink-subtle">
        Gõ chữ Hán, pinyin (có dấu hoặc không), âm Hán Việt hay nghĩa tiếng Việt. Bấm{' '}
        <kbd className="rounded border border-border px-1">/</kbd> để vào ô này,{' '}
        <kbd className="rounded border border-border px-1">↑</kbd>{' '}
        <kbd className="rounded border border-border px-1">↓</kbd> chọn,{' '}
        <kbd className="rounded border border-border px-1">Enter</kbd> mở từ.
        {resultCount !== null && (
          <span className="ml-1 tabular-nums">· {resultCount} kết quả</span>
        )}
      </p>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo cấp HSK">
        <button
          type="button"
          data-testid="dictionary-level-all"
          aria-pressed={levels.length === 0}
          onClick={() => onToggleLevel(null)}
          className={`min-h-9 rounded-xl px-3 text-sm font-medium transition-colors cursor-pointer ${
            levels.length === 0
              ? 'bg-primary text-on-primary'
              : 'border border-border bg-surface text-ink hover:bg-surface-2'
          }`}
        >
          Tất cả
        </button>
        {DICT_LEVELS.map((level) => {
          const active = levels.includes(level);
          return (
            <button
              key={level}
              type="button"
              data-testid={`dictionary-level-${level}`}
              aria-pressed={active}
              onClick={() => onToggleLevel(level)}
              className={`min-h-9 rounded-xl px-3 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'border border-border bg-surface text-ink hover:bg-surface-2'
              }`}
            >
              {dictionaryLevelShortLabel(level)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
