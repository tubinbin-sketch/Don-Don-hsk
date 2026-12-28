import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  ArrowUp,
  Printer,
  Search,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { foldForSearch } from '../utils/globalSearch';
import { normalizePinyinQuery } from '../utils/dictionarySearch';
import './lesson/writing.css';
import type { VocabSlide } from '../data/chineseData';
import { useSlideCharacters } from '../hooks/useSlideCharacters';
import { tonePlaybackText } from '../utils/tonePlayback';
import {
  getPreferredSpeechRate,
  getPreferredStrokeSpeedMs,
  setPreferredStrokeSpeedMs,
  speakChinese,
  subscribeSlideSettings,
} from '../utils/speech';
import {
  isWordWritingPracticed,
  loadWritingProgress,
  WRITING_PROGRESS_EVENT,
  type WritingWordProgress,
} from '../utils/storageService';
import { StrokeWritingStudio } from './lesson/StrokeWritingStudio';
import { MiZiGeBackdrop } from './ui/MiZiGe';
import { LazyErrorBoundary } from './LazyErrorBoundary';

const WorksheetPreviewModal = React.lazy(() =>
  import('./WorksheetPreviewModal').then((m) => ({ default: m.WorksheetPreviewModal }))
);

export interface WritingStudioPageProps {
  sectionTabs: React.ReactNode;
  slides: VocabSlide[];
  activeSlideIndex: number;
  onSelectSlideIndex: (index: number) => void;
  onToggleLearned: (slideId: string) => void;
  onOpenFlashcard: () => void;
}

const HSK_FILTER_OPTIONS = ['all', 'HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'] as const;
const compactPinyin = (text: string) => normalizePinyinQuery(text).replace(/[\s'’]+/g, '');

export const WritingStudioPage: React.FC<WritingStudioPageProps> = ({
  sectionTabs,
  slides,
  activeSlideIndex,
  onSelectSlideIndex,
  onToggleLearned,
  onOpenFlashcard,
}) => {
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [strokeSpeedMs, setStrokeSpeedMs] = useState<number>(() => getPreferredStrokeSpeedMs());
  const [speechRate, setSpeechRate] = useState<number>(() => getPreferredSpeechRate());
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isWorksheetModalOpen, setIsWorksheetModalOpen] = useState(false);
  const [writingProgress, setWritingProgress] = useState<Record<string, WritingWordProgress>>(() =>
    loadWritingProgress()
  );
  const [notice, setNotice] = useState<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const library = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const returnToWord = () => {
    board.current?.focus({ preventScroll: true });
    board.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };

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

  const hydratedChars = useSlideCharacters(currentSlide);

  const filteredSlides = useMemo(() => {
    const q = foldForSearch(searchQuery);
    const pinyin = compactPinyin(q);
    return slides
      .map((slide, index) => ({ slide, index }))
      .filter(({ slide }) => {
        if (levelFilter !== 'all' && !slide.hskLevel.toUpperCase().includes(levelFilter)) {
          return false;
        }
        if (!q) return true;
        if (pinyin && compactPinyin(slide.pinyin).includes(pinyin)) return true;
        return [slide.hanzi, slide.hanViet, slide.meaning].some(text => text && foldForSearch(text).includes(q));
      });
  }, [slides, levelFilter, searchQuery]);

  // Knowing a word and actually tracing its strokes are separate milestones.
  const practicedCount = useMemo(() =>
    slides.filter(slide => isWordWritingPracticed(slide.hanzi, writingProgress)).length,
  [slides, writingProgress]);

  const safeCharIdx = Math.min(activeCharIdx, Math.max(0, hydratedChars.length - 1));
  if (!currentSlide) return (
    <>
      {sectionTabs}
      <p className="study-panel p-5">Chưa có từ để tập viết. <Link className="text-primary-text underline" to="/tu-dien">Tra từ để thêm vào bộ thẻ</Link></p>
    </>
  );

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
    <section className="writing-room" data-testid="writing-studio-page" aria-labelledby="writing-studio-heading">
      <header className="lesson-heading writing-toolbar">
        {sectionTabs}
        <h1 className="sr-only" id="writing-studio-heading">Luyện viết chữ Hán</h1>
        <span className="writing-count">Đã luyện {practicedCount}/{slides.length} từ</span>
        <div className="writing-tools">
          <button type="button" className="lg:hidden!" title="Tìm từ để viết" aria-controls="writing-library" onClick={() => {
            search.current?.focus({ preventScroll: true });
            library.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
          }}>
            <Search size={18}/><span>Tìm từ</span>
          </button>
          <button type="button" title="In phiếu A4" data-testid="writing-page-print-btn" onClick={() => setIsWorksheetModalOpen(true)}>
            <Printer size={18}/><span>In phiếu A4</span>
          </button>
          <button type="button" title="Ôn Flashcard" data-testid="writing-page-open-flashcard-btn" onClick={onOpenFlashcard}>
            <Layers size={18}/><span>Ôn Flashcard</span>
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

      <div className="writing-layout">
        <div className="writing-board study-panel" ref={board} tabIndex={-1} role="region" aria-label="Bảng tập viết">
          <div className="writing-actions">
            <div className="writing-pager">
              <button type="button" onClick={goPrevWord} aria-label="Từ trước"><ChevronLeft size={17}/></button>
              <span>{safeSlideIndex + 1}/{slides.length}</span>
              <button type="button" onClick={goNextWord} aria-label="Từ tiếp theo"><ChevronRight size={17}/></button>
            </div>
            <button type="button" data-testid="writing-speak-word-btn" title="Phát âm"
              onClick={() => speakChinese(currentSlide.hanzi, speechRate)}>
              <Volume2 size={17}/><span>Phát âm</span>
            </button>
            <button type="button" data-testid="writing-toggle-learned-btn"
              onClick={() => onToggleLearned(currentSlide.id)} aria-pressed={!!currentSlide.learned}>
              <Check size={16}/> {currentSlide.learned ? 'Đã thuộc' : 'Thuộc rồi'}
            </button>
          </div>
          <div className="writing-word" aria-live="polite" aria-atomic="true">
            <div className="writing-tiles">
              {hydratedChars.map((ch, idx) => {
                const active = idx === safeCharIdx;
                const playback = tonePlaybackText(currentSlide.hanzi, ch.char, ch.pinyin);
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

            <div className="writing-gloss">
              <div>
                <strong lang="zh-Latn-pinyin">{currentSlide.pinyin}</strong>
                {currentSlide.hanViet && <span>{currentSlide.hanViet}</span>}
              </div>
              <p>{currentSlide.meaning}</p>
              <small>{[currentSlide.hskLevel, currentSlide.partOfSpeech?.toLocaleLowerCase('vi')].filter(Boolean).join(' · ')}</small>
            </div>
          </div>

          <StrokeWritingStudio
            speedControl={
              <label className="writing-speed">
                <Sliders size={15}/> Tốc độ nét
                <select value={strokeSpeedMs} onChange={event => setPreferredStrokeSpeedMs(Number(event.target.value))}>
                  <option value={1000}>Chậm</option>
                  <option value={660}>Vừa</option>
                  <option value={380}>Nhanh</option>
                  {![380, 660, 1000].includes(strokeSpeedMs) && <option value={strokeSpeedMs}>{strokeSpeedMs} ms</option>}
                </select>
              </label>
            }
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

        <aside ref={library} id="writing-library" className="writing-library study-panel" aria-label="Danh sách từ luyện viết">
          <div className="flex items-center justify-between gap-2">
            <h2>Chọn từ để viết</h2>
            <button type="button" className="study-icon lg:hidden!" aria-label="Về bảng tập viết" onClick={returnToWord}>
              <ArrowUp size={18}/>
            </button>
          </div>
          <p className="text-sm text-ink-muted lg:hidden">Đã luyện {practicedCount}/{slides.length} từ</p>
          {/* Search box */}
          <div className="relative">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={search} type="search" aria-label="Tìm từ để luyện viết"
              data-testid="writing-vocab-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Chữ, pinyin, nghĩa…"
              className="w-full h-11 pl-9 pr-11 rounded-xl bg-surface-2 border border-border text-base text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => { setSearchQuery(''); search.current?.focus(); }}
                aria-label="Xóa tìm kiếm"
                className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-xl text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* HSK Level filter pills */}
          <div className="writing-levels" role="group" aria-label="Lọc theo cấp HSK">
            {HSK_FILTER_OPTIONS.map((lvl) => {
              const active = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={active}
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

          <p role="status" className="text-sm text-ink-muted">
            {filteredSlides.length ? filteredSlides.length + ' từ' : 'Chưa có từ phù hợp. Thử nhập pinyin không dấu hoặc đổi cấp HSK.'}
          </p>
          <ul
            data-testid="writing-vocab-list"
            className="max-h-[460px] overflow-y-auto space-y-1.5 pr-1"
          >
            {filteredSlides.map(({ slide, index }) => {
              const isSelected = index === safeSlideIndex;
              const isPracticed = isWordWritingPracticed(slide.hanzi, writingProgress);
              const started = !isPracticed && Object.keys(writingProgress[slide.hanzi]?.chars ?? {}).length > 0;

              return (
                <li key={slide.id}>
                  <button
                    type="button"
                    data-testid={`writing-word-item-${slide.hanzi}`}
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => {
                      onSelectSlideIndex(index);
                      if (window.matchMedia('(width < 64rem)').matches) returnToWord();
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
                      {started && <span className="text-xs font-medium text-primary-text">Đang tập</span>}
                      {isPracticed && (
                        <span
                          title="Đã luyện viết"
                          className="w-5 h-5 rounded-full bg-success-soft text-success grid place-items-center"
                        >
                          <Check className="w-3 h-3" strokeWidth={2.8} /><span className="sr-only">Đã luyện viết</span>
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
