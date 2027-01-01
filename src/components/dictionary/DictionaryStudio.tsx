import React, { Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import './quickLookup.css';
import { pinyinReadingKey } from '../../utils/pinyinSyllables';
import { pictureByWord } from '../../data/pictureWords';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  FolderPlus,
  History,
  Layers,
  Clapperboard,
  Plus,
  Sparkles,
  Trash2,
  Search,
  Volume2,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { createCustomVocabSlide, SMART_HANZI_DICTIONARY } from '../../utils/chineseEngine';
import {
  lookupEntry,
  lookupRelated,
  lookupSearch,
  searchSources,
  prefetchDictionary,
} from '../../utils/dictionaryClient';
import {
  formatDefinition,
  hasHanzi,
  levelLabel,
  normalizeTraditionalToSimplified,
  type DictEntry,
  type DictSearchHit,
} from '../../utils/dictionarySearch';
import { findExamplesForWord } from '../../utils/dictionaryExamples';
import { clearRecentLookups, loadRecentLookups, rememberLookup } from '../../utils/dictionaryHistory';
import { SHADOWING_LIBRARY } from '../../utils/shadowing';
import {
  convertNotebookWordsToSlides,
  createPersonalNotebook,
  createPersonalNotebookWithWords,
  parsePastedWordList,
  loadPersonalNotebooks,
  PREBUILT_TOPIC_DECKS,
  type PersonalNotebook,
} from '../../utils/notebooksAndTopics';
import { useReveal } from '../../hooks/useReveal';
import { PinyinText } from '../lesson/LessonWordHero';
import { lessonLookup, mergePreview, sameReading } from './lessonLookup';
import { DictionarySearchBar } from './DictionarySearchBar';
import { lookupIntent, type TextIntent } from '../../utils/lookupIntent';
import type { TranslationDirection } from '../../utils/sentenceTranslation';
import { HanziiLookup } from './HanziiLookup';
import { speakChinese, subscribeSpeechUnavailable, subscribeSpeakingState } from '../../utils/speech';
import type { WordExample } from './WordDetailCard';
import { getTatoebaExamplesClient } from '../../utils/tatoebaExamplesClient';
import { loadStoredSrsRecords, type SrsWordRecord } from '../../utils/hskStudyHelpers';
import {
  getWordLearningStatus,
  quickAddWordToPersonalFlashcards,
} from '../../utils/unifiedVocab';

const WordDetailCard = React.lazy(() =>
  import('./WordDetailCard').then(m => ({ default: m.WordDetailCard }))
);
const NotebookMatchGame = React.lazy(() =>
  import('./NotebookMatchGame').then(m => ({ default: m.NotebookMatchGame }))
);
const SentenceTranslator = React.lazy(() =>
  import('./SentenceTranslator').then(m => ({ default: m.SentenceTranslator }))
);
const GrammarLibraryPanel = React.lazy(() =>
  import('./GrammarLibraryPanel').then((m) => ({ default: m.GrammarLibraryPanel }))
);
const RadicalLookupPanel = React.lazy(() =>
  import('./RadicalLookupPanel').then((m) => ({ default: m.RadicalLookupPanel }))
);
const ParagraphAnalyzerPanel = React.lazy(() =>
  import('./ParagraphAnalyzerPanel').then((m) => ({ default: m.ParagraphAnalyzerPanel }))
);

const LookupVideoLesson = React.lazy(() => import('./LookupVideoLesson'));

interface LookupRequest {
  value: string;
  preference?: TextIntent;
  direction?: TranslationDirection;
  submission?: number;
}

type DictionaryMode = 'search' | 'grammar' | 'radicals' | 'analyzer';

/** Chờ người học gõ xong mới tra, nên ô tra từ không giật trên điện thoại. */
const DEBOUNCE_MS = 150;

/** Gợi ý cố định để không tải cả kho từ hoặc thay nút dưới tay người học khi mở trang. */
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
  const slide = createCustomVocabSlide(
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
  if (slide && entry.wordId) slide.id = entry.wordId;
  return slide;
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
  onOpenWritingModal: (slide: VocabSlide, initialIndex?: number) => void;
  onGoFlashcards: (word?: string, pinyin?: string) => void;
  onGoShadowing?: (hanzi?: string) => void;
  initialQuery?: string;
  initialTranslation?: string | null;
  toneColors?: boolean;
}) {
  useReveal();
  const [activeMode, setActiveMode] = useState<DictionaryMode>('search');
  const [lookup, setLookup] = useState<LookupRequest>(() => initialTranslation?.trim()
    ? { value: initialTranslation, preference: 'sentence' } : { value: initialQuery });
  const [video, setVideo] = useState('');
  const [returnLookup, setReturnLookup] = useState<LookupRequest | null>(null);
  const [comparisonWord, setComparisonWord] = useState('');
  const [composing, setComposing] = useState(false);
  const [auto, setAuto] = useState(true);
  const query = lookup.value;
  const term = query.trim();
  const intent = lookupIntent(term, lookup.preference);
  const isWord = intent.kind === 'word';
  // Keep the current translation and player alive while a learner inspects a word.
  const source = returnLookup ?? lookup;
  const sentence = source.value.trim();
  const direction = source.direction ?? (hasHanzi(sentence) ? 'zh-vi' : 'vi-zh');
  const videoOpen = Boolean(video) && intent.kind === 'video';
  const [hits, setHits] = useState<DictSearchHit[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<DictEntry | null>(null);
  const [related, setRelated] = useState<DictEntry[]>([]);
  const [tatoebaExamples, setTatoebaExamples] = useState<WordExample[]>([]);
  const [recent, setRecent] = useState<string[]>(() => loadRecentLookups());
  const [cursor, setCursor] = useState(0);
  const [retry, setRetry] = useState(0);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [missingVoice, setMissingVoice] = useState(false);
  useEffect(() => {
    const off = subscribeSpeechUnavailable(() => setMissingVoice(true));
    const stop = subscribeSpeakingState(playing => { if (playing) setMissingVoice(false); });
    return () => { off(); stop(); };
  }, []);
  useEffect(() => setMissingVoice(false), [query, activeMode]);
  const [notebooks, setNotebooks] = useState<PersonalNotebook[]>(() => loadPersonalNotebooks());
  const [newNotebookName, setNewNotebookName] = useState('');
  const [pastedWords, setPastedWords] = useState('');
  const [buildingDeck, setBuildingDeck] = useState(false);
  const [matchNotebook, setMatchNotebook] = useState<PersonalNotebook | null>(null);
  const [showNotebookCreator, setShowNotebookCreator] = useState(false);
  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides)
  );

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const resultsRef = useRef<HTMLUListElement>(null);
  const openFirst = useRef(false);
  const requestRef = useRef(0);
  const wordRequest = useRef(0);
  const notebookSection = useRef<HTMLElement>(null);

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

  const openWord = useCallback((entry: DictEntry | null) => {
    if (!entry) return;
    openFirst.current = false;
    setSelected(entry);
    setRecent(rememberLookup(entry.hanzi));
    setNotice(null);
    wordRequest.current++;
  }, []);

  // A flashcard save can replace slides during a search. Do not restart a
  // pending lookup or move the result the learner is about to select.
  const findLessonWords = useMemo(() => lessonLookup(slides), [slides]);
  const lessonMatches = useEffectEvent((text: string) => findLessonWords(text));

  useEffect(() => {
    const token = ++requestRef.current;
    setCursor(0);
    setLookupFailed(false);
    if (!term || !isWord || composing) {
      setHits([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    let preview = levels.length ? [] : lessonMatches(term);
    setHits(preview);
    const input = inputRef.current;
    if (input && document.activeElement === input && window.matchMedia('(max-width: 1023px)').matches) {
      input.scrollIntoView({ block: 'start', behavior: 'instant' });
    }

    const timer = window.setTimeout(async () => {
      try {
        const result = await searchSources(term, { levels, limit: 40 }, hsk => {
          if (token !== requestRef.current || preview.length || !hasHanzi(term)) return;
          // Only direct matches may precede the full ranking. A prefix hit
          // must never be automatically opened in place of the requested word.
          const exact = hsk.find(h => h.entry.hanzi === normalizeTraditionalToSimplified(term));
          if (!exact) return;
          preview = [exact];
          setHits(preview);
          if (openFirst.current) openWord(exact.entry);
        });
        if (token !== requestRef.current) return;
        const results = mergePreview(preview, result.hits);
        setHits(results);
        setLookupFailed(result.incomplete);
        if (openFirst.current) openWord(results[0]?.entry ?? null);
        else if (preview.length) {
          setSelected(current => current && preview.some(h => h.entry === current)
            ? results.find(h => sameReading(h.entry, current))?.entry ?? current : current);
        }
      } catch {
        if (token === requestRef.current) setLookupFailed(true);
      } finally {
        if (token === requestRef.current) {
          openFirst.current = false;
          setBusy(false);
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      requestRef.current++;
    };
  }, [query, levels, isWord, composing, term, openWord, retry]);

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
  }, [selected?.hanzi]);

  const openByHanzi = useCallback((hanzi: string) => {
    const clean = normalizeTraditionalToSimplified(hanzi.trim());
    const request = ++wordRequest.current;
    setActiveMode('search');
    setSelected(null);
    openFirst.current = false;
    setLookup({ value: clean, preference: 'word' });
    let early: DictEntry | undefined;
    lookupEntry(clean, entry => {
      if (wordRequest.current !== request) return;
      early = entry;
      openWord(entry);
    }).then(entry => {
      if (early) {
        if (entry) setSelected(current => current === early ? entry : current);
        return;
      }
      if (wordRequest.current !== request) return;
      if (entry) openWord(entry);
      else inputRef.current?.focus();
    }).catch(() => {
      if (wordRequest.current === request) inputRef.current?.focus();
    });
  }, [openWord]);

  useEffect(() => {
    if (initialQuery.trim() && !initialTranslation?.trim() && lookupIntent(initialQuery).kind === 'word') openByHanzi(initialQuery);
    return () => { wordRequest.current++; };
  }, [initialQuery, initialTranslation, openByHanzi]);

  function changeLookup(next: LookupRequest, keepVideo = false) {
    if (!keepVideo) setVideo('');
    wordRequest.current++;
    openFirst.current = false;
    setSelected(null);
    setNotice(null);
    setReturnLookup(null);
    setComparisonWord('');
    setLookup(next);
  }

  function submitLookup() {
    if (!term) {
      inputRef.current?.focus();
      return;
    }
    if (composing || intent.kind === 'invalid' || videoOpen) return;
    if (intent.kind === 'video') {
      inputRef.current?.blur();
      setVideo(term);
    } else if (isWord) {
      if (hits.length) openWord(hits[cursor]?.entry ?? hits[0].entry);
      else if (busy) openFirst.current = true;
      else if (lookupFailed) setRetry(n => n + 1);
    } else {
      setLookup(prev => ({ ...prev, submission: (prev.submission || 0) + 1 }));
    }
  }

  function translate(value: string, direction?: TranslationDirection) {
    changeLookup({ value, direction, preference: 'sentence', submission: 1 }, true);
  }

  function inspectWord(word: string) {
    if (!videoOpen) setReturnLookup(lookup);
    openByHanzi(word);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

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
    () => (selected ? getWordLearningStatus(selected.hanzi, slides, srsRecords, undefined, selected.pinyin) : null),
    [selected, slides, srsRecords]
  );

  const deckSlide = selectedWordStatus?.deckSlide;
  const alreadyInDeck = Boolean(deckSlide);

  const handleQuickAddToFlashcards = useCallback(
    (entry: DictEntry) => {
      const picture = pictureByWord.get(entry.hanzi);
      const example = picture && pinyinReadingKey(picture.pinyin) === pinyinReadingKey(entry.pinyin)
        ? picture.example : undefined;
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
    const newOnes = converted.filter((c) => !slides.some((s) => s.id === c.id));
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
    openFirst.current = false;
    wordRequest.current++;
    if (level === null) {
      setLevels([]);
      return;
    }
    setLevels((prev) => (prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]));
  };

  function backToResults() {
    const index = hits.findIndex(hit => selected && sameReading(hit.entry, selected));
    flushSync(() => {
      setSelected(null);
      if (index >= 0) setCursor(index);
    });
    const row = resultsRef.current?.children[index];
    row?.querySelector('button')?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function newLookup() {
    // Focus during the tap so mobile browsers can reopen the keyboard.
    flushSync(() => changeLookup({ value: '' }));
    inputRef.current?.focus();
  }

  const moveSelection = (delta: number) => {
    if (hits.length === 0) return;
    const index = Math.min(hits.length - 1, Math.max(0, cursor + delta));
    setCursor(index);
    resultsRef.current?.children[index]?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };

  return (
    <section className="space-y-3 sm:space-y-5 pb-6" aria-labelledby="dictionary-heading" data-testid="dictionary-studio">
      <header data-testid="dictionary-room-header" className={`dictionary-masthead ${selected && activeMode === 'search' ? 'max-lg:sr-only' : ''}`}>
        <h1 id="dictionary-heading" className="text-xl font-bold text-ink sm:text-3xl">
          Từ điển Trung – Việt <span lang="zh-CN" className="hidden sm:inline font-hanzi text-sm font-normal text-ink-muted">中越词典</span>
        </h1>
        <div className={`flex items-center gap-3 text-sm font-semibold text-primary-text ${selected && activeMode === 'search' ? 'max-lg:hidden!' : ''}`}>
          <button type="button" className="dictionary-action max-sm:w-10 justify-center" title="Sổ tay" data-testid="dict-header-notebook-btn"
            onClick={() => {
              setActiveMode('search');
              changeLookup({ value: '' });
              window.requestAnimationFrame(() => notebookSection.current?.focus());
            }}>
            <Bookmark size={16} aria-hidden="true" /><span className="max-sm:sr-only">Sổ tay</span>
          </button>
          <button type="button" className="dictionary-action max-sm:w-10 justify-center" title="Ôn Flashcard" onClick={() => onGoFlashcards()}>
            <Layers size={16} aria-hidden="true" /><span className="max-sm:sr-only">Ôn Flashcard</span>
          </button>
        </div>
      </header>

      <nav aria-label="Công cụ từ điển" data-testid="dictionary-mode-tabs" className={`dictionary-mode-nav ${selected && activeMode === 'search' ? 'max-lg:hidden!' : ''}`}>
        {([
          ['search', 'Tra và dịch'], ['grammar', 'Ngữ pháp'],
          ['radicals', 'Bộ thủ'], ['analyzer', 'Đoạn văn'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" data-testid={`dict-mode-${id}`}
            aria-pressed={activeMode === id} onClick={() => setActiveMode(id)}>
            {label}
          </button>
        ))}
      </nav>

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
      {comparisonWord && !returnLookup && (
        <button type="button" className="translation-link" onClick={() => {
          openByHanzi(comparisonWord);
          setComparisonWord('');
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}>
          <ArrowLeft size={17} aria-hidden="true" /> Quay lại từ {comparisonWord}
        </button>
      )}
      {(returnLookup || (video && !videoOpen)) && (
        <button type="button" className="translation-link" data-testid="lookup-return"
          onClick={() => changeLookup(returnLookup ?? { value: video }, true)}>
          <ArrowLeft size={17} aria-hidden="true" />
          Quay lại {returnLookup ? 'đoạn đang học' : 'video'}
        </button>
      )}
      <div data-testid="dictionary-search-area" className={selected ? 'hidden lg:block' : ''}>
        <DictionarySearchBar
          value={query} intent={intent} onCompose={setComposing} videoOpen={videoOpen}
          onChange={value => changeLookup({ value })}
          onStartTool={() => {
            // An earlier deep link must not replace the tool while its lookup finishes.
            wordRequest.current++;
            openFirst.current = false;
          }}
          onSubmit={submitLookup} onSelectWord={openByHanzi} onTranslate={translate}
          onSwitch={() => isWord ? translate(term) : changeLookup({ value: query, preference: 'word' }, true)}
          onMoveSelection={moveSelection} onFocusInput={prefetchDictionary}
          levels={levels} onToggleLevel={toggleLevel} busy={busy}
          resultCount={hits.length} inputRef={inputRef}
        />
        {isWord && !busy && !composing && !hits.some(h => h.entry.hanzi === term) && (
          <HanziiLookup word={term} />
        )}
        {!term && <div className="lookup-samples" role="group" aria-label="Thử tra" data-testid="dictionary-placeholder">
          <span aria-hidden="true">Thử tra</span>
          <button type="button" lang="zh-CN" onClick={() => openByHanzi('还是')}>还是</button>
          <button type="button" lang="zh-CN" onClick={() => translate('你喝茶还是喝咖啡？')}>你喝茶还是喝咖啡？</button>
          <button type="button" onClick={() => translate('Hẹn mai gặp!')}>Hẹn mai gặp!</button>
        </div>}
        {intent.kind === 'video' && !videoOpen && (
          <div className="lookup-video-hint">
            <Clapperboard size={21} aria-hidden="true" />
            <span><strong>Mở video</strong> để lưu bài và luyện với {intent.kind === 'video' && intent.platform === 'youtube' ? 'phụ đề YouTube' : 'nội dung chia sẻ'} hoặc lời thoại bạn dán.</span>
          </div>
        )}
      </div>

      {lookupIntent(sentence, source.preference).kind === 'sentence' && (
        <div hidden={Boolean(returnLookup)}>
          <Suspense fallback={<p role="status">Đang mở phần dịch…</p>}>
            <SentenceTranslator key={direction + sentence} text={sentence} direction={direction} slides={slides}
              onSelectWord={inspectWord} onTranslate={translate} auto={auto} onAuto={setAuto}
              composing={composing} submission={source.submission ?? 0} />
          </Suspense>
        </div>
      )}
      {video && (
        <div hidden={!videoOpen}>
          <Suspense fallback={<p role="status">Đang mở video…</p>}>
            <LookupVideoLesson video={video} slides={slides}
              onAddSlides={onAddSlides} onLookup={inspectWord}
              onTranslate={line => {
                translate(line);
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
              onWrite={word => {
                const slide = slides.find(s => s.hanzi === word);
                if (slide) onOpenWritingModal(slide);
                else inspectWord(word);
              }} />
          </Suspense>
        </div>
      )}
      {intent.kind === 'paragraph' && Boolean(lookup.submission) && (
        <Suspense fallback={<p role="status">Đang mở đoạn văn…</p>}>
          <ParagraphAnalyzerPanel submittedText={term} onSelectWord={inspectWord} onQuickAddEntry={handleQuickAddToFlashcards} />
        </Suspense>
      )}

      {missingVoice && (
        <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink" role="status">
          Chưa phát được âm thanh. Hãy kiểm tra mạng hoặc cài giọng Phổ thông (zh-CN) trên thiết bị.
        </p>
      )}
      {notice && (
        <p
          role="status"
          data-testid="dictionary-notice"
          className="rounded-xl bg-success-soft px-4 py-2.5 text-sm font-medium text-success"
        >
          {notice}
        </p>
      )}

      {isWord && <div className={`grid gap-6 ${term && !selected ? 'lg:max-w-3xl lg:mx-auto w-full' : 'lg:grid-cols-[340px_minmax(0,1fr)]'}`}>
        {/* Kết quả tra */}
        <div className={`min-w-0 space-y-3 ${selected ? 'hidden lg:block' : ''}`}>
          {term && lookupFailed && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface p-3 text-sm text-ink">
              <span>{hits.length ? 'Một số nghĩa có thể còn thiếu. Bạn vẫn xem được các từ bên dưới.' : 'Chưa tải được từ điển. Kiểm tra kết nối rồi thử lại.'}</span>
              <button type="button" data-testid="dictionary-retry" className="min-h-11 rounded-xl bg-primary-soft px-3 font-semibold text-primary-text cursor-pointer"
                onClick={() => setRetry(n => n + 1)}>Thử lại</button>
            </div>
          )}
          {query.trim() ? (
            hits.length > 0 ? (
              <ul ref={resultsRef} className="dictionary-hit-list space-y-2" data-testid="dictionary-results">
                {hits.map((hit, i) => {
                  const hitStatus = getWordLearningStatus(hit.entry.hanzi, slides, srsRecords, undefined, hit.entry.pinyin);
                  const isQuickSaved = hitStatus.inFlashcards;
                  return (
                    <li key={`${hit.entry.hanzi}-${i}`}>
                      <div
                        onPointerMove={event => { if (event.pointerType === 'mouse') setCursor(i); }}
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
                          <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{formatDefinition(hit.entry.meaning)}</p>
                        </button>

                        <div className="mt-2 pt-1.5 border-t border-border/60 flex items-center gap-1.5">
                          <span
                            className={`mr-auto text-xs font-medium ${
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
                            data-testid={`dictionary-result-listen-${i}`}
                            aria-label={`Nghe phát âm ${hit.entry.hanzi} ${hit.entry.pinyin}`}
                            onClick={() => speakChinese(hit.entry.hanzi, undefined, hit.entry.pinyin)}
                            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-primary hover:bg-primary-soft"
                          >
                            <Volume2 size={19} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`${isQuickSaved ? 'Đã lưu' : 'Lưu Flashcard'} ${hit.entry.hanzi}`}
                            data-testid={`dictionary-result-quick-add-${i}`}
                            onClick={() => handleQuickAddToFlashcards(hit.entry)}
                            className={`inline-flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition cursor-pointer shrink-0 ${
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
              !busy && !lookupFailed && (
                <p
                  data-testid="dictionary-empty"
                  className="rounded-2xl border border-border bg-surface p-4 text-sm text-ink-muted"
                >
                  {levels.length ? <>
                    Không tìm thấy “{term}” trong các cấp đã chọn.
                    <button type="button" data-testid="dictionary-clear-levels" onClick={() => toggleLevel(null)}
                      className="mt-2 block min-h-11 rounded-xl bg-primary-soft px-3 font-semibold text-primary-text cursor-pointer">
                      Tra ở tất cả cấp HSK
                    </button>
                  </> : <>Không tìm thấy từ nào khớp “{term}”. Thử gõ pinyin không dấu, số thanh điệu
                    (ci2dian3) hoặc âm Hán Việt.</>}
                </p>
              )
            )
          ) : (
            <div className="space-y-4">
              {recent.length > 0 && (
                <section className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                      Vừa tra
                    </h2>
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

              <section className="@container rounded-2xl border border-border bg-surface p-3 sm:p-4 shadow-(--ds-shadow-card)">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Sparkles className="h-4 w-4 text-primary-text" aria-hidden="true" />
                  Từ thông dụng
                </h2>
                <ul className="mt-2.5 grid grid-cols-2 @min-[14rem]:grid-cols-4 @min-[38rem]:grid-cols-8 gap-1.5" data-testid="dictionary-suggested">
                  {INSTANT_SUGGESTIONS.map((item) => (
                    <li key={item.hanzi}>
                      <button
                        type="button"
                        onClick={() => openByHanzi(item.hanzi)}
                        title={item.meaning}
                        className="flex w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-border/70 bg-surface-2/60 py-2 text-ink hover:border-primary/35 hover:bg-primary-soft hover:text-primary-text transition-colors cursor-pointer"
                      >
                        <span lang="zh-CN" className="font-hanzi text-lg leading-tight">{item.hanzi}</span>
                        <span lang="zh-Latn" className="text-[clamp(.6875rem,4cqi,.8125rem)] font-medium text-ink-muted">{item.pinyin}</span>
                        <span className="sr-only">{item.meaning}</span>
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
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />
                    Sổ tay cá nhân ({notebooks.length})
                  </h2>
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
        <div key={selected?.hanzi} className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
          {selected && slideForEntry ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 lg:hidden">
                <button
                  type="button" data-testid="dictionary-back-btn"
                  onClick={backToResults}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                >
                  <ArrowLeft size={16} aria-hidden="true" /> Kết quả
                </button>
                <button
                  type="button" data-testid="dictionary-new-lookup"
                  onClick={newLookup}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary-soft px-3 text-sm font-semibold text-primary cursor-pointer"
                >
                  <Search size={16} aria-hidden="true" /> Tra từ khác
                </button>
              </div>
              <Suspense fallback={<p role="status">Đang mở từ…</p>}>
                <WordDetailCard
                  key={selected.hanzi + selected.pinyin}
                  entry={selected}
                  onAnalyze={returnLookup || video ? undefined : zh => {
                    translate(zh);
                    setComparisonWord(selected.hanzi);
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }}
                  slide={slideForEntry}
                  examples={examples}
                  related={related}
                  alreadyInDeck={alreadyInDeck}
                  wordStatus={selectedWordStatus || undefined}
                  onQuickAddToFlashcards={() => handleQuickAddToFlashcards(selected)}
                  onAddToDeck={() => addToDeck()}
                  onAddToFlashcards={() => {
                    handleQuickAddToFlashcards(selected);
                    onGoFlashcards(selected.hanzi, selected.pinyin);
                  }}
                  onPracticeWriting={(initialIndex) => {
                    if (!alreadyInDeck) onAddSlides([slideForEntry]);
                    // Keep this lookup's reading, but update the existing card when it is marked learned.
                    const writingSlide = deckSlide
                      ? { ...slideForEntry, id: deckSlide.id, learned: deckSlide.learned }
                      : slideForEntry;
                    onOpenWritingModal(writingSlide, initialIndex);
                  }}
                  onPracticeSpeaking={
                    onGoShadowing ? () => onGoShadowing(selected.hanzi) : undefined
                  }
                  onSelectWord={openByHanzi}
                  onOpenGrammarLibrary={() => setActiveMode('grammar')}
                  toneColors={toneColors}
                />
              </Suspense>
            </>
          ) : term ? null : (
            <div className="space-y-6">
              {/* 8 Curated Topic Vocabulary Decks — single-elevation editorial cards (no nested card-in-card) */}
              <section data-testid="dictionary-topic-decks" className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                  <div>
                    <h2 className="text-[15px] font-semibold text-ink">
                      Bộ từ vựng theo chủ đề <span className="font-normal text-ink-muted">· HSK 1–6</span>
                    </h2>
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
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold text-ink leading-snug">
                              {deck.name}
                            </div>
                            <span
                              lang="zh-CN"
                              className="block mt-0.5 text-xs font-hanzi font-medium text-primary-text/90 whitespace-nowrap"
                            >
                              {deck.chineseTitle}
                            </span>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold text-ink-subtle tabular-nums pt-0.5">
                            {deck.badge}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">{deck.description}</p>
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
      </div>}
      </>
      )}

      <details className="text-xs text-ink-muted leading-relaxed" data-testid="dictionary-license-attribution">
        <summary className="cursor-pointer py-2">Nguồn dữ liệu và giấy phép từ điển</summary>
        <p className="mb-2">Khi bạn chọn “Tra trên Hanzii”, từ tiếng Trung sẽ mở trên trang Hanzii trong thẻ mới.
          Kết quả hiển thị trong Don Don HSK đến từ kho từ riêng và các nguồn mở bên dưới.</p>
        Nghĩa tiếng Việt từ{' '}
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
      </details>
      {matchNotebook && (
        <Suspense fallback={<p role="status">Đang mở trò chơi…</p>}>
          <NotebookMatchGame title={matchNotebook.name} words={matchNotebook.words} onClose={() => setMatchNotebook(null)} />
        </Suspense>
      )}
    </section>
  );
}

export default DictionaryStudio;
