import React, { useEffect, useId, useLayoutEffect } from 'react';
import { ArrowRight, ArrowRightLeft, Languages, Loader2, Play, Search, SlidersHorizontal, X } from 'lucide-react';
import { ACTIVE_HSK_LEVELS, dictionaryLevelShortLabel } from '../../utils/hskLevels';
import { platformNames } from '../../utils/videoLinks';
import type { LookupIntent } from '../../utils/lookupIntent';
import { HandwritingAndOcrBar } from './HandwritingAndOcrBar';

export const DICT_LEVELS = ACTIVE_HSK_LEVELS;

export function DictionarySearchBar({
  value, intent, onChange, onSubmit, onMoveSelection, onFocusInput, levels, onToggleLevel,
  busy, resultCount, onStartTool, inputRef, onCompose, onSwitch, onSelectWord, onTranslate, videoOpen,
}: {
  value: string;
  intent: LookupIntent;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onStartTool?: () => void;
  onMoveSelection: (delta: number) => void;
  onFocusInput: () => void;
  levels: number[];
  onToggleLevel: (level: number | null) => void;
  busy: boolean;
  resultCount: number;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  onCompose: (active: boolean) => void;
  onSwitch: () => void;
  onSelectWord: (word: string) => void;
  onTranslate: (text: string) => void;
  videoOpen: boolean;
}) {
  const hintId = useId();
  const term = value.trim();
  const isWord = intent.kind === 'word';
  const isSentence = intent.kind === 'sentence';
  const isVideo = intent.kind === 'video';
  const action = isVideo ? (videoOpen ? 'Đã mở' : 'Mở video') : isSentence ? 'Dịch câu'
    : intent.kind === 'paragraph' ? 'Tách từ' : 'Tra cứu';
  const Icon = isVideo ? Play : isSentence ? Languages : ArrowRight;

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 'px';
    }
  }, [value, inputRef]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.matches('input, textarea, select') || target?.isContentEditable) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inputRef]);

  return (
    <div className="lookup-composer" role="search" aria-label="Tra cứu và dịch" data-intent={intent.kind}>
      <div className="lookup-input-row">
        {busy && isWord ? <Loader2 size={21} className="animate-spin" aria-hidden="true" /> : <Search size={21} aria-hidden="true" />}
        <textarea
          ref={inputRef} rows={1} data-testid="dictionary-search-input"
          value={value} onFocus={onFocusInput} onChange={e => onChange(e.target.value)}
          onCompositionStart={() => onCompose(true)} onCompositionEnd={() => onCompose(false)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (isWord && resultCount && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              onMoveSelection(event.key === 'ArrowDown' ? 1 : -1);
            } else if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              onSubmit();
            } else if (event.key === 'Escape' && value) {
              event.preventDefault();
              onChange('');
            }
          }}
          enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          aria-label="Nhập từ, câu hoặc liên kết video" aria-describedby={hintId}
          placeholder="Nhập từ, câu hoặc link video…"
        />
        {value && (
          <button type="button" data-testid="dictionary-clear-btn" aria-label="Xóa nội dung"
            onClick={() => { onChange(''); inputRef.current?.focus(); }}>
            <X size={19} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="lookup-tools">
        <HandwritingAndOcrBar onStartTool={onStartTool} onSelectWord={onSelectWord} onTranslate={onTranslate}
          actions={<button type="button" className="lookup-submit" onClick={onSubmit}
            data-testid={isSentence ? 'dict-translator-submit-btn' : 'lookup-submit'}
            disabled={intent.kind === 'invalid' || videoOpen}>
            {action} <Icon size={17} aria-hidden="true" />
          </button>} />
      </div>
      <div id={hintId} className="lookup-info">
        {!term && <span>Chữ Hán, pinyin hoặc tiếng Việt</span>}
        {term && isWord && <span role="status">{busy ? (resultCount ? 'Đang tra thêm…' : 'Đang tra…') : resultCount + ' kết quả'}</span>}
        {isSentence && <span>{term.length}/260 ký tự</span>}
        {isVideo && <span role="status"><Play size={15} aria-hidden="true" /> {platformNames[intent.platform]} · {videoOpen ? 'Bài học bên dưới' : 'Sẵn sàng mở bài học'}</span>}
        {intent.kind === 'invalid' && <span role="alert">{intent.message}</span>}
        {intent.kind === 'paragraph' && <span>Đoạn dài hơn 260 ký tự. Tách từ để xem pinyin và nghĩa từng từ.</span>}
        {term && (isSentence || isWord) && <button type="button" onClick={onSwitch} data-testid="lookup-switch">
          <ArrowRightLeft size={14} aria-hidden="true" /> {isSentence ? 'Tra từ điển' : 'Dịch cả câu'}
        </button>}
        {isWord && <details className="lookup-levels">
          <summary><SlidersHorizontal size={14} aria-hidden="true" /> Lọc HSK{levels.length > 0 && ' (' + levels.join(', ') + ')'}</summary>
          <div role="group" aria-label="Lọc theo cấp HSK">
            {[null, ...DICT_LEVELS].map(level => (
              <button type="button" key={level ?? 'all'} data-testid={'dictionary-level-' + (level ?? 'all')}
                aria-pressed={level === null ? !levels.length : levels.includes(level)} onClick={() => onToggleLevel(level)}>
                {level === null ? 'Tất cả' : dictionaryLevelShortLabel(level)}
              </button>
            ))}
          </div>
        </details>}
      </div>
    </div>
  );
}
