import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BookOpen, BookOpenCheck, FileText, Languages, Play, Search, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { lookupSearch, prefetchDictionary } from '../../utils/dictionaryClient';
import type { DictSearchHit } from '../../utils/dictionarySearch';
import { lookupIntent } from '../../utils/lookupIntent';
import { platformNames } from '../../utils/videoLinks';
import { searchSite, type LessonWordLike, type PassageLike } from '../../utils/globalSearch';
import { cx } from '../ui/cx';

/** Một dòng gợi ý; chọn dòng là mở đúng chỗ. */
export type QuickSearchTarget =
  | { kind: 'page'; path: string }
  | { kind: 'lesson-word'; index: number }
  | { kind: 'passage'; id: string }
  | { kind: 'dictionary'; query: string };

interface Option {
  key: string;
  group: string;
  title: string;
  subtitle: string;
  lang?: string;
  icon: LucideIcon;
  target: QuickSearchTarget;
}

const DICTIONARY_LIMIT = 4;
const DICTIONARY_DEBOUNCE_MS = 150;

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/**
 * Ô tìm chung trên thanh trên cùng: trang và tính năng, từ trong bài học,
 * bài đọc Shadowing và từ điển. Enter khi chưa chọn dòng nào thì tra từ điển,
 * như trước. Phím "/" đưa con trỏ vào ô (Ctrl + K mở Trợ giảng).
 * Trên điện thoại, nút kính lúp mở ô tìm phủ đầu màn hình.
 */
export function HeaderQuickSearch({
  onSelect,
  slides,
  passages,
  includeTeacher,
  hidden = false,
}: {
  onSelect: (target: QuickSearchTarget) => void;
  slides: LessonWordLike[];
  passages: PassageLike[];
  includeTeacher: boolean;
  /** Ẩn khi đang ở chính trang Tra từ (ở đó đã có ô tìm lớn). */
  hidden?: boolean;
}) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [dictHits, setDictHits] = useState<DictSearchHit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const query = value.trim();
  const intent = useMemo(() => lookupIntent(query), [query]);
  const searchQuery = intent.kind === 'video' || intent.kind === 'invalid' || intent.kind === 'paragraph' ? '' : query;

  const site = useMemo(
    () => searchSite({ query: searchQuery, slides, passages, includeTeacher }),
    [searchQuery, slides, passages, includeTeacher]
  );

  // Kho từ nạp trong worker nên tra bất đồng bộ; bỏ kết quả của câu cũ.
  useEffect(() => {
    if (!query || intent.kind !== 'word') {
      setDictHits([]);
      return;
    }
    let stale = false;
    const timer = window.setTimeout(() => {
      lookupSearch(query, { limit: DICTIONARY_LIMIT })
        .then((hits) => {
          if (!stale) setDictHits(hits.slice(0, DICTIONARY_LIMIT));
        })
        .catch(() => {
          if (!stale) setDictHits([]);
        });
    }, DICTIONARY_DEBOUNCE_MS);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [query, intent]);

  const options: Option[] = useMemo(() => {
    const out: Option[] = [];
    if (intent.kind !== 'word') {
      const video = intent.kind === 'video';
      out.push({
        key: 'lookup',
        group: 'Tra cứu & dịch',
        title: video ? 'Học qua ' + platformNames[intent.platform] : intent.kind === 'paragraph'
          ? 'Tách từ trong đoạn văn' : intent.kind === 'invalid' ? 'Kiểm tra nội dung' : 'Dịch câu Trung – Việt',
        subtitle: intent.kind === 'invalid' ? intent.message : video ? 'Mở liên kết trong ô tra cứu' : query.slice(0, 80),
        icon: video ? Play : Languages,
        target: { kind: 'dictionary', query },
      });
    }
    for (const p of site.pages) {
      out.push({
        key: `page-${p.id}`,
        group: 'Trang & tính năng',
        title: p.title,
        subtitle: p.subtitle,
        icon: BookOpenCheck,
        target: { kind: 'page', path: p.path },
      });
    }
    for (const { index, word } of site.lessonWords) {
      out.push({
        key: `lesson-${index}`,
        group: 'Từ trong bài học',
        title: `${word.hanzi} · ${word.pinyin}`,
        subtitle: word.meaning,
        lang: 'zh-CN',
        icon: BookOpen,
        target: { kind: 'lesson-word', index },
      });
    }
    for (const p of site.passages) {
      out.push({
        key: `passage-${p.id}`,
        group: 'Bài đọc Shadowing',
        title: `${p.title} · ${p.titleVi}`,
        subtitle: p.author || 'Bài đọc',
        lang: 'zh-CN',
        icon: FileText,
        target: { kind: 'passage', id: p.id },
      });
    }
    for (const { entry } of dictHits) {
      out.push({
        key: `dict-${entry.hanzi}`,
        group: 'Từ điển',
        title: `${entry.hanzi} · ${entry.pinyin}`,
        subtitle: entry.meaning,
        lang: 'zh-CN',
        icon: Search,
        target: { kind: 'dictionary', query: entry.hanzi },
      });
    }
    return out;
  }, [site, dictHits, intent, query]);

  const groups = useMemo(() => {
    const out: { name: string; items: { opt: Option; i: number }[] }[] = [];
    options.forEach((opt, i) => {
      const last = out[out.length - 1];
      if (last && last.name === opt.group) last.items.push({ opt, i });
      else out.push({ name: opt.group, items: [{ opt, i }] });
    });
    return out;
  }, [options]);

  useEffect(() => setActiveIdx(-1), [query]);

  // "/" đưa con trỏ vào ô tìm khi người học không đang gõ ở ô khác.
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      e.preventDefault();
      if (window.matchMedia('(min-width: 768px)').matches) inputRef.current?.focus();
      else setMobileOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hidden]);

  const wasMobileOpen = useRef(false);
  useEffect(() => {
    if (mobileOpen) inputRef.current?.focus();
    else if (wasMobileOpen.current) mobileTriggerRef.current?.focus();
    wasMobileOpen.current = mobileOpen;
  }, [mobileOpen]);

  if (hidden) return null;

  const close = () => {
    setOpen(false);
    setMobileOpen(false);
    setActiveIdx(-1);
  };

  const choose = (target: QuickSearchTarget) => {
    onSelect(target);
    setValue('');
    close();
    inputRef.current?.blur();
  };

  const showList = (open || mobileOpen) && query.length > 0;
  const activeOption = activeIdx >= 0 ? options[activeIdx] : undefined;

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'ArrowDown' && options.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp' && options.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === 'Escape') {
      if (showList) {
        e.preventDefault();
        setOpen(false);
        setActiveIdx(-1);
      } else if (mobileOpen) {
        setMobileOpen(false);
      }
    }
  };

  const form = (
    <form
      role="search"
      className={cx(
        'relative min-w-0 flex-1',
        mobileOpen ? 'block' : 'hidden md:block md:max-w-[34rem]'
      )}
      onSubmit={(event) => {
        event.preventDefault();
        choose(activeOption ? activeOption.target : { kind: 'dictionary', query });
      }}
    >
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="search"
        data-testid="header-quick-search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${listId}-${activeOption.key}` : undefined}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setActiveIdx(-1);
          setOpen(true);
        }}
        onFocus={() => {
          prefetchDictionary();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Tìm trong web: từ vựng, bài học, tính năng"
        placeholder="Từ, câu, link video, bài học…"
        className="lg-solid w-full h-10 rounded-xl border border-border/90 bg-surface-2/55 pl-10 pr-12 text-[13.5px] text-ink placeholder:text-ink-subtle transition-colors hover:border-border-strong focus:bg-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      {mobileOpen ? (
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Đóng ô tìm kiếm"
          className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink-muted hover:bg-surface-2 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-border-strong/70 bg-surface px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-subtle"
        >
          /
        </kbd>
      )}

      <span role="status" className="sr-only">
        {showList ? `${options.length} kết quả` : ''}
      </span>
      <div
        id={listId}
        role="listbox"
        aria-label="Kết quả tìm kiếm"
        data-testid="header-quick-search-results"
        hidden={!showList}
        // lg-solid: danh sách nổi trong thanh kính phải đục hẳn, nếu không chữ bị nền phía sau lộ qua.
        className="lg-solid absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 max-h-[min(70vh,28rem)] overflow-y-auto rounded-2xl border border-border-strong bg-surface p-2 shadow-(--ds-shadow-overlay)"
      >
        {options.length === 0 ? (
          <p className="px-3 py-2 text-sm text-ink-muted">
            Bấm Enter để tra từ, dịch câu hoặc mở liên kết video.
          </p>
        ) : (
          groups.map(({ name, items }) => (
            <div key={name} role="group" aria-label={name}>
              <div
                aria-hidden="true"
                className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted"
              >
                {name}
              </div>
              {items.map(({ opt, i }) => {
                const Icon = opt.icon;
                const isActive = i === activeIdx;
                return (
                  <div
                    key={opt.key}
                    id={`${listId}-${opt.key}`}
                    role="option"
                    aria-selected={isActive}
                    data-testid={`header-quick-search-option-${opt.key}`}
                    // Giữ con trỏ trong ô để onBlur không đóng danh sách trước khi chọn.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(opt.target)}
                    className={cx(
                      'lg-solid flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-surface-2',
                      isActive ? 'bg-surface-2' : ''
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
                    <span className="min-w-0">
                      <span lang={opt.lang} className="block truncate text-sm font-semibold text-ink">
                        {opt.title}
                      </span>
                      <span className="block truncate text-xs text-ink-muted">{opt.subtitle}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </form>
  );

  return (
    <>
      {mobileOpen ? (
        <div className="lg-solid fixed inset-x-0 top-0 z-50 flex items-center gap-2 border-b border-border bg-surface p-3 md:hidden">
          {form}
        </div>
      ) : (
        form
      )}
      <button
        type="button"
        ref={mobileTriggerRef}
        data-testid="header-quick-search-btn"
        onClick={() => setMobileOpen(true)}
        aria-label="Mở ô tìm kiếm"
        className="md:hidden grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-ink hover:bg-surface-2 cursor-pointer"
      >
        <Search className="h-4.5 w-4.5" aria-hidden="true" />
      </button>
    </>
  );
}
