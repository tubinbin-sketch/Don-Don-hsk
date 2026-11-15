import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpenCheck,
  FolderPlus,
  History,
  Layers,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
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
  hasHanzi,
  levelLabel,
  normalizeTraditionalToSimplified,
  type DictEntry,
  type DictSearchHit,
} from '../../utils/dictionarySearch';
import { findExamplesForWord } from '../../utils/dictionaryExamples';
import { clearRecentLookups, loadRecentLookups, rememberLookup } from '../../utils/dictionaryHistory';
import { SHADOWING_LIBRARY } from '../../utils/shadowing';
import { initLexiconIndexedDb } from '../../services/lexiconDb';
import {
  convertNotebookWordsToSlides,
  createPersonalNotebook,
  loadPersonalNotebooks,
  PREBUILT_TOPIC_DECKS,
  type PersonalNotebook,
} from '../../utils/notebooksAndTopics';
import { GlassIcon } from '../ui/GlassIcon';
import { PinyinText } from '../lesson/LessonWordHero';
import { DictionarySearchBar } from './DictionarySearchBar';
import { HandwritingAndOcrBar } from './HandwritingAndOcrBar';
import { WordDetailCard } from './WordDetailCard';

/** Chờ người học gõ xong mới tra, nên ô tra từ không giật trên điện thoại. */
const DEBOUNCE_MS = 150;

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
  const [notebooks, setNotebooks] = useState<PersonalNotebook[]>(() => loadPersonalNotebooks());
  const [newNotebookName, setNewNotebookName] = useState('');
  const [showNotebookCreator, setShowNotebookCreator] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestRef = useRef(0);

  // Nạp kho từ & khởi tạo IndexedDB Lexicon ngay khi mở trang
  useEffect(() => {
    prefetchDictionary();
    void initLexiconIndexedDb();
    let active = true;
    lookupFrequent(1, 10).then((words) => {
      if (active) setSuggested(words);
    });
    const syncNotebooks = () => setNotebooks(loadPersonalNotebooks());
    window.addEventListener('hanu_notebooks_updated', syncNotebooks);
    return () => {
      active = false;
      window.removeEventListener('hanu_notebooks_updated', syncNotebooks);
    };
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setHits([]);
      setBusy(false);
      return;
    }
    setSelected((prev) =>
      prev && prev.hanzi !== term && prev.hanzi !== normalizeTraditionalToSimplified(term)
        ? null
        : prev
    );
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
      const clean = normalizeTraditionalToSimplified(hanzi.trim());
      setQuery(clean);
      lookupEntry(clean).then((entry) => {
        if (entry) openWord(entry);
        else {
          inputRef.current?.focus();
        }
      });
    },
    [openWord]
  );

  useEffect(() => {
    const term = initialQuery.trim();
    if (!term) return;
    setQuery(term);
    lookupEntry(normalizeTraditionalToSimplified(term)).then((entry) => {
      if (entry) openWord(entry);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  // Automatic sentence segmentation tokens when user pastes a long Chinese phrase/sentence
  const sentenceTokens = useMemo(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3 || !hasHanzi(trimmed)) return [];
    const simplified = normalizeTraditionalToSimplified(trimmed);
    const chars = Array.from(simplified).filter((ch) => hasHanzi(ch));
    if (chars.length < 3) return [];
    // Group into 2-char known words or single chars for quick click
    const out: string[] = [];
    for (let i = 0; i < chars.length; i++) {
      if (i + 1 < chars.length) {
        const pair = chars[i] + chars[i + 1];
        if (['词典', '温暖', '银行', '坚持', '春天', '阳光', '汉越', '中国', '学习', '朋友'].includes(pair)) {
          out.push(pair);
          i++;
          continue;
        }
      }
      out.push(chars[i]);
    }
    return Array.from(new Set(out));
  }, [query]);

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

  const handleReviewDeckInFlashcards = (deckName: string, words: PersonalNotebook['words']) => {
    const converted = convertNotebookWordsToSlides(words, slides);
    const newOnes = converted.filter((c) => !slides.some((s) => s.hanzi === c.hanzi));
    if (newOnes.length > 0) {
      onAddSlides(newOnes);
    }
    setNotice(`Đã nạp bộ "${deckName}" (${converted.length} từ) vào Flashcard SRS!`);
    onGoFlashcards();
  };

  const handleCreateNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNotebookName.trim()) return;
    setNotebooks(createPersonalNotebook(newNotebookName.trim()));
    setNewNotebookName('');
    setShowNotebookCreator(false);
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
    <section className="space-y-5 pb-6" aria-labelledby="dictionary-heading" data-testid="dictionary-studio">
      {/* 1. Header: Tiêu đề, mô tả ngắn, hành động phụ */}
      <header className="rounded-3xl bg-surface border border-border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-(--ds-shadow-card)">
        <div className="flex items-start gap-3.5 min-w-0">
          <GlassIcon icon={BookOpenCheck} size="md" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="dictionary-heading" className="text-xl font-bold text-ink">
                Từ điển Hán ngữ &amp; HSK 3.0
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-primary text-xs font-semibold">
                10.900+ mục từ
              </span>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-ink-muted">
              Tra cứu tức thì bằng chữ Hán, Pinyin có/không dấu, âm Hán Việt hoặc nghĩa tiếng Việt — tích hợp chiết tự Lục thư và ví dụ song ngữ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="dict-header-notebook-btn"
            onClick={() => setShowNotebookCreator((v) => !v)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface-2/70 hover:bg-surface-2 px-3.5 text-xs sm:text-sm font-semibold text-ink transition-colors cursor-pointer"
          >
            <FolderPlus className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Sổ tay ({notebooks.length})</span>
          </button>
          <button
            type="button"
            onClick={onGoFlashcards}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover px-3.5 text-xs sm:text-sm font-semibold text-on-primary transition-colors cursor-pointer"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>Ôn Flashcard</span>
          </button>
        </div>
      </header>

      {/* 2. Search Area: Ô tìm kiếm lớn, viết tay/OCR và lịch sử tra cứu nhanh */}
      <div
        data-testid="dictionary-search-area"
        className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-4 shadow-(--ds-shadow-card)"
      >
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

        {/* Quick Search History & Suggestions Pills right inside Search Area */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted mr-1">
              <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {recent.length > 0 ? 'Lịch sử tra gần đây:' : 'Từ gợi ý:'}
            </span>
            {(recent.length > 0 ? recent.slice(0, 8) : suggested.slice(0, 8).map((s) => s.hanzi)).map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => openByHanzi(word)}
                lang="zh-CN"
                className="h-7 px-2.5 rounded-lg bg-surface-2 hover:bg-primary-soft hover:text-primary font-hanzi text-sm font-medium text-ink border border-border/70 transition-colors cursor-pointer"
              >
                {word}
              </button>
            ))}
          </div>
          {recent.length > 0 && (
            <button
              type="button"
              onClick={() => setRecent(clearRecentLookups())}
              className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Xóa lịch sử
            </button>
          )}
        </div>

        {/* Long Chinese Sentence Segmentation Bar */}
        {sentenceTokens.length >= 2 && (
          <div
            data-testid="dict-sentence-segmentation-bar"
            className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface-2/80 px-3.5 py-2 border border-border"
          >
            <span className="text-xs font-semibold text-ink-muted">
              Tách từ tự động trong câu (Chạm để tra):
            </span>
            {sentenceTokens.map((tok) => (
              <button
                key={tok}
                type="button"
                data-testid={`segmented-token-${tok}`}
                onClick={() => openByHanzi(tok)}
                className="h-7 px-2.5 rounded-lg bg-surface hover:bg-primary hover:text-on-primary font-hanzi text-sm font-semibold text-ink border border-border transition cursor-pointer"
              >
                {tok}
              </button>
            ))}
          </div>
        )}

        {/* Multi-modal Tools: Handwriting Canvas, Image OCR & AI Sentence Analyzer */}
        <HandwritingAndOcrBar onSelectWord={openByHanzi} />
      </div>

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
                          {hit.entry.traditional && hit.entry.traditional !== hit.entry.hanzi && (
                            <span className="ml-1.5 text-sm font-normal text-ink-subtle">
                              ({hit.entry.traditional})
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                          {levelLabel(hit.entry.level)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm">
                        <PinyinText pinyin={hit.entry.pinyin} toneColors={toneColors} />
                        {hit.entry.hanViet && (
                          <span className="ml-1.5 text-ink-subtle font-medium uppercase">
                            · 【{hit.entry.hanViet}】
                          </span>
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
                  Không tìm thấy từ nào khớp “{query.trim()}”. Thử gõ pinyin không dấu, số thanh điệu
                  (ci2dian3), âm Hán Việt hoặc bớt bộ lọc cấp HSK.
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
                  Gợi ý tra thử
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

              {/* Personal Notebooks & Topic Decks Quick Access */}
              <section
                data-testid="dictionary-notebooks-section"
                className="rounded-2xl border border-border bg-surface p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />
                    Sổ tay cá nhân ({notebooks.length})
                  </h3>
                  <button
                    type="button"
                    data-testid="dict-create-notebook-toggle"
                    onClick={() => setShowNotebookCreator((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Tạo sổ mới
                  </button>
                </div>

                {showNotebookCreator && (
                  <form onSubmit={handleCreateNotebook} className="flex gap-1.5">
                    <input
                      type="text"
                      data-testid="dict-new-notebook-input"
                      value={newNotebookName}
                      onChange={(e) => setNewNotebookName(e.target.value)}
                      placeholder="Tên sổ tay (VD: Từ vựng HSK 4)..."
                      className="flex-1 h-9 px-2.5 rounded-xl bg-surface-2 border border-border text-xs text-ink"
                    />
                    <button
                      type="submit"
                      data-testid="dict-new-notebook-submit"
                      className="h-9 px-3 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                    >
                      Lưu
                    </button>
                  </form>
                )}

                {notebooks.length === 0 && !showNotebookCreator && (
                  <p className="text-xs text-ink-muted leading-relaxed" data-testid="dictionary-notebooks-empty">
                    Chưa có sổ tay nào. Tra một từ rồi bấm “Lưu vào sổ tay”, hoặc tạo sổ mới để tự
                    gom nhóm từ theo chủ đề của bạn.
                  </p>
                )}

                <div className="space-y-2">
                  {notebooks.map((nb) => (
                    <div
                      key={nb.id}
                      data-testid={`notebook-card-${nb.id}`}
                      className="rounded-xl bg-surface-2 p-2.5 border border-border space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink">{nb.name}</span>
                        <button
                          type="button"
                          data-testid={`notebook-review-btn-${nb.id}`}
                          onClick={() => handleReviewDeckInFlashcards(nb.name, nb.words)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-primary px-2.5 text-[11px] font-semibold text-on-primary cursor-pointer"
                        >
                          <Layers className="w-3 h-3" />
                          Ôn tập bộ này ({nb.words.length})
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {nb.words.slice(0, 6).map((w) => (
                          <button
                            key={w.hanzi}
                            type="button"
                            onClick={() => openByHanzi(w.hanzi)}
                            className="px-2 py-0.5 rounded bg-surface text-xs font-hanzi text-ink hover:text-primary cursor-pointer"
                          >
                            {w.hanzi}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Thẻ chi tiết */}
        <div className="min-w-0 space-y-4">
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
                onPracticeWriting={() => {
                  if (!alreadyInDeck) onAddSlides([slideForEntry]);
                  onOpenWritingModal(slideForEntry);
                }}
                onSelectWord={openByHanzi}
                toneColors={toneColors}
              />
            </>
          ) : (
            <div className="space-y-4">
              <div
                data-testid="dictionary-placeholder"
                className="grid min-h-48 place-items-center rounded-3xl border border-dashed border-border bg-surface/60 p-6 text-center"
              >
                <div className="space-y-2 max-w-md">
                  <GlassIcon icon={Search} size="lg" tone="gold" className="mx-auto" />
                  <p className="text-sm font-semibold text-ink">
                    Chưa chọn từ nào
                  </p>
                  <p className="text-xs text-ink-muted">
                    Gõ vào ô tìm phía trên hoặc chọn một từ gợi ý để xem nghĩa, âm Hán Việt, bộ thủ,
                    chiết tự, câu ví dụ và mẹo nhớ.
                  </p>
                </div>
              </div>

              {/* 8 Curated Topic Vocabulary Decks */}
              <section
                data-testid="dictionary-topic-decks"
                className="rounded-3xl bg-surface border border-border p-5 space-y-3"
              >
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Bộ từ vựng theo Chủ đề chuyên sâu (8 Chủ đề HSK 1–6)
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Chọn chủ đề để tra nhanh hoặc bấm “Ôn tập bộ này” trong Flashcard 3D SRS
                  </p>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {PREBUILT_TOPIC_DECKS.map((deck) => (
                    <div
                      key={deck.id}
                      data-testid={`topic-deck-${deck.id}`}
                      className="rounded-2xl bg-surface-2/80 border border-border p-3.5 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            {deck.name}{' '}
                            <span lang="zh-CN" className="font-hanzi text-primary">
                              ({deck.chineseTitle})
                            </span>
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface text-[10px] font-semibold text-ink-muted">
                            {deck.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-muted mt-0.5">{deck.description}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap gap-1">
                          {deck.words.map((w) => (
                            <button
                              key={w.hanzi}
                              type="button"
                              onClick={() => openByHanzi(w.hanzi)}
                              className="px-2 py-0.5 rounded-md bg-surface text-xs font-hanzi font-semibold text-ink hover:text-primary border border-border cursor-pointer"
                            >
                              {w.hanzi}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          data-testid={`topic-deck-review-${deck.id}`}
                          onClick={() => handleReviewDeckInFlashcards(deck.name, deck.words)}
                          className="h-7 px-2.5 rounded-lg bg-primary text-on-primary text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          Ôn tập
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-ink-subtle">
        Nguồn kho từ: danh sách HSK 3.0 (complete-hsk-vocabulary, MIT) · nghĩa tiếng Việt từ CVDICT
        (CC BY-SA 4.0, dịch từ CC-CEDICT) · âm Hán Việt từ hanviet-pinyin-wordlist (MIT) · chiết tự Make Me a Hanzi.
      </p>
    </section>
  );
}

export default DictionaryStudio;
