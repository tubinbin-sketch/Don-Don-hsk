import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpenCheck, History, Search, Sparkles, Trash2 } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { createCustomVocabSlide, SMART_HANZI_DICTIONARY } from '../../utils/chineseEngine';
import {
  lookupEntry,
  lookupFrequent,
  lookupRelated,
  lookupSearch,
  prefetchDictionary,
} from '../../utils/dictionaryClient';
import {
  levelLabel,
  type DictEntry,
  type DictSearchHit,
} from '../../utils/dictionarySearch';
import { findExamplesForWord } from '../../utils/dictionaryExamples';
import { clearRecentLookups, loadRecentLookups, rememberLookup } from '../../utils/dictionaryHistory';
import { SHADOWING_LIBRARY } from '../../utils/shadowing';
import { GlassIcon } from '../ui/GlassIcon';
import { PinyinText } from '../lesson/LessonWordHero';
import { DictionarySearchBar } from './DictionarySearchBar';
import { WordDetailCard } from './WordDetailCard';

/** Chờ người học gõ xong mới tra, nên ô tra từ không giật trên điện thoại. */
const DEBOUNCE_MS = 170;

function entryToSlide(entry: DictEntry, index: number): VocabSlide | null {
  return createCustomVocabSlide(
    {
      hanzi: entry.hanzi,
      pinyin: entry.pinyin,
      hanViet: entry.hanViet,
      meaning: entry.meaning || entry.hanzi,
      hskLevel: levelLabel(entry.level),
      partOfSpeech: entry.pos[0] || '',
    },
    index
  );
}

export function DictionaryStudio({
  slides,
  onAddSlides,
  onOpenWritingModal,
  onGoFlashcards,
  initialQuery = '',
  toneColors = true,
}: {
  slides: VocabSlide[];
  onAddSlides: (slides: VocabSlide[]) => void;
  onOpenWritingModal: (slide: VocabSlide) => void;
  onGoFlashcards: () => void;
  initialQuery?: string;
  toneColors?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [hits, setHits] = useState<DictSearchHit[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<DictEntry | null>(null);
  const [related, setRelated] = useState<DictEntry[]>([]);
  const [suggested, setSuggested] = useState<DictEntry[]>([]);
  const [recent, setRecent] = useState<string[]>(() => loadRecentLookups());
  const [cursor, setCursor] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestRef = useRef(0);

  // Nạp kho từ ngay khi mở trang để lần gõ đầu đã có kết quả.
  useEffect(() => {
    prefetchDictionary();
    let active = true;
    lookupFrequent(1, 10).then((words) => {
      if (active) setSuggested(words);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setHits([]);
      setBusy(false);
      return;
    }
    // Gõ từ khoá mới thì quay về danh sách kết quả (trên điện thoại thẻ chi
    // tiết chiếm cả màn hình, nếu giữ lại thì không thấy kết quả mới).
    setSelected((prev) => (prev && prev.hanzi !== term ? null : prev));
    setBusy(true);
    const token = ++requestRef.current;
    const timer = window.setTimeout(() => {
      lookupSearch(term, { levels, limit: 40 })
        .then((found) => {
          if (token !== requestRef.current) return;
          setHits(found);
          setCursor(0);
        })
        .finally(() => {
          if (token === requestRef.current) setBusy(false);
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, levels]);

  const openWord = useCallback((entry: DictEntry | null) => {
    if (!entry) return;
    setSelected(entry);
    setRecent(rememberLookup(entry.hanzi));
    setNotice(null);
    lookupRelated(entry.hanzi, 12).then(setRelated);
  }, []);

  const openByHanzi = useCallback(
    (hanzi: string) => {
      lookupEntry(hanzi).then((entry) => {
        if (entry) openWord(entry);
        else {
          setQuery(hanzi);
          inputRef.current?.focus();
        }
      });
    },
    [openWord]
  );

  /**
   * Khi sang đây từ chỗ khác (ví dụ bấm một chữ trong Shadowing), mở luôn thẻ
   * chi tiết của từ đó nếu kho có đúng từ.
   */
  useEffect(() => {
    const term = initialQuery.trim();
    if (!term) return;
    setQuery(term);
    lookupEntry(term).then((entry) => {
      if (entry) openWord(entry);
    });
    // openWord không đổi giữa các lần render nên chỉ cần theo initialQuery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const slideForEntry = useMemo(
    () => (selected ? entryToSlide(selected, slides.length + 1) : null),
    [selected, slides.length]
  );

  const examples = useMemo(
    () =>
      selected
        ? findExamplesForWord(selected.hanzi, {
            slides,
            smartDict: SMART_HANZI_DICTIONARY,
            sentences: SHADOWING_LIBRARY.map((item) => ({
              hanzi: item.hanzi,
              pinyin: item.pinyin,
              meaning: item.meaning,
              sourceLabel: `HSK ${item.level}`,
            })),
          })
        : [],
    [selected, slides]
  );

  const alreadyInDeck = Boolean(selected && slides.some((slide) => slide.hanzi === selected.hanzi));

  const addToDeck = (then?: () => void) => {
    if (!selected || !slideForEntry) return;
    if (!alreadyInDeck) onAddSlides([slideForEntry]);
    setNotice(
      alreadyInDeck
        ? `${selected.hanzi} đã có trong danh sách học.`
        : `Đã thêm ${selected.hanzi} vào danh sách học.`
    );
    then?.();
  };

  const toggleLevel = (level: number | null) => {
    if (level === null) {
      setLevels([]);
      return;
    }
    setLevels((prev) => (prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]));
  };

  const moveSelection = (delta: number) => {
    if (hits.length === 0) return;
    setCursor((prev) => Math.min(hits.length - 1, Math.max(0, prev + delta)));
  };

  return (
    <section className="space-y-6" aria-labelledby="dictionary-heading">
      <header className="liquid-glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <GlassIcon icon={BookOpenCheck} size="md" />
          <div className="min-w-0">
            <h2 id="dictionary-heading" className="text-xl font-semibold text-ink">
              Tra từ HSK
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Hơn 10.900 từ HSK 3.0 cấp 1–9. Tra xong thêm được ngay vào danh sách học, Flashcard
              hoặc luyện viết.
            </p>
          </div>
        </div>
        <div className="mt-5">
          <DictionarySearchBar
            value={query}
            onChange={setQuery}
            onSubmit={() => openWord(hits[cursor]?.entry || hits[0]?.entry || null)}
            onMoveSelection={moveSelection}
            onFocusInput={prefetchDictionary}
            levels={levels}
            onToggleLevel={toggleLevel}
            busy={busy}
            resultCount={query.trim() ? hits.length : null}
            inputRef={inputRef}
          />
        </div>
      </header>

      {notice && (
        <p
          role="status"
          data-testid="dictionary-notice"
          className="rounded-xl bg-success-soft px-4 py-2.5 text-sm font-medium text-success"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Kết quả tra */}
        <div className={`min-w-0 space-y-3 ${selected ? 'hidden lg:block' : ''}`}>
          {query.trim() ? (
            hits.length > 0 ? (
              <ul className="space-y-2" data-testid="dictionary-results">
                {hits.map((hit, i) => (
                  <li key={`${hit.entry.hanzi}-${i}`}>
                    <button
                      type="button"
                      data-testid={`dictionary-result-${i}`}
                      onClick={() => openWord(hit.entry)}
                      onMouseEnter={() => setCursor(i)}
                      aria-current={i === cursor ? 'true' : undefined}
                      className={`w-full rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                        i === cursor
                          ? 'border-primary bg-primary-soft/40'
                          : 'border-border bg-surface hover:bg-surface-2'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span lang="zh-CN" className="font-hanzi text-xl font-semibold text-ink">
                          {hit.entry.hanzi}
                        </span>
                        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                          {levelLabel(hit.entry.level)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm">
                        <PinyinText pinyin={hit.entry.pinyin} toneColors={toneColors} />
                        {hit.entry.hanViet && (
                          <span className="ml-1.5 text-ink-subtle">· {hit.entry.hanViet}</span>
                        )}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{hit.entry.meaning}</p>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              !busy && (
                <p
                  data-testid="dictionary-empty"
                  className="rounded-2xl border border-border bg-surface p-4 text-sm text-ink-muted"
                >
                  Không tìm thấy từ nào khớp “{query.trim()}”. Thử gõ pinyin không dấu, âm Hán Việt
                  hoặc bớt bộ lọc cấp HSK.
                </p>
              )
            )
          ) : (
            <div className="space-y-4">
              {recent.length > 0 && (
                <section className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                      Vừa tra
                    </h3>
                    <button
                      type="button"
                      onClick={() => setRecent(clearRecentLookups())}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Xoá
                    </button>
                  </div>
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {recent.map((word) => (
                      <li key={word}>
                        <button
                          type="button"
                          onClick={() => openByHanzi(word)}
                          lang="zh-CN"
                          className="min-h-9 rounded-lg bg-surface-2 px-2.5 font-hanzi text-base text-ink hover:bg-primary-soft hover:text-primary cursor-pointer"
                        >
                          {word}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="rounded-2xl border border-border bg-surface p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Sparkles className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Từ thông dụng HSK 1
                </h3>
                <ul className="mt-2.5 flex flex-wrap gap-1.5" data-testid="dictionary-suggested">
                  {suggested.map((entry) => (
                    <li key={entry.hanzi}>
                      <button
                        type="button"
                        onClick={() => openWord(entry)}
                        lang="zh-CN"
                        title={`${entry.pinyin} — ${entry.meaning}`}
                        className="min-h-9 rounded-lg bg-surface-2 px-2.5 font-hanzi text-base text-ink hover:bg-primary-soft hover:text-primary cursor-pointer"
                      >
                        {entry.hanzi}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>

        {/* Thẻ chi tiết */}
        <div className="min-w-0">
          {selected && slideForEntry ? (
            <>
              <button
                type="button"
                data-testid="dictionary-back-btn"
                onClick={() => setSelected(null)}
                className="mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Về danh sách kết quả
              </button>
              <WordDetailCard
                entry={selected}
                slide={slideForEntry}
                examples={examples}
                related={related}
                alreadyInDeck={alreadyInDeck}
                onAddToDeck={() => addToDeck()}
                onAddToFlashcards={() => addToDeck(onGoFlashcards)}
                onPractiseWriting={() => {
                  if (!alreadyInDeck) onAddSlides([slideForEntry]);
                  onOpenWritingModal(slideForEntry);
                }}
                onSelectWord={openByHanzi}
                toneColors={toneColors}
              />
            </>
          ) : (
            <div
              data-testid="dictionary-placeholder"
              className="grid min-h-60 place-items-center rounded-3xl border border-dashed border-border bg-surface/60 p-8 text-center"
            >
              <div className="space-y-2">
                <GlassIcon icon={Search} size="lg" tone="gold" className="mx-auto" />
                <p className="text-sm text-ink-muted">
                  Chọn một từ để xem pinyin, âm Hán Việt, bộ thủ, chiết tự, câu ví dụ và ảnh minh
                  họa.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-ink-subtle">
        Nguồn kho từ: danh sách HSK 3.0 (complete-hsk-vocabulary, MIT) · nghĩa tiếng Việt từ CVDICT
        (CC BY-SA 4.0, dịch từ CC-CEDICT) · âm Hán Việt từ hanviet-pinyin-wordlist (MIT).
      </p>
    </section>
  );
}

export default DictionaryStudio;
