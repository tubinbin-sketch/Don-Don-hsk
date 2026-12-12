import { useSearchParams } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock3,
  Maximize2,
  Minimize2,
  Ear,
  Lightbulb,
  Mic,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  Undo2,
  Volume2,
  Layers,
} from 'lucide-react';
import { useReveal } from '../../hooks/useReveal';
import type { VocabSlide } from '../../data/chineseData';
import { buildFlashcardMemoryTip, FlashcardGrade } from '../../utils/flashcardPhysics';
import {
  getDailyStudyProgress,
  previewSrsIntervals,
  SrsRating,
  SrsWordRecord,
} from '../../utils/hskStudyHelpers';
import { compactChineseSentence } from '../../utils/lessonInsights';
import { cancelChineseSpeech, speakChinese, subscribeSpeakingState } from '../../utils/speech';
import { EqualizerBars, MiZiGeBackdrop } from '../ui/MiZiGe';
import { PinyinText } from '../lesson/LessonWordHero';
import { PronunciationResultBanner, usePronunciationPractice } from '../PronunciationPracticeWidget';
import { useSingleViewportHeight } from '../../hooks/useSingleViewportHeight';
import { PandaMascot } from '../brand/PandaMascot';
import { pickFlashcardMood, type PandaMood } from '../brand/pandaMood';

export type ReviewFilter = 'due' | 'hard' | 'new' | 'random';
type Grade = FlashcardGrade;

const SESSION_SIZE = 20;
const AUTOPLAY_KEY = 'hanu_flashcard_autoplay_v1';
const FOCUS_KEY = 'hanu_flashcard_focus_v1';
const HINT_KEY = 'hanu_flashcard_hints_v1';

const FILTERS: { id: ReviewFilter; label: string; short: string; icon: typeof Clock3 }[] = [
  { id: 'due', label: 'Cần ôn hôm nay', short: 'Cần ôn', icon: Clock3 },
  { id: 'hard', label: 'Từ hay quên', short: 'Hay quên', icon: Target },
  { id: 'new', label: 'Từ mới chưa học', short: 'Từ mới', icon: Sparkles },
  { id: 'random', label: 'Ôn ngẫu nhiên', short: 'Ngẫu nhiên', icon: Shuffle },
];

const GRADES: { id: Grade; label: string; key: string; arrowHint: string; testId: string }[] = [
  { id: 'forgot', label: 'Quên', key: '1', arrowHint: '←', testId: 'srs-rate-again-btn' },
  { id: 'hard', label: 'Khó', key: '2', arrowHint: '↓', testId: 'srs-rate-hard-btn' },
  { id: 'good', label: 'Nhớ', key: '3', arrowHint: '→', testId: 'srs-rate-good-btn' },
  { id: 'mastered', label: 'Thuộc lòng', key: '4', arrowHint: '↑', testId: 'srs-rate-mastered-btn' },
];

export function isDueRecord(rec: SrsWordRecord | undefined, now: number): boolean {
  if (!rec) return false;
  return rec.inMistakeBook || (rec.nextReviewTimestamp > 0 && rec.nextReviewTimestamp <= now);
}

export function isHardRecord(rec: SrsWordRecord | undefined): boolean {
  if (!rec) return false;
  return (
    rec.inMistakeBook ||
    rec.rating === 'forgot' ||
    rec.rating === 'again' ||
    rec.rating === 'hard' ||
    (rec.lapses || 0) > 0
  );
}

/** Card order for a review session. Pure, so it can be tested. */
export function buildReviewQueue(
  slides: VocabSlide[],
  records: Record<string, SrsWordRecord>,
  filter: ReviewFilter,
  now: number,
  random: () => number = Math.random
): string[] {
  let picked: VocabSlide[];
  if (filter === 'due') {
    picked = slides
      .filter((s) => isDueRecord(records[s.id], now))
      .sort((a, b) => (records[a.id]?.nextReviewTimestamp || 0) - (records[b.id]?.nextReviewTimestamp || 0));
  } else if (filter === 'hard') {
    picked = slides
      .filter((s) => isHardRecord(records[s.id]))
      .sort((a, b) => (records[b.id]?.lapses || 0) - (records[a.id]?.lapses || 0));
  } else if (filter === 'new') {
    picked = slides.filter((s) => !records[s.id]);
  } else {
    picked = [...slides];
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
  }
  return picked.slice(0, SESSION_SIZE).map((s) => s.id);
}

function readBool(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

function writeBool(key: string, v: boolean) {
  try {
    localStorage.setItem(key, v ? '1' : '0');
  } catch {
    // ignore
  }
}

function HighlightedExample({ text, word }: { text: string; word: string }) {
  const clean = compactChineseSentence(text);
  if (!word || !clean.includes(word)) return <>{clean}</>;
  const parts = clean.split(word);
  return (
    <>
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          {p}
          {i < parts.length - 1 && (
            <mark className="rounded-md bg-primary/15 px-1 font-semibold text-primary">{word}</mark>
          )}
        </React.Fragment>
      ))}
    </>
  );
}

interface SessionState {
  singleWord?: string;
  filter: ReviewFilter;
  queue: string[];
  pos: number;
  results: { slideId: string; grade: Grade }[];
  requeued: string[];
  startStreak: number;
  startedActiveToday: boolean;
}

interface UndoSnapshot {
  prevSession: SessionState;
  slide: VocabSlide;
  prevRecord: SrsWordRecord | undefined;
  wasLearned: boolean;
}

/** Màu chữ của 4 mức chấm, dùng token của hệ thiết kế. */
const GRADE_TONE: Record<Grade, { text: string; dot: string }> = {
  forgot: { text: 'text-danger', dot: 'bg-danger' },
  hard: { text: 'text-gold', dot: 'bg-gold' },
  good: { text: 'text-success', dot: 'bg-success' },
  mastered: { text: 'text-primary', dot: 'bg-primary' },
};

export function FlashcardReviewStudio({
  slides,
  srsRecords,
  onRate,
  onUndoRate,
  onCardChange,
  speechRate,
  mistakeList,
  onSwitchToHomework,
  onSwitchToWriting,
}: {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  onRate: (slide: VocabSlide, rating: SrsRating) => void;
  onUndoRate?: (slide: VocabSlide, prevRecord: SrsWordRecord | undefined, wasLearned: boolean) => void;
  onCardChange?: (slideId: string) => void;
  speechRate: number;
  mistakeList: SrsWordRecord[];
  onSwitchToHomework?: () => void;
  onSwitchToWriting?: () => void;
}) {
  useReveal();
  const slideById = useMemo(() => new Map(slides.map((s) => [s.id, s])), [slides]);
  const now = Date.now();
  const counts = useMemo(
    () => ({
      due: slides.filter((s) => isDueRecord(srsRecords[s.id], now)).length,
      hard: slides.filter((s) => isHardRecord(srsRecords[s.id])).length,
      new: slides.filter((s) => !srsRecords[s.id]).length,
      random: slides.length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slides, srsRecords]
  );

  const startSession = useCallback(
    (filter: ReviewFilter, explicitQueue?: string[]): SessionState => {
      const progress = getDailyStudyProgress(slides);
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      return {
        filter,
        queue: explicitQueue || buildReviewQueue(slides, srsRecords, filter, Date.now()),
        pos: 0,
        results: [],
        requeued: [],
        startStreak: progress.streakDays,
        startedActiveToday: progress.lastActiveDate === todayKey,
      };
    },
    [slides, srsRecords]
  );

  const [params] = useSearchParams();
  const [session, setSession] = useState<SessionState>(() => {
    const word = params.get('tu');
    const requested = word && slides.find(slide => slide.hanzi === word);
    if (requested) {
      const filter = !srsRecords[requested.id] ? 'new' : isDueRecord(srsRecords[requested.id], now) ? 'due' : 'random';
      return { ...startSession(filter, [requested.id]), singleWord: requested.hanzi };
    }
    return startSession(counts.due > 0 ? 'due' : counts.new > 0 ? 'new' : 'random');
  });
  const [flipped, setFlipped] = useState(false);
  const [flipCount, setFlipCount] = useState(0);

  const [autoPlay, setAutoPlay] = useState(() => readBool(AUTOPLAY_KEY, true));
  // Focus mode hides the deck picker and mistake notebook so only the card remains.
  const [focusMode, setFocusMode] = useState(() => readBool(FOCUS_KEY, false));
  const toggleFocusMode = useCallback(() => {
    setFocusMode((v) => {
      writeBool(FOCUS_KEY, !v);
      return !v;
    });
  }, []);
  const [hints, setHints] = useState<{ pinyin: boolean; pos: boolean }>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(HINT_KEY) || '{}');
      return { pinyin: Boolean(raw.pinyin), pos: Boolean(raw.pos) };
    } catch {
      return { pinyin: false, pos: false };
    }
  });
  const [speaking, setSpeaking] = useState<'word' | 'example' | null>(null);
  useEffect(() => subscribeSpeakingState((on) => !on && setSpeaking(null)), []);

  const [undoHistory, setUndoHistory] = useState<UndoSnapshot[]>([]);

  const currentId = session.queue[session.pos];
  const current = currentId ? slideById.get(currentId) : undefined;
  const finished = session.pos >= session.queue.length;
  const record = current ? srsRecords[current.id] : undefined;
  const intervals = useMemo(() => previewSrsIntervals(record), [record]);
  const memoryTip = useMemo(() => (current ? buildFlashcardMemoryTip(current) : ''), [current]);
  const pronunciation = usePronunciationPractice(
    current?.hanzi || '',
    current?.pinyin || '',
    current?.id || 'none'
  );

  useEffect(() => {
    if (current) onCardChange?.(current.id);
    setFlipped(false);
    setFlipCount(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, session.pos]);

  useEffect(() => () => cancelChineseSpeech(), []);

  const speakWord = useCallback(() => {
    if (!current) return;
    speakChinese(current.hanzi, speechRate);
    setSpeaking('word');
  }, [current, speechRate]);

  const flip = useCallback(() => {
    if (!current) return;
    const next = !flipped;
    setFlipCount((c) => c + 1);
    setFlipped(next);
    if (next && autoPlay) {
      speakChinese(current.hanzi, speechRate);
      setSpeaking('word');
    }
  }, [current, flipped, autoPlay, speechRate]);

  const setHint = (key: 'pinyin' | 'pos') =>
    setHints((h) => {
      const n = { ...h, [key]: !h[key] };
      try {
        localStorage.setItem(HINT_KEY, JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });

  const gradeCard = useCallback(
    (g: Grade) => {
      if (!current) return;
      setUndoHistory((prev) => [
        ...prev,
        { prevSession: session, slide: current, prevRecord: srsRecords[current.id], wasLearned: Boolean(current.learned) },
      ]);
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      onRate(current, g);
      cancelChineseSpeech();
      pronunciation.clearResult();
      setFlipped(false);
      // Linh vật phản hồi ngay mức nhớ vừa chấm: nhớ thì cổ vũ, quên thì động viên.
      setGradeMood(
        pickFlashcardMood(g === 'mastered' ? 'easy' : g === 'good' ? 'good' : g === 'hard' ? 'hard' : 'again')
      );
      setSession((s) => {
        const shouldRequeue = g === 'forgot' && !s.requeued.includes(current.id);
        return {
          ...s,
          pos: s.pos + 1,
          results: [...s.results, { slideId: current.id, grade: g }],
          queue: shouldRequeue ? [...s.queue, current.id] : s.queue,
          requeued: shouldRequeue ? [...s.requeued, current.id] : s.requeued,
        };
      });
    },
    [current, onRate, pronunciation, session, srsRecords]
  );

  const undoLastGrade = useCallback(() => {
    if (undoHistory.length === 0) return;
    const last = undoHistory[undoHistory.length - 1];
    setUndoHistory((prev) => prev.slice(0, -1));
    cancelChineseSpeech();
    pronunciation.clearResult();
    setFlipped(false);
    setSession(last.prevSession);
    onUndoRate?.(last.slide, last.prevRecord, last.wasLearned);
  }, [undoHistory, onUndoRate, pronunciation]);

  const chooseFilter = (filter: ReviewFilter) => {
    cancelChineseSpeech();
    setFlipped(false);
    setUndoHistory([]);
    setSession(startSession(filter));
  };

  // Phím: Space lật, 1–4 hoặc ← → ↑ chấm, Z hoàn tác, R nghe lại.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        t?.closest?.(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [data-testid="binbin-floating-widget"]'
        )
      ) {
        return;
      }

      if ((e.key === 'z' || e.key === 'Z') && !e.altKey) {
        if (undoHistory.length > 0) {
          e.preventDefault();
          undoLastGrade();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space' || e.key === ' ') {
        const btn = t?.closest?.('button');
        if (btn && !btn.closest('[data-testid="srs-grade-row"]')) return; // let non-grade focused buttons handle it
        e.preventDefault();
        flip();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        gradeCard(GRADES[Number(e.key) - 1].id);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        gradeCard('forgot');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        gradeCard('good');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        gradeCard('mastered');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        speakWord();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFocusMode();
      } else if (e.key === 'Escape' && focusMode) {
        toggleFocusMode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flip, gradeCard, speakWord, undoHistory.length, undoLastGrade, toggleFocusMode, focusMode]);

  /* ------------------------------ summary ------------------------------ */
  const summary = useMemo(() => {
    const firstGrade = new Map<string, Grade>();
    for (const r of session.results) if (!firstGrade.has(r.slideId)) firstGrade.set(r.slideId, r.grade);
    const unique = firstGrade.size;
    const remembered = Array.from(firstGrade.values()).filter((g) => g === 'good' || g === 'mastered').length;
    const tally: Record<Grade, number> = { forgot: 0, hard: 0, good: 0, mastered: 0 };
    firstGrade.forEach((g) => (tally[g] += 1));
    const toReview = Array.from(firstGrade.entries())
      .filter(([, g]) => g === 'forgot' || g === 'hard')
      .map(([id]) => id);
    return { unique, accuracy: unique ? Math.round((remembered / unique) * 100) : 0, tally, toReview };
  }, [session.results]);

  const streakNow = finished ? getDailyStudyProgress(slides).streakDays : session.startStreak;
  const streakGain =
    finished && !session.startedActiveToday && summary.unique > 0
      ? Math.max(1, streakNow - session.startStreak)
      : 0;

  const hanziSize = (hanzi: string) => {
    const n = Array.from(hanzi).length || 1;
    return n >= 4 ? 'text-5xl sm:text-7xl' : n === 3 ? 'text-6xl sm:text-8xl' : 'text-7xl sm:text-[7.5rem]';
  };

  const lastUndoItem = undoHistory.length > 0 ? undoHistory[undoHistory.length - 1] : null;
  const progressDone = finished ? session.queue.length : session.pos;
  const progressPct = Math.round((progressDone / Math.max(1, session.queue.length)) * 100);

  // Đang ôn thẻ: khóa cả phiên trong 1 khung nhìn trên điện thoại, không cuộn dọc.
  const isSessionLocked = !finished && Boolean(current);

  // Tâm trạng linh vật sau mỗi lần chấm thẻ; tự tắt để không treo animation.
  const [gradeMood, setGradeMood] = useState<PandaMood | null>(null);
  useEffect(() => {
    if (!gradeMood) return;
    const timer = window.setTimeout(() => setGradeMood(null), 1600);
    return () => window.clearTimeout(timer);
  }, [gradeMood]);

  // Khóa phiên ôn vừa đúng khoảng trống còn lại của khung nhìn (chỉ dưới lg).
  const { ref: sessionColumnRef, height: lockedHeight } =
    useSingleViewportHeight<HTMLElement>(isSessionLocked, 'page-tail');

  const toggleRow = (
    label: string,
    on: boolean,
    onClick: () => void,
    testId: string,
    role: 'switch' | 'button' = 'button'
  ) => (
    <button
      type="button"
      role={role === 'switch' ? 'switch' : undefined}
      aria-checked={role === 'switch' ? on : undefined}
      aria-pressed={role === 'button' ? on : undefined}
      data-testid={testId}
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-[13px] text-ink hover:bg-surface-2 cursor-pointer"
    >
      {label}
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-surface-2 ring-1 ring-inset ring-border-strong'}`}
      >
        <span
          className={`absolute left-0 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`}
        />
      </span>
    </button>
  );

  return (
    <div
      data-testid="student-srs-flashcard-workspace"
      data-focus-mode={focusMode ? 'true' : 'false'}
      className={`grid grid-cols-1 gap-5 items-start ${
        focusMode
          ? 'mx-auto w-full max-w-2xl'
          : 'lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_18rem]'
      }`}
    >
      {/* ---------------- Bộ thẻ: chọn bộ, tiến độ, tùy chọn ---------------- */}
      <aside aria-label="Bộ thẻ và tùy chọn" hidden={focusMode} className={`min-w-0 space-y-4 lg:sticky lg:top-4 ${session.singleWord && !finished ? 'srs-quick-options' : ''}`}>
        <div data-testid="flashcard-studio-header" data-skill="vocab" className="reveal hidden lg:flex items-start gap-2.5">
          <span className="skill-chip h-9 w-9 shrink-0 !rounded-xl" aria-hidden="true">
            <Layers className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">
              Flashcard <span lang="zh-CN" className="skill-text font-hanzi text-xs font-medium">卡片</span>
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">Ôn theo lịch nhắc lại: từ sắp quên được hỏi trước.</p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Bộ thẻ"
          data-testid="srs-filter-rail"
          className="chip-rail -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:mx-0 lg:block lg:space-y-0.5 lg:overflow-visible lg:p-0 lg:[mask-image:none] lg:[-webkit-mask-image:none]"
        >
          {FILTERS.map((f) => {
            const Icon = f.icon;
            const active = !session.singleWord && session.filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`srs-filter-${f.id}`}
                onClick={() => chooseFilter(f.id)}
                className={`flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-[13px] transition-colors cursor-pointer lg:w-full ${
                  active
                    ? 'bg-primary-soft font-semibold text-primary'
                    : 'border border-border text-ink hover:bg-surface-2 lg:border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap lg:flex-1 lg:text-left">{f.label}</span>
                <span className={`text-xs tabular-nums ${active ? 'text-primary' : 'text-ink-muted'}`}>{counts[f.id]}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden space-y-2 border-t border-border pt-4 lg:block">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-ink-muted">Lượt này</span>
            <span className="font-semibold text-ink tabular-nums">
              {progressDone}/{session.queue.length} thẻ
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              data-testid="flashcard-session-progress-bar"
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p data-testid="flashcard-due-today-badge" className="text-xs text-ink-muted tabular-nums">
            {counts.due > 0 ? `Còn ${counts.due} từ đến hạn ôn hôm nay` : 'Hôm nay đã ôn hết từ đến hạn'}
          </p>
        </div>

        <div className="hidden border-t border-border pt-3 lg:block">
          <p className="px-2 pb-1 text-xs text-ink-muted">Gợi ý ở mặt trước</p>
          {toggleRow('Pinyin', hints.pinyin, () => setHint('pinyin'), 'flashcard-hint-pinyin')}
          {toggleRow('Từ loại', hints.pos, () => setHint('pos'), 'flashcard-hint-pos')}
          {toggleRow(
            'Tự phát âm khi lật',
            autoPlay,
            () =>
              setAutoPlay((v) => {
                writeBool(AUTOPLAY_KEY, !v);
                return !v;
              }),
            'flashcard-autoplay-switch',
            'switch'
          )}
        </div>
      </aside>

      {/* ---------------- Thẻ đang ôn ---------------- */}
      <section
        ref={sessionColumnRef}
        data-testid="srs-session-column"
        data-session-locked={isSessionLocked ? 'true' : 'false'}
        style={isSessionLocked && lockedHeight ? { height: `${lockedHeight}px` } : undefined}
        className={`relative min-w-0 ${isSessionLocked ? 'single-viewport-session gap-3' : 'space-y-4'}`}
        aria-label="Thẻ ôn tập"
      >
        {gradeMood && (
          <span data-testid="flashcard-panda-feedback" className="pointer-events-none absolute -top-2 right-0 z-10 animate-pop-in">
            <PandaMascot mood={gradeMood} animated className="h-14 w-14 sm:h-16 sm:w-16" />
          </span>
        )}

        {finished ? (
          summary.unique > 0 ? (
            <div className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-(--ds-shadow-card) sm:p-6" data-testid="srs-session-summary">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">Xong lượt ôn</h2>
                  <p className="text-xs text-ink-muted">{session.singleWord ? `Ôn riêng · ${session.singleWord}` : FILTERS.find((f) => f.id === session.filter)?.label}</p>
                </div>
                {lastUndoItem && (
                  <button
                    type="button"
                    data-testid="flashcard-undo-btn"
                    onClick={undoLastGrade}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hoàn tác {lastUndoItem.slide.hanzi}
                  </button>
                )}
              </div>
              <dl className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border text-center">
                <div className="px-2 py-3">
                  <dt className="text-xs text-ink-muted">Đã ôn</dt>
                  <dd className="mt-1 text-2xl font-semibold text-ink tabular-nums" data-testid="srs-summary-reviewed">
                    {summary.unique}
                  </dd>
                </div>
                <div className="px-2 py-3">
                  <dt className="text-xs text-ink-muted">Nhớ ngay lần đầu</dt>
                  <dd
                    className={`mt-1 text-2xl font-semibold tabular-nums ${
                      summary.accuracy >= 80 ? 'text-success' : summary.accuracy >= 50 ? 'text-gold' : 'text-danger'
                    }`}
                    data-testid="srs-summary-accuracy"
                  >
                    {summary.accuracy}%
                  </dd>
                </div>
                <div className="px-2 py-3">
                  <dt className="text-xs text-ink-muted">Chuỗi ngày</dt>
                  <dd className="mt-1 text-2xl font-semibold text-ink tabular-nums" data-testid="srs-summary-streak">
                    {streakGain > 0 ? `+${streakGain}` : streakNow}
                  </dd>
                </div>
              </dl>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                {GRADES.map((g) => (
                  <li key={g.id} className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${GRADE_TONE[g.id].dot}`} aria-hidden="true" />
                    {g.label} <strong className="font-semibold text-ink tabular-nums">{summary.tally[g.id]}</strong>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="srs-review-forgotten-btn"
                  disabled={summary.toReview.length === 0}
                  onClick={() => setSession(startSession(session.filter, summary.toReview))}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Ôn lại từ vừa quên{summary.toReview.length ? ` (${summary.toReview.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => chooseFilter(counts.due > 0 ? 'due' : 'random')}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                >
                  {counts.due > 0 ? `Ôn tiếp ${counts.due} từ đến hạn` : 'Ôn ngẫu nhiên'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center" data-testid="srs-empty-filter">
              <p className="text-[15px] font-semibold text-ink">
                {session.filter === 'due'
                  ? 'Hôm nay không còn từ nào đến hạn ôn.'
                  : session.filter === 'hard'
                  ? 'Chưa có từ hay quên.'
                  : 'Đã học hết từ mới trong bài.'}
              </p>
              <p className="mt-1 text-[13px] text-ink-muted">Chọn bộ thẻ khác để ôn tiếp.</p>
            </div>
          )
        ) : current ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-ink-muted tabular-nums">
                Thẻ <span data-testid="srs-session-counter" className="font-semibold text-ink">{session.pos + 1}/{session.queue.length}</span>
                <span className="mx-1.5">·</span>
                <span data-testid="flashcard-hsk-badge">{current.hskLevel}</span>
                {record && <span className="hidden sm:inline"> · {record.intervalLabel}</span>}
              </p>
              <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="flashcard-focus-toggle-btn"
                aria-pressed={focusMode}
                onClick={toggleFocusMode}
                aria-label={focusMode ? 'Thoát chế độ tập trung (phím F)' : 'Chế độ tập trung (phím F)'}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
              >
                {focusMode ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
                <span className="hidden sm:inline">{focusMode ? 'Thoát tập trung' : 'Tập trung'}</span>
              </button>
              <button
                type="button"
                data-testid="flashcard-undo-btn"
                disabled={!lastUndoItem}
                onClick={undoLastGrade}
                aria-label={lastUndoItem ? `Hoàn tác thẻ ${lastUndoItem.slide.hanzi} (phím Z)` : 'Hoàn tác (phím Z)'}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hoàn tác
                <kbd className="hidden rounded border border-border px-1 text-[10px] sm:inline">Z</kbd>
              </button>
              </div>
            </div>

            {/* Thẻ: bấm vào thẻ để lật, chỉ là lối tắt cho chuột và màn hình chạm.
                Bàn phím dùng nút "Lật thẻ" bên dưới hoặc phím Space. Thẻ không phải
                <button> vì mặt sau có nút nghe; nút bên trong thẻ không lật thẻ. */}
            <div
              data-testid="flashcard-card"
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                flip();
              }}
              data-flipped={flipped ? 'true' : 'false'}
              className={`flashcard-3d relative flex flex-col overflow-hidden rounded-3xl border bg-surface shadow-(--ds-shadow-card) transition-all duration-200 cursor-pointer ${
                flipped ? 'border-primary/40 shadow-(--ds-shadow-raised)' : 'border-border hover:border-border-strong hover:shadow-(--ds-shadow-raised)'
              } ${isSessionLocked ? 'min-h-0 flex-1 lg:min-h-[23rem] lg:flex-none' : 'min-h-[23rem]'}`}
            >
              {!flipped ? (
                <div
                  key="front"
                  data-testid="flashcard-front"
                  className={`flashcard-face flashcard-face-front ${flipCount > 0 ? 'flashcard-face-animated' : ''} relative flex flex-1 flex-col items-center justify-center gap-4 p-6 sm:p-8`}
                >
                  <div className="relative grid place-items-center rounded-2xl px-6 py-4 sm:px-9 sm:py-6">
                    <MiZiGeBackdrop className="text-primary/20" frame={false} lineWidth={0.7} />
                    <span
                      lang="zh-CN"
                      data-testid="flashcard-front-hanzi"
                      style={{ '--glyph-width': (74 / Math.max(1, Array.from(current.hanzi).length)) + 'cqw' } as React.CSSProperties}
                      className={`relative whitespace-nowrap font-hanzi-calligraphy leading-none text-ink ${hanziSize(current.hanzi)}`}
                    >
                      {current.hanzi}
                    </span>
                  </div>
                  <div className="min-h-7 space-y-1 text-center">
                    {hints.pinyin && <PinyinText pinyin={current.pinyin} toneColors className="text-lg font-semibold" />}
                    {hints.pos && current.partOfSpeech && <p className="text-xs text-ink-muted">{current.partOfSpeech}</p>}
                  </div>
                  <span className="mt-auto text-[11.5px] font-medium text-ink-subtle/85">
                    Chạm thẻ để xem nghĩa &amp; phát âm
                  </span>
                </div>
              ) : (
                <div
                  key="back"
                  data-testid="flashcard-back"
                  className={`flashcard-face flashcard-face-back ${flipCount > 0 ? 'flashcard-face-animated' : ''} flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 sm:p-7`}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span lang="zh-CN" className="font-hanzi text-4xl leading-none text-ink sm:text-6xl">
                      {current.hanzi}
                    </span>
                    <div className="min-w-[9rem] flex-1">
                      <PinyinText pinyin={current.pinyin} toneColors className="block text-xl font-semibold" testId="flashcard-back-pinyin" />
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {[current.hanViet && `Hán Việt: ${current.hanViet}`, current.partOfSpeech].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={speakWord}
                      aria-label={`Nghe ${current.hanzi} (phím R)`}
                      data-testid="flashcard-speak-btn"
                      className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors cursor-pointer ${
                        speaking === 'word' ? 'bg-primary text-on-primary' : 'bg-primary-soft text-primary hover:bg-primary hover:text-on-primary'
                      }`}
                    >
                      {speaking === 'word' ? <Ear className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
                      {speaking === 'word' && <EqualizerBars className="absolute -bottom-1 h-2 text-primary" />}
                    </button>
                  </div>

                  <p className="text-lg font-semibold text-ink" data-testid="flashcard-back-meaning">
                    {current.meaning}
                  </p>

                  {current.exampleHanzi && (
                    <div className="border-l-2 border-primary/40 pl-3">
                      <div className="flex items-start gap-2">
                        <p lang="zh-CN" className="flex-1 font-hanzi text-base leading-snug text-ink">
                          <HighlightedExample text={current.exampleHanzi} word={current.hanzi} />
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            speakChinese(compactChineseSentence(current.exampleHanzi), speechRate);
                            setSpeaking('example');
                          }}
                          aria-label="Nghe câu ví dụ"
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-primary hover:bg-surface-2 cursor-pointer"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      {current.examplePinyin && <p className="text-xs text-primary">{current.examplePinyin}</p>}
                      {current.exampleMeaning && <p className="text-[13px] text-ink-muted">{current.exampleMeaning}</p>}
                    </div>
                  )}

                  {memoryTip && (
                    <p data-testid="flashcard-memory-tip" className="flex items-start gap-2 text-[13px] text-ink-muted">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                      <span>{memoryTip}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="flashcard-flip-toggle-btn"
                aria-pressed={flipped}
                onClick={flip}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold cursor-pointer ${
                  flipped
                    ? 'border border-border bg-surface text-ink hover:bg-surface-2'
                    : 'flex-1 bg-primary text-on-primary hover:bg-primary-hover'
                }`}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {flipped ? 'Mặt trước' : 'Lật thẻ'}
                <kbd className={`hidden rounded px-1.5 text-[11px] sm:inline ${flipped ? 'border border-border text-ink-muted' : 'bg-white/20'}`}>
                  Space
                </kbd>
              </button>
              {!flipped && (
                <>
                  <button
                    type="button"
                    data-testid="flashcard-hints-mobile-btn"
                    aria-pressed={hints.pinyin || hints.pos}
                    onClick={() => {
                      const next = !(hints.pinyin || hints.pos);
                      const n = { pinyin: next, pos: next };
                      setHints(n);
                      try {
                        localStorage.setItem(HINT_KEY, JSON.stringify(n));
                      } catch {
                        /* ignore */
                      }
                    }}
                    className={`inline-flex h-10 items-center rounded-lg border px-3 text-sm font-medium cursor-pointer lg:hidden ${
                      hints.pinyin || hints.pos ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-ink'
                    }`}
                  >
                    Gợi ý
                  </button>
                  <button
                    type="button"
                    data-testid="flashcard-autoplay-mobile-btn"
                    aria-pressed={autoPlay}
                    aria-label="Tự phát âm khi lật"
                    onClick={() =>
                      setAutoPlay((v) => {
                        writeBool(AUTOPLAY_KEY, !v);
                        return !v;
                      })
                    }
                    className={`grid h-10 w-10 place-items-center rounded-lg border cursor-pointer lg:hidden ${
                      autoPlay ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-ink-muted'
                    }`}
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              )}
              {flipped && (
                <button
                  type="button"
                  data-testid="flashcard-practice-btn"
                  aria-pressed={pronunciation.isRecording}
                  onClick={() => {
                    cancelChineseSpeech();
                    pronunciation.startOrStopPractice();
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                >
                  {pronunciation.isRecording ? <EqualizerBars className="h-4 text-primary" /> : <Mic className="h-4 w-4 text-primary" aria-hidden="true" />}
                  {pronunciation.isRecording ? 'Đang nghe…' : 'Đọc thử'}
                </button>
              )}
            </div>

            <PronunciationResultBanner
              result={pronunciation.result}
              error={pronunciation.error}
              targetHanzi={current.hanzi}
              onRetry={pronunciation.startOrStopPractice}
              onClose={pronunciation.clearResult}
              testId="flashcard-pronunciation-result"
            />

            {flipped && (
              <div
                role="group"
                aria-label="Bạn nhớ từ này thế nào?"
                data-testid="srs-grade-row"
                className="glass-surface-strong grid grid-cols-4 overflow-hidden divide-x divide-border shrink-0 [&>button]:min-h-14"
              >
                {GRADES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    data-testid={g.testId}
                    data-grade={g.id}
                    onClick={() => gradeCard(g.id)}
                    aria-label={`${g.label}, ôn lại sau ${intervals[g.id]} (phím ${g.key})`}
                    className="relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 py-2 transition-colors hover:bg-surface-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                  >
                    <span className={`text-xs min-[360px]:text-sm font-semibold ${GRADE_TONE[g.id].text}`}>{g.label}</span>
                    <span className="text-[11px] text-ink-muted tabular-nums">{intervals[g.id]}</span>
                    <kbd className="absolute right-1.5 top-1 hidden text-[10px] text-ink-muted sm:block">{g.key}</kbd>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : null}
      </section>

      {/* ---------------- Sổ từ hay quên ---------------- */}
      <aside
        data-testid="student-mistake-notebook-panel"
        hidden={focusMode}
        className={`min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-(--ds-shadow-card) lg:col-span-2 xl:col-span-1 ${
          isSessionLocked ? 'hidden lg:block' : ''
        }`}
        aria-labelledby="mistake-notebook-title"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="mistake-notebook-title" className="text-[15px] font-semibold text-ink">
            Sổ từ hay quên
          </h2>
          <span data-testid="mistake-notebook-count" className="text-xs text-ink-muted tabular-nums">
            {mistakeList.length} từ
          </span>
        </div>
        {mistakeList.length === 0 ? (
          <p className="py-4 text-[13px] text-ink-muted">Từ bạn chấm “Quên” hoặc “Khó” sẽ hiện ở đây.</p>
        ) : (
          <ul className="-mx-1 max-h-[320px] space-y-0.5 overflow-y-auto px-1">
            {mistakeList.map((item) => (
              <li key={item.slideId}>
                <button
                  type="button"
                  data-testid={`mistake-word-${item.hanzi}`}
                  onClick={() => speakChinese(item.hanzi, speechRate)}
                  className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-2 cursor-pointer"
                >
                  <span lang="zh-CN" className="min-w-10 whitespace-nowrap rounded-md border border-border px-1.5 py-1 text-center font-hanzi text-base text-ink">
                    {item.hanzi}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-ink">
                      {item.pinyin} · {item.meaning}
                    </span>
                    <span className={`block text-xs ${item.rating === 'hard' ? 'text-gold' : 'text-danger'}`}>
                      {item.rating === 'hard' ? 'Hơi nhớ' : 'Chưa nhớ'}
                    </span>
                  </span>
                  <Volume2 className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-1.5 border-t border-border pt-3">
          {mistakeList.length > 0 && (
            <button
              type="button"
              onClick={() => chooseFilter('hard')}
              className="h-9 rounded-lg bg-primary text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
            >
              Ôn {mistakeList.length} từ hay quên
            </button>
          )}
          {onSwitchToHomework && (
            <button
              type="button"
              onClick={onSwitchToHomework}
              className="h-9 rounded-lg px-2 text-left text-[13px] text-ink hover:bg-surface-2 cursor-pointer"
            >
              Làm bài tập HSK
            </button>
          )}
          {onSwitchToWriting && (
            <button
              type="button"
              onClick={onSwitchToWriting}
              className="h-9 rounded-lg px-2 text-left text-[13px] text-ink hover:bg-surface-2 cursor-pointer"
            >
              Luyện viết chữ
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
