import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  PenLine,
  Printer,
  Search,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { useReveal } from '../hooks/useReveal';
import type { StrokeData, VocabSlide } from '../data/chineseData';
import { fetchHanziWriterCharacter } from '../utils/chineseEngine';
import { alignPinyinToChars } from '../utils/pinyinSyllables';
import { tonePlaybackText } from '../utils/tonePlayback';
import {
  getPreferredSpeechRate,
  getPreferredStrokeSpeedMs,
  setPreferredStrokeSpeedMs,
  speakChinese,
  subscribeSlideSettings,
} from '../utils/speech';
import {
  loadWritingProgress,
  WRITING_PROGRESS_EVENT,
  type WritingWordProgress,
} from '../utils/storageService';
import { StrokeWritingStudio, type StrokeWritingStudioHandle } from './lesson/StrokeWritingStudio';
import { MiZiGeBackdrop } from './ui/MiZiGe';
import { LazyErrorBoundary } from './LazyErrorBoundary';

const WorksheetPreviewModal = React.lazy(() =>
  import('./WorksheetPreviewModal').then((m) => ({ default: m.WorksheetPreviewModal }))
);

export interface WritingStudioPageProps {
  slides: VocabSlide[];
  activeSlideIndex: number;
  onSelectSlideIndex: (index: number) => void;
  onToggleLearned: (slideId: string) => void;
  onOpenFlashcard: () => void;
}

const HSK_FILTER_OPTIONS = ['all', 'HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'] as const;

export const WritingStudioPage: React.FC<WritingStudioPageProps> = ({
  slides,
  activeSlideIndex,
  onSelectSlideIndex,
  onToggleLearned,
  onOpenFlashcard,
}) => {
  useReveal();
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [hydratedCharMap, setHydratedCharMap] = useState<Record<string, StrokeData>>({});
  const [strokeSpeedMs, setStrokeSpeedMs] = useState<number>(() => getPreferredStrokeSpeedMs());
  const [speechRate, setSpeechRate] = useState<number>(() => getPreferredSpeechRate());
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isWorksheetModalOpen, setIsWorksheetModalOpen] = useState(false);
  const [writingProgress, setWritingProgress] = useState<Record<string, WritingWordProgress>>(() =>
    loadWritingProgress()
  );
  const [notice, setNotice] = useState<string | null>(null);
  const studioRef = useRef<StrokeWritingStudioHandle | null>(null);

  const safeSlideIndex = Math.min(activeSlideIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeSlideIndex] || slides[0];

  useEffect(() => {
    setActiveCharIdx(0);
  }, [currentSlide?.id]);

  useEffect(() => {
    return subscribeSlideSettings(() => {
      setStrokeSpeedMs(getPreferredStrokeSpeedMs());
      setSpeechRate(getPreferredSpeechRate());
    });
  }, []);

  useEffect(() => {
    const syncProgress = () => setWritingProgress(loadWritingProgress());
    window.addEventListener(WRITING_PROGRESS_EVENT, syncProgress);
    return () => window.removeEventListener(WRITING_PROGRESS_EVENT, syncProgress);
  }, []);

  useEffect(() => {
    if (!currentSlide) return;
    let cancelled = false;
    const pinyinParts = alignPinyinToChars(currentSlide.pinyin, currentSlide.characters.length);
    currentSlide.characters.forEach((chObj, idx) => {
      fetchHanziWriterCharacter(
        chObj.char,
        pinyinParts?.[idx] || chObj.pinyin,
        chObj.radical
      ).then((cdnData) => {
        if (cancelled) return;
        setHydratedCharMap((prev) => ({ ...prev, [chObj.char]: cdnData }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [currentSlide]);

  const hydratedChars: StrokeData[] = useMemo(() => {
    if (!currentSlide) return [];
    if (!currentSlide.characters || currentSlide.characters.length === 0) {
      return Array.from(currentSlide.hanzi).map((ch) => {
        const cached = hydratedCharMap[ch];
        return (
          cached || {
            char: ch,
            pinyin: currentSlide.pinyin,
            radical: 'Bộ thủ',
            strokeCount: 6,
            strokes: [],
            strokePoints: [],
          }
        );
      });
    }
    return currentSlide.characters.map((ch) => hydratedCharMap[ch.char] || ch);
  }, [currentSlide, hydratedCharMap]);

  const filteredSlides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return slides
      .map((slide, index) => ({ slide, index }))
      .filter(({ slide }) => {
        if (levelFilter !== 'all' && !slide.hskLevel.toUpperCase().includes(levelFilter)) {
          return false;
        }
        if (!q) return true;
        return (
          slide.hanzi.toLowerCase().includes(q) ||
          slide.pinyin.toLowerCase().includes(q) ||
          (slide.hanViet || '').toLowerCase().includes(q) ||
          slide.meaning.toLowerCase().includes(q)
        );
      });
  }, [slides, levelFilter, searchQuery]);

  const practicedCount = useMemo(
    () =>
      slides.filter(
        (s) =>
          Boolean(writingProgress[s.hanzi]?.completedAt) ||
          Object.keys(writingProgress[s.hanzi]?.chars || {}).length > 0 ||
          s.learned
      ).length,
    [slides, writingProgress]
  );

  const safeCharIdx = Math.min(activeCharIdx, Math.max(0, hydratedChars.length - 1));
  const currentChar = hydratedChars[safeCharIdx];

  if (!currentSlide) return null;
  const readings = alignPinyinToChars(currentSlide.pinyin, hydratedChars.length);

  const goPrevWord = () => {
    const prevIdx = (safeSlideIndex - 1 + slides.length) % slides.length;
    onSelectSlideIndex(prevIdx);
    speakChinese(slides[prevIdx].hanzi, speechRate);
  };

  const goNextWord = () => {
    const nextIdx = (safeSlideIndex + 1) % slides.length;
    onSelectSlideIndex(nextIdx);
    speakChinese(slides[nextIdx].hanzi, speechRate);
  };

  return (
    <section
      className="space-y-5 pb-8"
      data-testid="writing-studio-page"
      aria-labelledby="writing-studio-heading"
    >
      {/* Studio Header */}
      <header data-skill="write" className="skill-card reveal overflow-hidden rounded-3xl bg-surface border border-border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-(--ds-shadow-card)">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="skill-chip skill-card-icon h-10 w-10 shrink-0" aria-hidden="true">
            <PenLine className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="writing-studio-heading" className="text-lg sm:text-xl font-bold text-ink">
                Phòng luyện viết chữ Hán (<span lang="zh-CN" className="font-hanzi">米字格</span>)
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-(--skill-bg) text-(--skill-fg) text-xs font-semibold tabular-nums">
                Đã luyện {practicedCount}/{slides.length} từ
              </span>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-ink-muted">
              Xem thứ tự từng nét chuẩn HSK 3.0, tập tô theo nét mờ hoặc tự viết từ trí nhớ trên ô Mễ Tự Cách.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 rounded-xl bg-surface-2 border border-border p-1 text-xs">
            <Sliders className="w-3.5 h-3.5 text-primary ml-1.5" aria-hidden="true" />
            <span className="text-ink-muted px-1">Tốc độ nét:</span>
            {[
              { label: 'Chậm', ms: 1000 },
              { label: 'Vừa', ms: 660 },
              { label: 'Nhanh', ms: 380 },
            ].map((opt) => {
              const active = Math.abs(strokeSpeedMs - opt.ms) < 90;
              return (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => {
                    setPreferredStrokeSpeedMs(opt.ms);
                    setStrokeSpeedMs(opt.ms);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    active ? 'bg-primary text-on-primary' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="writing-page-print-btn"
            onClick={() => setIsWorksheetModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface hover:bg-surface-2 px-3.5 text-xs sm:text-sm font-semibold text-ink transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-primary" aria-hidden="true" />
            In phiếu A4
          </button>

          <button
            type="button"
            data-testid="writing-page-open-flashcard-btn"
            onClick={onOpenFlashcard}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover px-3.5 text-xs sm:text-sm font-semibold text-on-primary transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
            Ôn Flashcard
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          data-testid="writing-studio-notice"
          className="rounded-2xl bg-success-soft border border-success/30 px-4 py-2.5 text-sm font-medium text-success flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Main Two-Zone Writing Studio Layout: Central Writing Canvas + Word Context & Character Selector */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
        {/* Left/Center Dominant Zone: Target Word Banner + Prominent MiZiGe Canvas */}
        <div className="space-y-4 min-w-0">
          {/* Active Word Context Card — Compact & Full-Width */}
          <div className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3.5 shadow-(--ds-shadow-card)">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-lg bg-primary-soft text-primary text-xs font-semibold">
                  {currentSlide.hskLevel}
                </span>
                {currentSlide.partOfSpeech && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-surface-2 text-ink-muted text-xs font-medium">
                    {currentSlide.partOfSpeech}
                  </span>
                )}
                {currentChar && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-surface-2 text-xs text-ink-muted">
                    Bộ thủ: <strong lang="zh-CN" className="text-ink">{currentChar.radical}</strong> ·{' '}
                    <strong className="text-primary">{currentChar.strokeCount} nét</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="writing-speak-word-btn"
                  onClick={() => speakChinese(currentSlide.hanzi, speechRate)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary-soft hover:bg-primary text-primary hover:text-on-primary px-3 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Phát âm
                </button>

                <button
                  type="button"
                  data-testid="writing-toggle-learned-btn"
                  onClick={() => onToggleLearned(currentSlide.id)}
                  aria-pressed={currentSlide.learned}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold border transition-colors cursor-pointer ${
                    currentSlide.learned
                      ? 'bg-success-soft border-success/40 text-success'
                      : 'bg-surface border-border text-ink-muted hover:text-ink hover:bg-surface-2'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {currentSlide.learned ? 'Đã thuộc' : 'Đánh dấu thuộc'}
                </button>

                <div className="inline-flex items-center rounded-xl border border-border bg-surface-2 p-0.5">
                  <button
                    type="button"
                    onClick={goPrevWord}
                    aria-label="Từ trước"
                    className="w-8 h-8 grid place-items-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 text-xs font-semibold text-ink tabular-nums">
                    {safeSlideIndex + 1}/{slides.length}
                  </span>
                  <button
                    type="button"
                    onClick={goNextWord}
                    aria-label="Từ tiếp theo"
                    className="w-8 h-8 grid place-items-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex max-w-full flex-wrap items-center gap-2">
                {hydratedChars.map((ch, idx) => {
                  const active = idx === safeCharIdx;
                  const playback = tonePlaybackText(currentSlide.hanzi, ch.char, readings?.[idx] || ch.pinyin);
                  return (
                    <button
                      key={`${ch.char}-${idx}`}
                      type="button"
                      data-testid={`writing-hero-char-${idx}`}
                      aria-pressed={active}
                      aria-label={`Luyện viết chữ ${ch.char}, nghe ${playback}`}
                      onClick={() => {
                        setActiveCharIdx(idx);
                        speakChinese(playback, speechRate);
                      }}
                      className={`relative w-16 h-16 rounded-2xl border overflow-hidden grid place-items-center transition-all cursor-pointer ${
                        active
                          ? 'border-primary bg-primary-soft/50 ring-2 ring-primary/30'
                          : 'border-border bg-surface-2 hover:border-border-strong'
                      }`}
                    >
                      <MiZiGeBackdrop />
                      <span
                        lang="zh-CN"
                        className="relative font-hanzi text-4xl font-semibold text-ink leading-none"
                      >
                        {ch.char}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xl sm:text-2xl font-bold text-primary">
                    {currentSlide.pinyin}
                  </span>
                  {currentSlide.hanViet && (
                    <span className="text-xs sm:text-sm font-semibold uppercase tracking-wide text-gold">
                      【{currentSlide.hanViet}】
                    </span>
                  )}
                </div>
                <p className="text-sm sm:text-base font-medium text-ink">
                  {currentSlide.meaning}
                </p>
              </div>
            </div>
          </div>

          {/* Dominant Centered Writing Canvas */}
          <div className="[&>aside]:!col-span-12 [&>aside]:w-full">
            <StrokeWritingStudio
              ref={studioRef}
              word={currentSlide.hanzi}
              pinyin={currentSlide.pinyin}
              characters={hydratedChars}
              activeIndex={safeCharIdx}
              onActiveIndexChange={setActiveCharIdx}
              strokeSpeedMs={strokeSpeedMs}
              speechRate={speechRate}
              onOpenWorksheet={() => setIsWorksheetModalOpen(true)}
              onWordPracticed={(w) => {
                setNotice(`Tuyệt vời! Bạn đã hoàn thành luyện viết chữ “${w}”.`);
              }}
            />
          </div>
        </div>

        {/* Right Sidebar: Lesson Vocabulary List & Filter */}
        <aside
          aria-label="Danh sách từ luyện viết"
          className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3.5 shadow-(--ds-shadow-card)"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Danh sách chữ luyện viết</h3>
            <span className="text-xs text-ink-muted tabular-nums">
              {filteredSlides.length} từ
            </span>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="writing-vocab-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm chữ Hán, Pinyin, nghĩa..."
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface-2 border border-border text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* HSK Level filter pills */}
          <div className="flex flex-wrap gap-1">
            {HSK_FILTER_OPTIONS.map((lvl) => {
              const active = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-2 text-ink-muted hover:text-ink'
                  }`}
                >
                  {lvl === 'all' ? 'Tất cả' : lvl}
                </button>
              );
            })}
          </div>

          {/* Scrollable word list */}
          <ul
            data-testid="writing-vocab-list"
            className="max-h-[460px] overflow-y-auto space-y-1.5 pr-1"
          >
            {filteredSlides.map(({ slide, index }) => {
              const isSelected = index === safeSlideIndex;
              const wp = writingProgress[slide.hanzi];
              const isPracticed = Boolean(
                wp?.completedAt || Object.keys(wp?.chars || {}).length > 0 || slide.learned
              );

              return (
                <li key={slide.id}>
                  <button
                    type="button"
                    data-testid={`writing-word-item-${slide.hanzi}`}
                    onClick={() => {
                      onSelectSlideIndex(index);
                      speakChinese(slide.hanzi, speechRate);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary-soft/45'
                        : 'border-border bg-surface-2/50 hover:bg-surface-2'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        lang="zh-CN"
                        className={`min-w-12 h-10 px-2 rounded-xl bg-surface border border-border inline-flex items-center justify-center font-hanzi font-semibold text-ink shrink-0 whitespace-nowrap ${
                          slide.hanzi.length >= 3 ? 'text-sm' : 'text-lg'
                        }`}
                      >
                        {slide.hanzi}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-primary truncate">
                            {slide.pinyin}
                          </span>
                          {slide.hanViet && (
                            <span className="text-[11px] text-ink-subtle uppercase truncate">
                              · {slide.hanViet}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink truncate">{slide.meaning}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isPracticed && (
                        <span
                          title="Đã luyện viết"
                          className="w-5 h-5 rounded-full bg-success-soft text-success grid place-items-center"
                        >
                          <Check className="w-3 h-3" strokeWidth={2.8} />
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-ink-subtle tabular-nums">
                        #{index + 1}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>

      <LazyErrorBoundary fallbackLabel="Không thể tải trình In phiếu tập viết A4.">
        <Suspense fallback={null}>
          <WorksheetPreviewModal
            isOpen={isWorksheetModalOpen}
            onClose={() => setIsWorksheetModalOpen(false)}
            slides={slides}
            activeSlide={currentSlide}
          />
        </Suspense>
      </LazyErrorBoundary>
    </section>
  );
};

export default WritingStudioPage;
