import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pictureByWord } from '../../data/pictureWords';
import { NotebookMatchGame } from './NotebookMatchGame';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  FolderPlus,
  History,
  Layers,
  Languages,
  Plus,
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
  normalizePinyinQuery,
  normalizeTraditionalToSimplified,
  stripDiacritics,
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
  createPersonalNotebookWithWords,
  parsePastedWordList,
  loadPersonalNotebooks,
  PREBUILT_TOPIC_DECKS,
  type PersonalNotebook,
} from '../../utils/notebooksAndTopics';
import { GlassIcon } from '../ui/GlassIcon';
import { useReveal } from '../../hooks/useReveal';
import { PinyinText } from '../lesson/LessonWordHero';
import { DictionarySearchBar } from './DictionarySearchBar';
import { SentenceTranslator } from './SentenceTranslator';
import { HandwritingAndOcrBar } from './HandwritingAndOcrBar';
import { WordDetailCard, type WordExample } from './WordDetailCard';
import { getTatoebaExamplesClient } from '../../utils/tatoebaExamplesClient';
import { loadStoredSrsRecords, type SrsWordRecord } from '../../utils/hskStudyHelpers';
import {
  getCanonicalHanzi,
  getWordLearningStatus,
  quickAddWordToPersonalFlashcards,
} from '../../utils/unifiedVocab';

const GrammarLibraryPanel = React.lazy(() =>
  import('./GrammarLibraryPanel').then((m) => ({ default: m.GrammarLibraryPanel }))
);
const RadicalLookupPanel = React.lazy(() =>
  import('./RadicalLookupPanel').then((m) => ({ default: m.RadicalLookupPanel }))
);
const ParagraphAnalyzerPanel = React.lazy(() =>
  import('./ParagraphAnalyzerPanel').then((m) => ({ default: m.ParagraphAnalyzerPanel }))
);

type DictionaryMode = 'translate' | 'search' | 'grammar' | 'radicals' | 'analyzer';

/** Chờ người học gõ xong mới tra, nên ô tra từ không giật trên điện thoại. */
const DEBOUNCE_MS = 150;

/** Từ gợi ý sẵn để thanh gợi ý không bao giờ trống khi kho từ điển đang tải nền. */
const INSTANT_SUGGESTIONS: { hanzi: string; pinyin: string; meaning: string }[] = [
  { hanzi: '你好', pinyin: 'nǐ hǎo', meaning: 'xin chào' },
  { hanzi: '学习', pinyin: 'xuéxí', meaning: 'học tập' },
  { hanzi: '谢谢', pinyin: 'xièxie', meaning: 'cảm ơn' },
  { hanzi: '中国', pinyin: 'Zhōngguó', meaning: 'Trung Quốc' },
  { hanzi: '朋友', pinyin: 'péngyou', meaning: 'bạn bè' },
  { hanzi: '工作', pinyin: 'gōngzuò', meaning: 'công việc' },
  { hanzi: '时间', pinyin: 'shíjiān', meaning: 'thời gian' },
  { hanzi: '喜欢', pinyin: 'xǐhuan', meaning: 'thích' },
];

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

/** Ưu tiên từ vựng trong bài học do giáo viên soạn (src/data/chineseData.ts) lên đầu kết quả khớp. */
function mergeLessonSlidesFirst(
  term: string,
  found: DictSearchHit[],
  slides: VocabSlide[]
): DictSearchHit[] {
  const cleanTerm = term.trim();
  if (!cleanTerm || slides.length === 0) return found;
  const simpTerm = normalizeTraditionalToSimplified(cleanTerm);
  const plainTerm = stripDiacritics(cleanTerm).replace(/\s+/g, ' ').trim();
  const pyTerm = normalizePinyinQuery(cleanTerm).replace(/\s+/g, '');

  const lessonHits: DictSearchHit[] = [];
  const lessonHanziSet = new Set<string>();

  for (const slide of slides) {
    const slideHanzi = getCanonicalHanzi(slide.hanzi);
    if (!slideHanzi || lessonHanziSet.has(slideHanzi)) continue;
    const slidePy = normalizePinyinQuery(slide.pinyin || '').replace(/\s+/g, '');
    const slideVi = stripDiacritics(slide.meaning || '');
    const slideHv = stripDiacritics(slide.hanViet || '');

    let matchScore = 0;
    let matchedOn: DictSearchHit['matchedOn'] = 'hanzi';
    if (hasHanzi(cleanTerm)) {
      if (slideHanzi === cleanTerm || slideHanzi === simpTerm) {
        matchScore = 15000;
      }
    } else if (plainTerm.length >= 2) {
      if (slidePy && slidePy === pyTerm) {
        matchScore = 13000;
        matchedOn = 'pinyin';
      } else if (slideHv && slideHv === plainTerm) {
        matchScore = 12500;
        matchedOn = 'hanViet';
      } else if (slideVi && (slideVi === plainTerm || slideVi.split(/[;,/]/).some((s) => s.trim() === plainTerm))) {
        matchScore = 12000;
        matchedOn = 'meaning';
      }
    }

    if (matchScore === 0) continue;
    const existingHit = found.find((h) => getCanonicalHanzi(h.entry.hanzi) === slideHanzi);
    const levelMatch = /(\d)/.exec(slide.hskLevel || '');
    const levelNum = levelMatch ? Number(levelMatch[1]) : existingHit?.entry.level ?? 1;

    lessonHanziSet.add(slideHanzi);
    lessonHits.push({
      entry: {
        ...(existingHit?.entry || {
          hanzi: slideHanzi,
          pinyin: slide.pinyin || '',
          hanViet: slide.hanViet || '',
          level: levelNum,
          meaning: slide.meaning || '',
          pos: slide.partOfSpeech ? [slide.partOfSpeech] : [],
          radical: '',
          frequency: 0,
          traditional: '',
        }),
        hanzi: slideHanzi,
        pinyin: slide.pinyin || existingHit?.entry.pinyin || '',
        hanViet: slide.hanViet || existingHit?.entry.hanViet || '',
        meaning: slide.meaning || existingHit?.entry.meaning || '',
        level: levelNum,
        source: 'lesson',
      },
      score: matchScore,
      matchedOn,
    });
  }

  if (lessonHits.length === 0) return found;
  const rest = found.filter((h) => !lessonHanziSet.has(getCanonicalHanzi(h.entry.hanzi)));
  return [...lessonHits, ...rest];
}

export function DictionaryStudio({
  slides,
  onAddSlides,
  onOpenWritingModal,
  onGoFlashcards,
  onGoShadowing,
  initialQuery = '',
  initialTranslation,
  toneColors = true,
}: {
  slides: VocabSlide[];
  onAddSlides: (slides: VocabSlide[]) => void;
  onOpenWritingModal: (slide: VocabSlide) => void;
  onGoFlashcards: (word?: string) => void;
  onGoShadowing?: (hanzi?: string) => void;
  initialQuery?: string;
  initialTranslation?: string | null;
  toneColors?: boolean;
}) {
  useReveal();
  const [activeMode, setActiveMode] = useState<DictionaryMode>(initialTranslation != null ? 'translate' : 'search');
  // Keep a translation session while the learner opens a word or another tool.
  const [translationSession, setTranslationSession] = useState(
    initialTranslation == null ? null : { id: 0, seed: initialTranslation }
  );
  function startTranslation(value: string) {
    setTranslationSession(previous => ({ id: (previous?.id ?? 0) + 1, seed: value.slice(0, 260) }));
    setActiveMode('translate');
  }
  const [query, setQuery] = useState(initialQuery);
  const [hits, setHits] = useState<DictSearchHit[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<DictEntry | null>(null);
  const [related, setRelated] = useState<DictEntry[]>([]);
  const [tatoebaExamples, setTatoebaExamples] = useState<WordExample[]>([]);
  const [suggested, setSuggested] = useState<DictEntry[]>([]);
  const [recent, setRecent] = useState<string[]>(() => loadRecentLookups());
  const [cursor, setCursor] = useState(0);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [notebooks, setNotebooks] = useState<PersonalNotebook[]>(() => loadPersonalNotebooks());
  const [newNotebookName, setNewNotebookName] = useState('');
  const [pastedWords, setPastedWords] = useState('');
  const [buildingDeck, setBuildingDeck] = useState(false);
  const [matchNotebook, setMatchNotebook] = useState<PersonalNotebook | null>(null);
  const [showNotebookCreator, setShowNotebookCreator] = useState(false);
  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides)
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestRef = useRef(0);
  const wordRequest = useRef(0);
  const notebookSection = useRef<HTMLElement>(null);

  useEffect(() => {
    if (activeMode !== 'search' || suggested.length) return;
    prefetchDictionary();
    void initLexiconIndexedDb();
    let active = true;
    lookupFrequent(1, 10).then((words) => {
      if (active) setSuggested(words);
    }).catch(() => {});
    return () => { active = false; };
  }, [activeMode, suggested.length]);

  useEffect(() => {
    const syncNotebooks = () => setNotebooks(loadPersonalNotebooks());
    const syncSrs = () => setSrsRecords(loadStoredSrsRecords(slides));
    window.addEventListener('hanu_notebooks_updated', syncNotebooks);
    window.addEventListener('hanu_srs_updated', syncSrs);
    return () => {
      window.removeEventListener('hanu_notebooks_updated', syncNotebooks);
      window.removeEventListener('hanu_srs_updated', syncSrs);
    };
  }, [slides]);

  useEffect(() => {
    const token = ++requestRef.current;
    const term = query.trim();
    setLookupFailed(false);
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
    setHits([]);
    const timer = window.setTimeout(() => {
      lookupSearch(term, { levels, limit: 40 })
        .then((found) => {
          if (token !== requestRef.current) return;
          setHits(levels.length === 0 ? mergeLessonSlidesFirst(term, found, slides) : found);
          setCursor(0);
        })
        .catch(() => {
          if (token === requestRef.current) setLookupFailed(true);
        })
        .finally(() => {
          if (token === requestRef.current) setBusy(false);
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, levels, slides]);

  const openWord = useCallback((entry: DictEntry | null) => {
    if (!entry) return;
    setSelected(entry);
    setRecent(rememberLookup(entry.hanzi));
    setNotice(null);
    wordRequest.current++;
  }, []);

  useEffect(() => {
    let active = true;
    setRelated([]);
    if (selected) {
      if (window.matchMedia('(max-width: 1023px)').matches) window.scrollTo({ top: 0, behavior: 'instant' });
      lookupRelated(selected.hanzi, 12).then(words => {
        if (active) setRelated(words);
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [selected]);

  const openByHanzi = useCallback((hanzi: string) => {
    const clean = normalizeTraditionalToSimplified(hanzi.trim());
    const request = ++wordRequest.current;
    setActiveMode('search');
    setSelected(null);
    setQuery(clean);
    lookupEntry(clean).then(entry => {
      if (wordRequest.current !== request) return;
      if (entry) openWord(entry);
      else inputRef.current?.focus();
    }).catch(() => {
      if (wordRequest.current === request) inputRef.current?.focus();
    });
  }, [openWord]);

  useEffect(() => {
    if (initialQuery.trim() && initialTranslation == null) openByHanzi(initialQuery);
    return () => { wordRequest.current++; };
  }, [initialQuery, initialTranslation, openByHanzi]);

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

  // Tải lười câu ví dụ song ngữ Trung – Việt từ kho Tatoeba (CC BY 2.0 FR)
  useEffect(() => {
    if (!selected?.hanzi) {
      setTatoebaExamples([]);
      return;
    }
    let active = true;
    getTatoebaExamplesClient()
      .findExamplesForTerm(selected.hanzi, 6)
      .then((rows) => {
        if (!active) return;
        setTatoebaExamples(
          rows.map((row) => ({
            hanzi: row.hanzi,
            pinyin: row.pinyin,
            meaning: row.meaning,
            source: row.source,
            sourceUrl: row.sourceUrl,
            tatoebaId: row.tatoebaId,
          }))
        );
      })
      .catch(() => {
        if (active) setTatoebaExamples([]);
      });
    return () => {
      active = false;
    };
  }, [selected?.hanzi]);

  const examples = useMemo(() => {
    if (!selected) return [];
    const base = findExamplesForWord(selected.hanzi, {
      slides,
      smartDict: SMART_HANZI_DICTIONARY,
      sentences: SHADOWING_LIBRARY.map((item) => ({
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        meaning: item.meaning,
        sourceLabel: `HSK ${item.level}`,
      })),
    });
    if (tatoebaExamples.length === 0) return base;
    const seen = new Set(base.map((ex) => ex.hanzi.replace(/\s+/g, '')));
    const merged: WordExample[] = [...base];
    for (const ex of tatoebaExamples) {
      const key = ex.hanzi.replace(/\s+/g, '');
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(ex);
      }
    }
    return merged;
  }, [selected, slides, tatoebaExamples]);

  const selectedWordStatus = useMemo(
    () => (selected ? getWordLearningStatus(selected.hanzi, slides, srsRecords) : null),
    [selected, slides, srsRecords]
  );

  const alreadyInDeck = Boolean(
    selected && slides.some((slide) => getCanonicalHanzi(slide.hanzi) === getCanonicalHanzi(selected.hanzi))
  );

  const handleQuickAddToFlashcards = useCallback(
    (entry: DictEntry) => {
      const example = pictureByWord.get(entry.hanzi)?.example;
      const result = quickAddWordToPersonalFlashcards(
        {
          hanzi: entry.hanzi,
          wordId: entry.wordId,
          numericPinyin: entry.numericPinyin,
          pinyin: entry.pinyin,
          hanViet: entry.hanViet,
          meaning: entry.meaning || entry.hanzi,
          hskLevel: levelLabel(entry.level),
          partOfSpeech: entry.pos[0] || '',
          exampleHanzi: example?.hanzi,
          examplePinyin: example?.pinyin,
          exampleMeaning: example?.meaning,
          sourceLabel: 'Lưu nhanh từ Từ điển',
        },
        slides,
        onAddSlides
      );
      setSrsRecords(loadStoredSrsRecords(slides));
      if (result.alreadyInDeck && result.alreadyInSrs) {
        setNotice(`“${entry.hanzi}” đã có sẵn trong bộ Flashcard SRS của bạn.`);
      } else {
        setNotice(`Đã thêm nhanh “${entry.hanzi}” vào bộ thẻ Flashcard cá nhân!`);
      }
    },
    [slides, onAddSlides]
  );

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

  const handleCreateNotebook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNotebookName.trim()) return;
    const list = parsePastedWordList(pastedWords);
    if (list.length === 0) {
      setNotebooks(createPersonalNotebook(newNotebookName.trim()));
    } else {
      setBuildingDeck(true);
      const found: PersonalNotebook['words'] = [];
      const missing: string[] = [];
      for (const word of list) {
        try {
          const hits = await lookupSearch(word, { limit: 5 });
          const hit = hits.find((h) => h.entry.hanzi === word);
          if (!hit) {
            missing.push(word);
            continue;
          }
          const e = hit.entry;
          found.push({
            hanzi: e.hanzi,
            pinyin: e.pinyin,
            hanViet: e.hanViet,
            meaning: e.meaning.split(';')[0],
            hskLevel: e.level >= 1 && e.level <= 6 ? `HSK ${e.level}` : 'Mở rộng',
            addedAt: new Date().toISOString(),
          });
        } catch {
          missing.push(word);
        }
      }
      setNotebooks(createPersonalNotebookWithWords(newNotebookName.trim(), found));
      setBuildingDeck(false);
      setNotice(
        `Đã tạo sổ "${newNotebookName.trim()}" với ${found.length} từ` +
          (missing.length ? `. Không tìm thấy: ${missing.slice(0, 8).join('、')}${missing.length > 8 ? '…' : ''}` : '.')
      );
    }
    setNewNotebookName('');
    setPastedWords('');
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
      <header data-testid="dictionary-room-header" className={`dictionary-masthead ${selected && activeMode === 'search' ? 'max-lg:hidden!' : ''}`}>
        <h1 id="dictionary-heading" className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
          Từ điển Hán ngữ <span lang="zh-CN" className="font-hanzi text-sm font-normal text-ink-muted">汉语词典</span>
        </h1>
        <div className="flex items-center gap-4 text-sm font-semibold text-primary-text">
          <button type="button" className="dictionary-action" data-testid="dict-header-notebook-btn"
            onClick={() => {
              wordRequest.current++;
              setActiveMode('search');
              setSelected(null);
              setQuery('');
              window.requestAnimationFrame(() => notebookSection.current?.focus());
            }}>
            <Bookmark size={16} aria-hidden="true" /> Sổ tay
          </button>
          <button type="button" className="dictionary-action" onClick={() => onGoFlashcards()}>
            <Layers size={16} aria-hidden="true" /> Ôn Flashcard
          </button>
        </div>
      </header>

      <nav aria-label="Công cụ từ điển" data-testid="dictionary-mode-tabs" className={`dictionary-mode-nav ${selected && activeMode === 'search' ? 'max-lg:hidden!' : ''}`}>
        {([
          ['search', 'Tra từ'], ['translate', 'Dịch câu'], ['grammar', 'Ngữ pháp'],
          ['radicals', 'Bộ thủ'], ['analyzer', 'Đoạn văn'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" data-testid={`dict-mode-${id}`}
            aria-pressed={activeMode === id} onClick={() => {
              if (id === 'translate' && !translationSession) startTranslation(query);
              else setActiveMode(id);
            }}>
            {label}
          </button>
        ))}
      </nav>

      {translationSession && (
        <div hidden={activeMode !== 'translate'}>
          <SentenceTranslator key={translationSession.id} active={activeMode === 'translate'} initialText={translationSession.seed}
            slides={slides} onSelectWord={openByHanzi} />
        </div>
      )}

      {activeMode === 'grammar' && (
        <Suspense
          fallback={
            <div className="rounded-3xl bg-surface border border-border p-8 text-center text-sm text-ink-muted">
              Đang mở Thư viện Ngữ pháp HSK 1–6...
            </div>
          }
        >
          <GrammarLibraryPanel onSelectWord={openByHanzi} />
        </Suspense>
      )}

      {activeMode === 'radicals' && (
        <Suspense
          fallback={
            <div className="rounded-3xl bg-surface border border-border p-8 text-center text-sm text-ink-muted">
              Đang nạp bảng Bộ thủ &amp; Số nét...
            </div>
          }
        >
          <RadicalLookupPanel onSelectWord={openByHanzi} />
        </Suspense>
      )}

      {activeMode === 'analyzer' && (
        <Suspense
          fallback={
            <div className="rounded-3xl bg-surface border border-border p-8 text-center text-sm text-ink-muted">
              Đang mở công cụ Phân tích đoạn văn...
            </div>
          }
        >
          <ParagraphAnalyzerPanel
            onSelectWord={openByHanzi}
            onQuickAddEntry={handleQuickAddToFlashcards}
          />
        </Suspense>
      )}

      {activeMode === 'search' && (
      <>
      {/* 2. Search Area: Ô tìm kiếm lớn, viết tay/OCR và lịch sử tra cứu nhanh */}
      <div
        data-testid="dictionary-search-area"
        className={`glass-surface-strong rounded-3xl p-5 sm:p-6 space-y-4 ${selected ? 'hidden lg:block' : ''}`}
      >
        <DictionarySearchBar
          value={query}
          onChange={value => {
            wordRequest.current++;
            setSelected(null);
            setQuery(value);
          }}
          onSubmit={() => { if (!busy) openWord(hits[cursor]?.entry || hits[0]?.entry || null); }}
          onMoveSelection={moveSelection}
          onFocusInput={prefetchDictionary}
          levels={levels}
          onToggleLevel={toggleLevel}
          busy={busy}
          resultCount={query.trim() ? hits.length : null}
          inputRef={inputRef}
        />

        {query.trim() && query.trim().length <= 260 && (
          <button type="button" className="translation-link" onClick={() => startTranslation(query.trim())}>
            <Languages size={16} aria-hidden="true" /> Dịch nội dung này
          </button>
        )}

        {/* Quick Search History & Suggestions Pills right inside Search Area */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted mr-1">
              <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {recent.length > 0 ? 'Lịch sử tra gần đây:' : 'Từ gợi ý:'}
            </span>
            {(recent.length > 0
              ? recent.slice(0, 8)
              : suggested.length > 0
              ? suggested.slice(0, 8).map((s) => s.hanzi)
              : INSTANT_SUGGESTIONS.map((s) => s.hanzi)
            ).map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => openByHanzi(word)}
                lang="zh-CN"
                className="h-7 px-2.5 rounded-lg bg-surface-2 hover:bg-primary-soft hover:text-primary-text font-hanzi text-sm font-medium text-ink border border-border/70 transition-colors cursor-pointer"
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
        <HandwritingAndOcrBar onSelectWord={openByHanzi} onTranslate={startTranslation} />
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
                {hits.map((hit, i) => {
                  const hitStatus = getWordLearningStatus(hit.entry.hanzi, slides, srsRecords);
                  const isQuickSaved = hitStatus.inFlashcards;
                  return (
                    <li key={`${hit.entry.hanzi}-${i}`}>
                      <div
                        onMouseEnter={() => setCursor(i)}
                        className={`rounded-2xl border p-3 transition-colors ${
                          i === cursor
                            ? 'border-primary bg-primary-soft/40'
                            : 'border-border bg-surface hover:bg-surface-2'
                        }`}
                      >
                        <button
                          type="button"
                          data-testid={`dictionary-result-${i}`}
                          onClick={() => openWord(hit.entry)}
                          aria-current={i === cursor ? 'true' : undefined}
                          className="w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-xl"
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
                              {hit.entry.source === 'lesson' ? 'Bài học' : levelLabel(hit.entry.level)}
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

                        <div className="mt-2 pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-medium ${
                              hitStatus.stage === 'mastered'
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : hitStatus.stage === 'due'
                                ? 'text-amber-700 dark:text-amber-300'
                                : hitStatus.stage === 'learning'
                                ? 'text-primary'
                                : 'text-ink-subtle'
                            }`}
                          >
                            {hitStatus.stageLabel}
                          </span>
                          <button
                            type="button"
                            data-testid={`dictionary-result-quick-add-${i}`}
                            onClick={() => handleQuickAddToFlashcards(hit.entry)}
                            className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                              isQuickSaved
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                                : 'bg-primary-soft text-primary hover:bg-primary hover:text-on-primary border border-primary/25'
                            }`}
                          >
                            {isQuickSaved ? (
                              <>
                                <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                Đã lưu
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Lưu Flashcard
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              !busy && (
                <p
                  data-testid="dictionary-empty"
                  className="rounded-2xl border border-border bg-surface p-4 text-sm text-ink-muted"
                >
                  {lookupFailed ? 'Chưa tải được dữ liệu tra cứu. Hãy kiểm tra kết nối rồi tra lại.'
                    : <>Không tìm thấy từ nào khớp “{query.trim()}”. Thử gõ pinyin không dấu, số thanh điệu
                      (ci2dian3), âm Hán Việt hoặc bớt bộ lọc cấp HSK.</>}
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

              <section className="rounded-2xl border border-border bg-surface p-4 shadow-(--ds-shadow-card)">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Sparkles className="h-4 w-4 text-primary-text" aria-hidden="true" />
                  Gợi ý tra thử
                </h3>
                <ul className="mt-2.5 flex flex-wrap gap-1.5" data-testid="dictionary-suggested">
                  {suggested.length > 0
                    ? suggested.map((entry) => (
                        <li key={entry.hanzi}>
                          <button
                            type="button"
                            onClick={() => openWord(entry)}
                            lang="zh-CN"
                            title={`${entry.pinyin} — ${entry.meaning}`}
                            className="min-h-9 rounded-xl bg-surface-2/85 border border-border/70 px-3 font-hanzi text-[15px] text-ink hover:border-primary/35 hover:bg-primary-soft hover:text-primary-text transition-colors cursor-pointer"
                          >
                            {entry.hanzi}
                          </button>
                        </li>
                      ))
                    : INSTANT_SUGGESTIONS.map((item) => (
                        <li key={item.hanzi}>
                          <button
                            type="button"
                            onClick={() => openByHanzi(item.hanzi)}
                            lang="zh-CN"
                            title={`${item.pinyin} — ${item.meaning}`}
                            className="min-h-9 rounded-xl bg-surface-2/85 border border-border/70 px-3 font-hanzi text-[15px] text-ink hover:border-primary/35 hover:bg-primary-soft hover:text-primary-text transition-colors cursor-pointer"
                          >
                            {item.hanzi}
                          </button>
                        </li>
                      ))}
                </ul>
              </section>

              {/* Personal Notebooks & Topic Decks Quick Access */}
              <section
                ref={notebookSection} tabIndex={-1} aria-label="Sổ tay từ vựng"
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
                  <form onSubmit={handleCreateNotebook} className="flex flex-wrap gap-1.5">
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
                      {buildingDeck ? 'Đang tạo…' : 'Lưu'}
                    </button>
                    <textarea
                      data-testid="dict-new-notebook-paste"
                      value={pastedWords}
                      onChange={(e) => setPastedWords(e.target.value)}
                      rows={3}
                      lang="zh-CN"
                      placeholder="(Tuỳ chọn) Dán danh sách từ, mỗi dòng một từ hoặc cách nhau bằng dấu phẩy — sổ sẽ được tạo sẵn các từ này."
                      className="w-full basis-full rounded-xl bg-surface-2 border border-border p-2.5 text-xs text-ink"
                    />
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
                        {nb.words.length >= 2 && (
                          <button
                            type="button"
                            data-testid={`notebook-match-btn-${nb.id}`}
                            onClick={() => setMatchNotebook(nb)}
                            className="inline-flex h-7 items-center rounded-lg border border-border px-2.5 text-[11px] font-semibold text-ink cursor-pointer"
                          >
                            Ghép từ
                          </button>
                        )}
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
        <div className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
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
                wordStatus={selectedWordStatus || undefined}
                onQuickAddToFlashcards={() => handleQuickAddToFlashcards(selected)}
                onAddToDeck={() => addToDeck()}
                onAddToFlashcards={() => {
                  handleQuickAddToFlashcards(selected);
                  onGoFlashcards(selected.hanzi);
                }}
                onPractiseWriting={() => {
                  if (!alreadyInDeck) onAddSlides([slideForEntry]);
                  onOpenWritingModal(slideForEntry);
                }}
                onPracticeWriting={() => {
                  if (!alreadyInDeck) onAddSlides([slideForEntry]);
                  onOpenWritingModal(slideForEntry);
                }}
                onPracticeSpeaking={
                  onGoShadowing ? () => onGoShadowing(selected.hanzi) : undefined
                }
                onSelectWord={openByHanzi}
                onOpenGrammarLibrary={() => setActiveMode('grammar')}
                toneColors={toneColors}
              />
            </>
          ) : (
            <div className="space-y-6">
              <div
                data-testid="dictionary-placeholder"
                className="relative overflow-hidden rounded-3xl border border-border bg-surface p-6 sm:p-7 shadow-(--ds-shadow-card)"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <GlassIcon icon={Search} size="lg" tone="gold" className="shrink-0" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-[15px] font-semibold text-ink">
                      Tra nhanh từ vựng, chiết tự &amp; ví dụ thực tế
                    </p>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      Nhập chữ Hán, pinyin không dấu, số thanh điệu hoặc nghĩa tiếng Việt vào ô tìm phía trên — hoặc chọn một từ nổi bật bên dưới.
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-border/75">
                  {INSTANT_SUGGESTIONS.slice(0, 4).map((item) => (
                    <button
                      key={item.hanzi}
                      type="button"
                      onClick={() => openByHanzi(item.hanzi)}
                      className="inline-flex items-baseline gap-1.5 rounded-xl border border-border bg-surface-2/60 px-3 py-1.5 text-left hover:border-primary/35 hover:bg-primary-soft/60 transition-colors cursor-pointer"
                    >
                      <span lang="zh-CN" className="font-hanzi text-[15px] font-semibold text-ink">
                        {item.hanzi}
                      </span>
                      <span className="text-xs text-primary-text font-medium">{item.pinyin}</span>
                      <span className="text-xs text-ink-muted">· {item.meaning}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 8 Curated Topic Vocabulary Decks — single-elevation editorial cards (no nested card-in-card) */}
              <section data-testid="dictionary-topic-decks" className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                  <div>
                    <h3 className="text-[15px] font-semibold text-ink">
                      Bộ từ vựng theo chủ đề <span className="font-normal text-ink-muted">· HSK 1–6</span>
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Chọn từng từ để tra nghĩa chi tiết hoặc mở toàn bộ chủ đề trong Flashcard SRS
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {PREBUILT_TOPIC_DECKS.map((deck) => (
                    <div
                      key={deck.id}
                      data-testid={`topic-deck-${deck.id}`}
                      className="rounded-2xl bg-surface border border-border p-4 shadow-(--ds-shadow-card) hover:border-border-strong transition-colors flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-ink leading-snug">
                            {deck.name}{' '}
                            <span lang="zh-CN" className="font-hanzi font-medium text-primary-text/90">
                              {deck.chineseTitle}
                            </span>
                          </span>
                          <span className="shrink-0 text-[11px] font-semibold text-ink-subtle tabular-nums">
                            {deck.badge}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">{deck.description}</p>
                      </div>
                      <div className="flex items-end justify-between gap-2 pt-2 border-t border-border/60">
                        <div className="flex flex-wrap gap-1">
                          {deck.words.map((w) => (
                            <button
                              key={w.hanzi}
                              type="button"
                              onClick={() => openByHanzi(w.hanzi)}
                              className="px-2 py-0.5 rounded-lg bg-surface-2/80 text-xs font-hanzi font-medium text-ink hover:bg-primary-soft hover:text-primary-text transition-colors cursor-pointer"
                            >
                              {w.hanzi}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          data-testid={`topic-deck-review-${deck.id}`}
                          onClick={() => handleReviewDeckInFlashcards(deck.name, deck.words)}
                          className="h-7 px-2.5 rounded-lg bg-primary-soft text-primary-text hover:bg-primary hover:text-on-primary text-[11.5px] font-semibold shrink-0 transition-colors cursor-pointer"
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
      </>
      )}

      <p className="text-xs text-ink-subtle leading-relaxed" data-testid="dictionary-license-attribution">
        Nguồn kho từ mở (tải lười theo phân mảnh): nghĩa tiếng Việt từ{' '}
        <span className="font-medium text-ink-muted">CVDICT</span> (CC BY-SA 4.0) · nghĩa tiếng Anh, lượng từ &amp; biến thể từ{' '}
        <span className="font-medium text-ink-muted">CC-CEDICT</span> (CC BY-SA 4.0) · danh mục HSK 2.0 &amp; 3.0 từ{' '}
        <span className="font-medium text-ink-muted">complete-hsk-vocabulary</span> (MIT) · âm Hán Việt từ{' '}
        <span className="font-medium text-ink-muted">hanviet-pinyin-wordlist</span> (MIT) · câu ví dụ song ngữ từ{' '}
        <a
          href="https://tatoeba.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink-muted underline hover:text-primary"
        >
          Tatoeba
        </a>{' '}
        (
        <a
          href="https://creativecommons.org/licenses/by/2.0/fr/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-primary"
        >
          CC BY 2.0 FR
        </a>
        , kèm mã câu gốc) · chiết tự, bộ thủ &amp; số nét từ{' '}
        <span className="font-medium text-ink-muted">Make Me a Hanzi</span> (LGPL-3.0-or-later). Dữ liệu nghĩa Việt/Anh phát hành lại theo giấy phép{' '}
        <a
          href="https://creativecommons.org/licenses/by-sa/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-primary"
        >
          CC BY-SA 4.0
        </a>
        .
      </p>
      {matchNotebook && (
        <NotebookMatchGame title={matchNotebook.name} words={matchNotebook.words} onClose={() => setMatchNotebook(null)} />
      )}
    </section>
  );
}

export default DictionaryStudio;
