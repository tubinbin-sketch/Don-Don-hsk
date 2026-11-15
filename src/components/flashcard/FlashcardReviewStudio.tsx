import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brain,
  CheckCircle2,
  Clock3,
  Ear,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Lightbulb,
  Mic,
  RotateCcw,
  Shuffle,
  Sparkles,
  Tag,
  Target,
  Undo2,
  Volume2,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import {
  buildFlashcardMemoryTip,
  computeStackCardStyle,
  computeSwipeVisualState,
  FlashcardGrade,
  mapGradeToSwipeSpec,
  resolveSwipeRelease,
  SwipeDirection,
  SwipeGlowTone,
} from '../../utils/flashcardPhysics';
import {
  getDailyStudyProgress,
  previewSrsIntervals,
  SrsRating,
  SrsWordRecord,
} from '../../utils/hskStudyHelpers';
import { compactChineseSentence } from '../../utils/lessonInsights';
import { cancelChineseSpeech, speakChinese, subscribeSpeakingState } from '../../utils/speech';
import { GlassIcon } from '../ui/GlassIcon';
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
  direction: SwipeDirection;
}

interface FlyingCardGhost {
  id: number;
  slide: VocabSlide;
  wasFlipped: boolean;
  direction: SwipeDirection;
  stampLabel: string;
  glowTone: SwipeGlowTone;
  startX: number;
  startY: number;
  startRot: number;
}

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

  const [session, setSession] = useState<SessionState>(() =>
    startSession(counts.due > 0 ? 'due' : counts.new > 0 ? 'new' : 'random')
  );
  const [flipped, setFlipped] = useState(false);
  const [flipAnim, setFlipAnim] = useState<'to-back' | 'to-front' | null>(null);
  const flipTimerRef = useRef<number | null>(null);

  const [autoPlay, setAutoPlay] = useState(() => readBool(AUTOPLAY_KEY, true));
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

  // Drag & swipe state
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragTrackRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    moved: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
    moved: false,
  });

  // Flying-out ghost card & Undo history
  const [flyingCard, setFlyingCard] = useState<FlyingCardGhost | null>(null);
  const flyingTimerRef = useRef<number | null>(null);
  const [undoHistory, setUndoHistory] = useState<UndoSnapshot[]>([]);
  const [flyBackFrom, setFlyBackFrom] = useState<SwipeDirection | null>(null);
  const flyBackTimerRef = useRef<number | null>(null);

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

  // Build the up-to-3 visible stacked cards (Index 0, Index 1, Index 2)
  const visibleStack = useMemo(() => {
    const items: { queueIdx: number; stackIndex: number; slide: VocabSlide }[] = [];
    for (let offset = 0; offset < 3; offset++) {
      const qIdx = session.pos + offset;
      if (qIdx >= session.queue.length) break;
      const sId = session.queue[qIdx];
      const sl = slideById.get(sId);
      if (sl) {
        items.push({ queueIdx: qIdx, stackIndex: offset, slide: sl });
      }
    }
    return items;
  }, [session.pos, session.queue, slideById]);

  const swipeVisual = useMemo(
    () => computeSwipeVisualState(dragOffset.x, dragOffset.y),
    [dragOffset.x, dragOffset.y]
  );

  useEffect(() => {
    if (current) onCardChange?.(current.id);
    setFlipped(false);
    setFlipAnim(null);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, session.pos]);

  useEffect(
    () => () => {
      cancelChineseSpeech();
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
      if (flyingTimerRef.current) window.clearTimeout(flyingTimerRef.current);
      if (flyBackTimerRef.current) window.clearTimeout(flyBackTimerRef.current);
    },
    []
  );

  const speakWord = useCallback(() => {
    if (!current) return;
    speakChinese(current.hanzi, speechRate);
    setSpeaking('word');
  }, [current, speechRate]);

  const flip = useCallback(() => {
    if (!current) return;
    setFlipped((f) => {
      const next = !f;
      setFlipAnim(next ? 'to-back' : 'to-front');
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
      flipTimerRef.current = window.setTimeout(() => {
        setFlipAnim(null);
      }, 550);
      if (next && autoPlay) {
        speakChinese(current.hanzi, speechRate);
        setSpeaking('word');
      }
      return next;
    });
  }, [current, autoPlay, speechRate]);

  const toggleQuickHints = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setHints((h) => {
      const nextBoth = !(h.pinyin && h.pos);
      const n = { pinyin: nextBoth, pos: nextBoth };
      try {
        localStorage.setItem(HINT_KEY, JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });
  }, []);

  const commitSwipeOrGrade = useCallback(
    (
      g: Grade,
      opts?: {
        startX?: number;
        startY?: number;
        startRot?: number;
        overrideDirection?: SwipeDirection;
        overrideStamp?: string;
        overrideGlow?: SwipeGlowTone;
      }
    ) => {
      if (!current) return;
      const spec = mapGradeToSwipeSpec(g);
      const direction = opts?.overrideDirection || spec.direction;
      const stampLabel = opts?.overrideStamp || spec.stampLabel;
      const glowTone = opts?.overrideGlow || spec.glowTone;

      // Save undo snapshot before mutating session or rating
      const prevRecord = srsRecords[current.id];
      const wasLearned = Boolean(current.learned);
      setUndoHistory((prev) => [
        ...prev,
        {
          prevSession: session,
          slide: current,
          prevRecord,
          wasLearned,
          direction,
        },
      ]);

      // Trigger flying ghost card animation for 380ms while Index 1 springs to Index 0
      if (flyingTimerRef.current) window.clearTimeout(flyingTimerRef.current);
      setFlyingCard({
        id: Date.now(),
        slide: current,
        wasFlipped: flipped,
        direction,
        stampLabel,
        glowTone,
        startX: opts?.startX ?? 0,
        startY: opts?.startY ?? 0,
        startRot: opts?.startRot ?? 0,
      });
      flyingTimerRef.current = window.setTimeout(() => {
        setFlyingCard(null);
      }, 380);

      setFlyBackFrom(null);
      setDragOffset({ x: 0, y: 0 });
      setIsDragging(false);
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      onRate(current, g);
      cancelChineseSpeech();
      pronunciation.clearResult();
      setFlipped(false);
      setFlipAnim(null);
      // Linh vật phản hồi ngay mức nhớ vừa chấm: nhớ thì cổ vũ, quên thì động viên.
      setGradeMood(
        pickFlashcardMood(
          g === 'mastered' ? 'easy' : g === 'good' ? 'good' : g === 'hard' ? 'hard' : 'again'
        )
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
    [current, flipped, onRate, pronunciation, session, srsRecords]
  );

  const undoLastSwipe = useCallback(() => {
    if (undoHistory.length === 0) return;
    const last = undoHistory[undoHistory.length - 1];
    setUndoHistory((prev) => prev.slice(0, -1));
    if (flyingTimerRef.current) window.clearTimeout(flyingTimerRef.current);
    setFlyingCard(null);
    cancelChineseSpeech();
    pronunciation.clearResult();
    setFlipped(false);
    setFlipAnim(null);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);

    setSession(last.prevSession);
    onUndoRate?.(last.slide, last.prevRecord, last.wasLearned);

    if (flyBackTimerRef.current) window.clearTimeout(flyBackTimerRef.current);
    setFlyBackFrom(last.direction);
    flyBackTimerRef.current = window.setTimeout(() => {
      setFlyBackFrom(null);
    }, 390);
  }, [undoHistory, onUndoRate, pronunciation]);

  const chooseFilter = (filter: ReviewFilter) => {
    cancelChineseSpeech();
    setFlipped(false);
    setFlipAnim(null);
    setFlyingCard(null);
    setUndoHistory([]);
    setFlyBackFrom(null);
    setSession(startSession(filter));
  };

  // Pointer / Touch drag handlers for Tinder-style card physics
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="button"]')) return;

    const nowMs = performance.now();
    dragTrackRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: nowMs,
      vx: 0,
      vy: 0,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore synthetic events without pointer capture */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = dragTrackRef.current;
    if (track.pointerId !== e.pointerId) return;

    const dx = e.clientX - track.startX;
    const dy = e.clientY - track.startY;
    const nowMs = performance.now();
    const dt = Math.max(1, nowMs - track.lastTime);

    track.vx = (e.clientX - track.lastX) / dt;
    track.vy = (e.clientY - track.lastY) / dt;
    track.lastX = e.clientX;
    track.lastY = e.clientY;
    track.lastTime = nowMs;

    if (!track.moved && Math.hypot(dx, dy) >= 8) {
      track.moved = true;
      setIsDragging(true);
    }

    if (track.moved) {
      setDragOffset({ x: dx, y: dy });
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const track = dragTrackRef.current;
    if (track.pointerId !== e.pointerId) return;
    track.pointerId = null;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }

    if (cancelled) {
      setIsDragging(false);
      setDragOffset({ x: 0, y: 0 });
      return;
    }

    const dx = e.clientX - track.startX;
    const dy = e.clientY - track.startY;

    if (!track.moved || Math.hypot(dx, dy) < 8) {
      setIsDragging(false);
      setDragOffset({ x: 0, y: 0 });
      flip();
      return;
    }

    const outcome = resolveSwipeRelease(dx, dy, track.vx, track.vy);
    if (outcome.triggered && outcome.grade && outcome.direction) {
      const visual = computeSwipeVisualState(dx, dy);
      const fallbackSpec = mapGradeToSwipeSpec(outcome.grade);
      commitSwipeOrGrade(outcome.grade, {
        startX: dx,
        startY: dy,
        startRot: visual.rotateZ,
        overrideDirection: outcome.direction,
        overrideStamp: visual.stampLabel || fallbackSpec.stampLabel,
        overrideGlow: visual.glowTone || fallbackSpec.glowTone,
      });
    } else {
      // Elastic rubber-band spring back to center
      setIsDragging(false);
      setDragOffset({ x: 0, y: 0 });
    }
  };

  // Keyboard: Space flip, 1–4 or Arrow keys grade/swipe, Z undo, R replay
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
          undoLastSwipe();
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
        commitSwipeOrGrade(GRADES[Number(e.key) - 1].id);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitSwipeOrGrade('forgot');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitSwipeOrGrade('good');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        commitSwipeOrGrade('mastered');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        speakWord();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flip, commitSwipeOrGrade, speakWord, undoHistory.length, undoLastSwipe]);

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

  const getHanziSize = (hanzi: string) =>
    (hanzi.length || 1) >= 4
      ? 'text-[52px] sm:text-[80px]'
      : (hanzi.length || 1) === 3
      ? 'text-[64px] sm:text-[92px]'
      : 'text-[96px] sm:text-[124px]';

  const lastUndoItem = undoHistory.length > 0 ? undoHistory[undoHistory.length - 1] : null;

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

  return (
    <div
      data-testid="student-srs-flashcard-workspace"
      className="relative grid grid-cols-1 xl:grid-cols-12 gap-4 items-start"
    >
      {/* Linh vật nhảy ra cổ vũ ngay sau khi tự chấm thẻ, rồi tự biến mất. */}
      {gradeMood && (
        <span
          data-testid="flashcard-panda-feedback"
          className="pointer-events-none absolute -top-1 right-2 z-10 animate-pop-in"
        >
          <PandaMascot mood={gradeMood} animated className="h-16 w-16 sm:h-20 sm:w-20" />
        </span>
      )}
      <section
        ref={sessionColumnRef}
        data-testid="srs-session-column"
        data-session-locked={isSessionLocked ? 'true' : 'false'}
        style={isSessionLocked && lockedHeight ? { height: `${lockedHeight}px` } : undefined}
        className={`xl:col-span-8 space-y-4 ${isSessionLocked ? 'single-viewport-session' : ''}`}
        aria-label="Thẻ ôn tập"
      >
        {/* Focused Review Studio Header */}
        <div
          data-testid="flashcard-studio-header"
          className="rounded-2xl bg-surface border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-ink truncate">
                Phòng ôn tập Flashcard SRS
              </h2>
              <p className="text-xs text-ink-muted truncate">
                Lặp lại ngắt quãng · Bấm thẻ để lật hoặc dùng phím 1–4
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="flashcard-due-today-badge"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums ${
                counts.due > 0
                  ? 'bg-[var(--tint-amber)] text-[var(--tint-amber-ink)]'
                  : 'bg-[var(--tint-green)] text-[var(--tint-green-ink)]'
              }`}
            >
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cần ôn hôm nay: {counts.due} từ</span>
            </span>

            {session.queue.length > 0 && (
              <div className="inline-flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink tabular-nums">
                <span>
                  Tiến độ: {Math.min(session.pos + (finished ? 0 : 1), session.queue.length)}/{session.queue.length}
                </span>
                <span className="w-16 h-1.5 rounded-full bg-border overflow-hidden">
                  <span
                    data-testid="flashcard-session-progress-bar"
                    className="block h-full rounded-full bg-primary transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(((finished ? session.queue.length : session.pos) / Math.max(1, session.queue.length)) * 100)
                      )}%`,
                    }}
                  />
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Review mode filter */}
        <div
          role="radiogroup"
          aria-label="Chế độ ôn tập"
          className="chip-rail -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          data-testid="srs-filter-rail"
        >
          {FILTERS.map((f) => {
            const Icon = f.icon;
            const active = session.filter === f.id;
            const count = counts[f.id];
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`srs-filter-${f.id}`}
                onClick={() => chooseFilter(f.id)}
                className={`interactive-spring-pill inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary font-semibold text-on-primary shadow-[0_8px_20px_-12px_var(--token-primary)]'
                    : 'liquid-glass-bar font-medium text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="sm:hidden">{f.short}</span>
                <span className="hidden sm:inline">{f.label}</span>
                <span
                  className={`min-w-5 rounded-full px-1.5 text-xs tabular-nums ${
                    active ? 'bg-white/20' : 'bg-surface-2 text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {finished ? (
          summary.unique > 0 ? (
            <div className="rounded-3xl liquid-glass-card p-5 sm:p-6 space-y-5 animate-pop-in" data-testid="srs-session-summary">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <GlassIcon icon={CheckCircle2} tone="success" size="lg" />
                  <div>
                    <h2 className="text-lg font-semibold text-ink">Hoàn thành lượt ôn</h2>
                    <p className="text-sm text-ink-muted">{FILTERS.find((f) => f.id === session.filter)?.label}</p>
                  </div>
                </div>
                {lastUndoItem && (
                  <button
                    type="button"
                    data-testid="flashcard-undo-btn"
                    onClick={undoLastSwipe}
                    className="interactive-spring-pill inline-flex h-9 items-center gap-1.5 rounded-xl liquid-glass-bar px-3 text-xs font-semibold text-ink cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Hoàn tác ({lastUndoItem.slide.hanzi})
                  </button>
                )}
              </div>
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl liquid-glass-bar px-2 py-3">
                  <dt className="text-xs text-ink-subtle">Đã ôn</dt>
                  <dd className="text-2xl font-semibold text-ink tabular-nums" data-testid="srs-summary-reviewed">
                    {summary.unique}
                  </dd>
                  <dd className="text-xs text-ink-muted">từ</dd>
                </div>
                <div className="rounded-2xl liquid-glass-bar px-2 py-3">
                  <dt className="text-xs text-ink-subtle">Nhớ chính xác</dt>
                  <dd
                    className={`text-2xl font-semibold tabular-nums ${
                      summary.accuracy >= 80 ? 'text-success' : summary.accuracy >= 50 ? 'text-gold' : 'text-accent'
                    }`}
                    data-testid="srs-summary-accuracy"
                  >
                    {summary.accuracy}%
                  </dd>
                  <dd className="text-xs text-ink-muted">lần đầu</dd>
                </div>
                <div className="rounded-2xl liquid-glass-bar px-2 py-3">
                  <dt className="text-xs text-ink-subtle">Chuỗi ngày</dt>
                  <dd
                    className="inline-flex items-center gap-1 text-2xl font-semibold text-ink tabular-nums"
                    data-testid="srs-summary-streak"
                  >
                    <Flame className="h-5 w-5 text-gold" aria-hidden="true" />
                    {streakGain > 0 ? `+${streakGain}` : streakNow}
                  </dd>
                  <dd className="text-xs text-ink-muted">
                    {streakGain > 0 ? `nay ${streakNow} ngày` : 'đã tính hôm nay'}
                  </dd>
                </div>
              </dl>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                {GRADES.map((g) =>
                  summary.tally[g.id] ? (
                    <span
                      key={g.id}
                      className="srs-bar"
                      data-grade={g.id}
                      style={{ width: `${(summary.tally[g.id] / summary.unique) * 100}%` }}
                    />
                  ) : null
                )}
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                {GRADES.map((g) => (
                  <li key={g.id} className="inline-flex items-center gap-1.5">
                    <span className="srs-dot h-2 w-2 rounded-full" data-grade={g.id} />
                    {g.label}: <strong className="text-ink tabular-nums">{summary.tally[g.id]}</strong>
                  </li>
                ))}
              </ul>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="srs-review-forgotten-btn"
                  disabled={summary.toReview.length === 0}
                  onClick={() => setSession(startSession(session.filter, summary.toReview))}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Ôn lại các từ vừa quên{summary.toReview.length ? ` (${summary.toReview.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => chooseFilter(counts.due > 0 ? 'due' : 'random')}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl liquid-glass-bar px-4 text-sm font-semibold text-ink cursor-pointer"
                >
                  <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
                  {counts.due > 0 ? `Ôn tiếp ${counts.due} từ cần ôn` : 'Ôn ngẫu nhiên'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl liquid-glass-card p-6 text-center space-y-3" data-testid="srs-empty-filter">
              <GlassIcon icon={CheckCircle2} tone="success" size="lg" className="mx-auto" />
              <p className="text-base font-semibold text-ink">
                {session.filter === 'due'
                  ? 'Hôm nay không còn từ nào đến hạn ôn.'
                  : session.filter === 'hard'
                  ? 'Chưa có từ hay quên.'
                  : 'Đã học hết từ mới trong bài.'}
              </p>
              <p className="text-sm text-ink-muted">Chọn chế độ khác ở trên để tiếp tục.</p>
            </div>
          )
        ) : current ? (
          <>
            {/* Deck Top Bar: Progress + Counter + Compact Undo Button (Phím Z) */}
            <div className="flex items-center gap-3">
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
                role="progressbar"
                aria-label="Tiến độ lượt ôn"
                aria-valuemin={0}
                aria-valuemax={session.queue.length}
                aria-valuenow={session.pos}
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${(session.pos / session.queue.length) * 100}%` }}
                />
              </div>
              <span className="text-sm font-medium text-ink-muted tabular-nums" data-testid="srs-session-counter">
                {session.pos + 1}/{session.queue.length}
              </span>
              <button
                type="button"
                data-testid="flashcard-undo-btn"
                disabled={!lastUndoItem}
                onClick={undoLastSwipe}
                aria-label={
                  lastUndoItem
                    ? `Hoàn tác thẻ vừa vuốt ${lastUndoItem.slide.hanzi} (Phím Z)`
                    : 'Hoàn tác thẻ vừa vuốt (Phím Z)'
                }
                title="Hoàn tác thẻ vừa vuốt (Phím Z)"
                className="interactive-spring-pill inline-flex h-8 items-center gap-1.5 rounded-xl liquid-glass-bar px-2.5 text-xs font-medium text-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <Undo2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Hoàn tác{lastUndoItem ? ` (${lastUndoItem.slide.hanzi})` : ''}</span>
                <kbd className="hidden sm:inline rounded bg-surface-2 px-1 text-[10px] font-mono text-ink-subtle">
                  Z
                </kbd>
              </button>
            </div>

            {/* 3D Stacked Deck Stage (Index 0, Index 1, Index 2 + Flying Ghost Layer) */}
            <div className="flashcard-deck-stage" data-testid="flashcard-3d-deck-stage">
              <div className="relative grid">
                {visibleStack.map(({ queueIdx, stackIndex, slide }) => {
                  const isTop = stackIndex === 0;
                  const stackGeom = computeStackCardStyle(stackIndex, isTop ? 0 : swipeVisual.dragProgress);
                  const cardHanziSize = getHanziSize(slide.hanzi);
                  const cardIsShort = (slide.hanzi.length || 1) <= 2;
                  const cardRecord = srsRecords[slide.id];

                  // Top card transform includes live drag translation & natural tilt (rotateZ = deltaX * 0.06deg)
                  const topTransform =
                    isTop && (isDragging || dragOffset.x !== 0 || dragOffset.y !== 0)
                      ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${swipeVisual.rotateZ}deg)`
                      : stackGeom.transform;

                  return (
                    <div
                      key={`${slide.id}-${queueIdx}`}
                      data-testid={`flashcard-stack-card-${stackIndex}`}
                      data-stack-index={stackIndex}
                      data-dragging={isTop && isDragging ? 'true' : 'false'}
                      data-from={isTop && flyBackFrom ? flyBackFrom : undefined}
                      style={{
                        gridArea: '1 / 1',
                        zIndex: stackGeom.zIndex,
                        opacity: stackGeom.opacity,
                        transform: topTransform,
                        filter: stackGeom.blurPx > 0 ? `blur(${stackGeom.blurPx}px)` : undefined,
                        touchAction: isTop && !isSessionLocked ? 'pan-y pinch-zoom' : 'none',
                      }}
                      className={`flashcard-stack-slot ${
                        isTop && flyBackFrom ? 'flashcard-fly-back' : ''
                      } ${isTop ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
                      onPointerDown={isTop ? handlePointerDown : undefined}
                      onPointerMove={isTop ? handlePointerMove : undefined}
                      onPointerUp={isTop ? (e) => finishPointerDrag(e, false) : undefined}
                      onPointerCancel={isTop ? (e) => finishPointerDrag(e, true) : undefined}
                    >
                      <div
                        className="flashcard-3d"
                        data-flipped={isTop && flipped ? 'true' : 'false'}
                        data-flip-anim={isTop && flipAnim ? flipAnim : undefined}
                        data-glow={isTop && swipeVisual.glowTone ? swipeVisual.glowTone : undefined}
                      >
                        {/* Dynamic Tinder Stamp Overlay while dragging */}
                        {isTop && swipeVisual.direction && swipeVisual.glowTone && (
                          <div
                            data-testid="flashcard-stamp-overlay"
                            data-tone={swipeVisual.glowTone}
                            data-direction={swipeVisual.direction}
                            style={{ opacity: swipeVisual.stampOpacity }}
                            className="flashcard-stamp-badge"
                          >
                            {swipeVisual.direction === 'right' && <ArrowRight className="h-3.5 w-3.5" />}
                            {swipeVisual.direction === 'left' && <ArrowLeft className="h-3.5 w-3.5" />}
                            {swipeVisual.direction === 'up' && <ArrowUp className="h-3.5 w-3.5" />}
                            <span>{swipeVisual.stampLabel}</span>
                          </div>
                        )}

                        <div className="flashcard-3d-inner">
                          {/* Specular Glass Sheen sweeping across card during 45°–135° flip */}
                          <div
                            className="flashcard-specular-sheen"
                            data-testid={isTop ? 'flashcard-specular-sheen' : undefined}
                            aria-hidden="true"
                          />

                          {/* Front Face */}
                          <div
                            className="flashcard-face liquid-glass-card"
                            aria-hidden={isTop ? flipped : true}
                            data-testid={isTop ? 'flashcard-front' : `flashcard-stack-front-${stackIndex}`}
                          >
                            <div
                              className="flex w-full flex-col items-center justify-center gap-4 transition-opacity duration-200"
                              style={{
                                opacity: isTop ? 1 : Math.min(1, swipeVisual.dragProgress * 1.35),
                              }}
                            >
                              {/* Top Header inside Front Face: HSK Level Badge (Left) + Quick Hint Toggle (Right) */}
                              <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2 text-xs text-ink-subtle">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="glass-pill px-2.5 py-0.5 font-semibold text-primary"
                                    data-tone="primary"
                                    data-testid={isTop ? 'flashcard-hsk-badge' : undefined}
                                  >
                                    {slide.hskLevel}
                                  </span>
                                  {cardRecord && (
                                    <span className="hidden sm:inline text-ink-muted">
                                      {cardRecord.intervalLabel}
                                    </span>
                                  )}
                                </div>
                                {isTop && (
                                  <button
                                    type="button"
                                    data-testid="flashcard-card-quick-hint-btn"
                                    aria-pressed={hints.pinyin || hints.pos}
                                    onClick={toggleQuickHints}
                                    className="interactive-spring-pill inline-flex h-7 items-center gap-1 rounded-full liquid-glass-bar px-2.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                                  >
                                    {hints.pinyin || hints.pos ? (
                                      <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                    ) : (
                                      <EyeOff className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                                    )}
                                    <span>Gợi ý</span>
                                  </button>
                                )}
                              </div>

                              {/* Center Hanzi on MiZiGe (米字格) Backdrop */}
                              <div className="relative grid place-items-center">
                                <div
                                  data-card-glyph="true"
                                  className={`relative grid place-items-center rounded-[28px] px-5 py-5 ${
                                    cardIsShort
                                      ? 'min-w-[180px] sm:min-w-[220px] aspect-square max-h-[240px]'
                                      : 'min-h-[150px] sm:min-h-[190px]'
                                  }`}
                                >
                                  <MiZiGeBackdrop className="text-primary/25" frame={false} lineWidth={0.7} />
                                  <span
                                    lang="zh-CN"
                                    className={`relative whitespace-nowrap font-hanzi leading-none text-ink ${cardHanziSize}`}
                                    data-testid={isTop ? 'flashcard-front-hanzi' : undefined}
                                  >
                                    {slide.hanzi}
                                  </span>
                                </div>
                              </div>

                              {/* Bottom Hint / Swipe Prompt on Front Face */}
                              <div data-card-hint="true" className="min-h-12 space-y-1 text-center">
                                {isTop && hints.pinyin && (
                                  <PinyinText pinyin={slide.pinyin} toneColors className="text-lg font-semibold" />
                                )}
                                {isTop && hints.pos && slide.partOfSpeech && (
                                  <span className="glass-pill px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                                    {slide.partOfSpeech}
                                  </span>
                                )}
                                {(!isTop || (!hints.pinyin && !hints.pos)) && (
                                  <p className="text-xs sm:text-sm text-ink-subtle">
                                    Chạm để lật 3D · Vuốt trái <span className="text-accent font-medium">Ôn lại</span> · Vuốt phải <span className="text-success font-medium">Đã nhớ</span> · Vuốt lên <span className="text-gold font-medium">Thuộc lòng</span>
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Back Face */}
                          {isTop && (
                            <div
                              className="flashcard-face flashcard-back liquid-glass-card"
                              aria-hidden={!flipped}
                              data-testid="flashcard-back"
                            >
                              <div className="w-full space-y-2.5 text-center">
                                <div className="flex items-center justify-center gap-3">
                                  <span lang="zh-CN" className="font-hanzi text-5xl sm:text-6xl text-ink">
                                    {current.hanzi}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      speakWord();
                                    }}
                                    aria-label={`Nghe ${current.hanzi} (phím R)`}
                                    tabIndex={flipped ? 0 : -1}
                                    className="relative grid h-11 w-11 place-items-center rounded-full cursor-pointer"
                                    data-testid="flashcard-speak-btn"
                                  >
                                    <GlassIcon
                                      icon={speaking === 'word' ? Ear : Volume2}
                                      tone={speaking === 'word' ? 'solid' : 'primary'}
                                      size="lg"
                                      className="!rounded-full"
                                    />
                                    {speaking === 'word' && (
                                      <EqualizerBars className="absolute -bottom-1 h-2.5 text-primary" />
                                    )}
                                  </button>
                                </div>

                                <PinyinText
                                  pinyin={current.pinyin}
                                  toneColors
                                  className="block text-2xl font-semibold"
                                  testId="flashcard-back-pinyin"
                                />

                                <div className="flex flex-wrap items-center justify-center gap-1.5">
                                  {current.hanViet && (
                                    <span className="glass-pill px-2.5 py-0.5">
                                      <span className="text-[11px] text-ink-subtle">Hán Việt</span>
                                      <span className="text-sm font-semibold uppercase tracking-wide text-gold">
                                        {current.hanViet}
                                      </span>
                                    </span>
                                  )}
                                  {current.partOfSpeech && (
                                    <span className="glass-pill px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                                      <Tag className="h-3 w-3" aria-hidden="true" />
                                      {current.partOfSpeech}
                                    </span>
                                  )}
                                </div>

                                <p className="text-xl font-semibold text-ink" data-testid="flashcard-back-meaning">
                                  {current.meaning}
                                </p>

                                {current.exampleHanzi && (
                                  <div className="mx-auto max-w-lg rounded-2xl bg-surface-2/60 px-3.5 py-2.5 text-left">
                                    <div className="flex items-start gap-2">
                                      <p lang="zh-CN" className="flex-1 font-hanzi text-base sm:text-lg text-ink leading-snug">
                                        <HighlightedExample text={current.exampleHanzi} word={current.hanzi} />
                                      </p>
                                      <button
                                        type="button"
                                        tabIndex={flipped ? 0 : -1}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          speakChinese(compactChineseSentence(current.exampleHanzi), speechRate);
                                          setSpeaking('example');
                                        }}
                                        aria-label="Nghe câu ví dụ"
                                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-primary hover:bg-surface cursor-pointer ${
                                          speaking === 'example' ? 'audio-wave' : ''
                                        }`}
                                      >
                                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                                      </button>
                                    </div>
                                    <p className="text-xs sm:text-sm text-primary">{current.examplePinyin}</p>
                                    <p className="text-xs sm:text-sm text-ink-muted">{current.exampleMeaning}</p>
                                  </div>
                                )}

                                {/* Quick Memory Tip (Mẹo nhớ nhanh) */}
                                {memoryTip && (
                                  <div
                                    data-testid="flashcard-memory-tip"
                                    className="mx-auto flex max-w-lg items-start gap-2 rounded-2xl border border-gold/25 bg-gold/10 px-3.5 py-2 text-left text-xs text-ink"
                                  >
                                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                                    <div>
                                      <span className="font-semibold text-gold">Mẹo nhớ nhanh: </span>
                                      <span className="text-ink-muted">{memoryTip}</span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Flying-Out Ghost Card Layer (animates out at 60fps while Index 1 springs to Index 0) */}
                {flyingCard && (
                  <div
                    key={flyingCard.id}
                    data-testid="flashcard-flying-ghost"
                    data-dir={flyingCard.direction}
                    style={
                      {
                        gridArea: '1 / 1',
                        zIndex: 40,
                        pointerEvents: 'none',
                        '--fly-start-x': `${flyingCard.startX}px`,
                        '--fly-start-y': `${flyingCard.startY}px`,
                        '--fly-start-rot': `${flyingCard.startRot}deg`,
                      } as React.CSSProperties
                    }
                    className="flashcard-flying-out"
                  >
                    <div
                      className="flashcard-3d"
                      data-flipped={flyingCard.wasFlipped ? 'true' : 'false'}
                      data-glow={flyingCard.glowTone}
                    >
                      <div
                        data-testid="flashcard-flying-stamp"
                        data-tone={flyingCard.glowTone}
                        className="flashcard-stamp-badge"
                        style={{ opacity: 1 }}
                      >
                        {flyingCard.direction === 'right' && <ArrowRight className="h-3.5 w-3.5" />}
                        {flyingCard.direction === 'left' && <ArrowLeft className="h-3.5 w-3.5" />}
                        {flyingCard.direction === 'up' && <ArrowUp className="h-3.5 w-3.5" />}
                        <span>{flyingCard.stampLabel}</span>
                      </div>
                      <div className="flashcard-3d-inner">
                        <div className="flashcard-face liquid-glass-card">
                          <span
                            lang="zh-CN"
                            className={`font-hanzi leading-none text-ink ${getHanziSize(flyingCard.slide.hanzi)}`}
                          >
                            {flyingCard.slide.hanzi}
                          </span>
                          <p className="text-sm text-ink-muted">{flyingCard.slide.meaning}</p>
                        </div>
                        <div className="flashcard-face flashcard-back liquid-glass-card">
                          <span lang="zh-CN" className="font-hanzi text-5xl text-ink">
                            {flyingCard.slide.hanzi}
                          </span>
                          <p className="text-lg font-semibold text-primary">{flyingCard.slide.pinyin}</p>
                          <p className="text-base font-semibold text-ink">{flyingCard.slide.meaning}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Card tools */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="flashcard-flip-toggle-btn"
                aria-pressed={flipped}
                onClick={flip}
                className="interactive-spring-pill inline-flex h-11 flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {flipped ? 'Xem mặt trước' : 'Lật thẻ 3D'}
                <kbd className="hidden sm:inline rounded bg-white/20 px-1.5 text-[11px] font-mono">Space</kbd>
              </button>
              {!flipped && (
                <>
                  <button
                    type="button"
                    aria-pressed={hints.pinyin}
                    data-testid="flashcard-hint-pinyin"
                    onClick={() =>
                      setHints((h) => {
                        const n = { ...h, pinyin: !h.pinyin };
                        try {
                          localStorage.setItem(HINT_KEY, JSON.stringify(n));
                        } catch {
                          /* ignore */
                        }
                        return n;
                      })
                    }
                    className="interactive-spring-pill inline-flex h-11 items-center gap-1.5 rounded-2xl liquid-glass-bar px-3 text-sm font-medium text-ink cursor-pointer"
                  >
                    {hints.pinyin ? (
                      <Eye className="h-4 w-4 text-primary" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-ink-muted" />
                    )}
                    Pinyin
                  </button>
                  <button
                    type="button"
                    aria-pressed={hints.pos}
                    data-testid="flashcard-hint-pos"
                    onClick={() =>
                      setHints((h) => {
                        const n = { ...h, pos: !h.pos };
                        try {
                          localStorage.setItem(HINT_KEY, JSON.stringify(n));
                        } catch {
                          /* ignore */
                        }
                        return n;
                      })
                    }
                    className="interactive-spring-pill inline-flex h-11 items-center gap-1.5 rounded-2xl liquid-glass-bar px-3 text-sm font-medium text-ink cursor-pointer"
                  >
                    {hints.pos ? (
                      <Eye className="h-4 w-4 text-primary" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-ink-muted" />
                    )}
                    Từ loại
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
                  className="interactive-spring-pill inline-flex h-11 items-center gap-1.5 rounded-2xl liquid-glass-bar px-3 text-sm font-medium text-ink cursor-pointer"
                >
                  {pronunciation.isRecording ? (
                    <EqualizerBars className="h-4 text-accent" />
                  ) : (
                    <Mic className="h-4 w-4 text-primary" />
                  )}
                  {pronunciation.isRecording ? 'Đang nghe…' : 'Đọc thử'}
                </button>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={autoPlay}
                data-testid="flashcard-autoplay-switch"
                onClick={() =>
                  setAutoPlay((v) => {
                    writeBool(AUTOPLAY_KEY, !v);
                    return !v;
                  })
                }
                className="ml-auto inline-flex h-11 items-center gap-2 rounded-2xl px-2 text-sm text-ink-muted hover:text-ink cursor-pointer"
              >
                <span
                  className={`relative h-6 w-10 rounded-full transition-colors ${
                    autoPlay ? 'bg-primary' : 'bg-surface-2 ring-1 ring-border-strong'
                  }`}
                >
                  <span
                    className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      autoPlay ? 'translate-x-[18px]' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                Tự phát âm khi lật
              </button>
            </div>

            <PronunciationResultBanner
              result={pronunciation.result}
              error={pronunciation.error}
              targetHanzi={current.hanzi}
              onRetry={pronunciation.startOrStopPractice}
              onClose={pronunciation.clearResult}
              testId="flashcard-pronunciation-result"
            />

            {/* 4 SRS Grade Buttons (Synchronized with Swipe Physics & Keyboard Shortcuts 1–4 / ← → ↑) */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 animate-rise-in"
              role="group"
              aria-label="Bạn nhớ từ này thế nào?"
              data-testid="srs-grade-row"
            >
              {GRADES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  data-testid={g.testId}
                  data-grade={g.id}
                  onClick={() => commitSwipeOrGrade(g.id)}
                  className="srs-grade-btn"
                  aria-label={`${g.label}, ôn lại sau ${intervals[g.id]} (phím ${g.key})`}
                >
                  <span className="text-base font-semibold">{g.label}</span>
                  <span className="text-xs opacity-85 tabular-nums">{intervals[g.id]}</span>
                  <kbd className="absolute right-2 top-2 hidden sm:block text-[10px] font-mono opacity-60">
                    {g.key} · {g.arrowHint}
                  </kbd>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </section>

      {/* Mistake notebook */}
      <aside
        data-testid="student-mistake-notebook-panel"
        className={`xl:col-span-4 rounded-3xl liquid-glass-card p-5 space-y-4 ${
          isSessionLocked ? 'hidden lg:block' : ''
        }`}
        aria-labelledby="mistake-notebook-title"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <GlassIcon icon={Brain} tone="accent" size="sm" />
            <div>
              <h2 id="mistake-notebook-title" className="text-base font-semibold text-ink">
                Sổ từ hay quên <span className="font-hanzi text-ink-subtle font-normal">错题本</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">Từ bạn chấm “Quên” hoặc “Khó” sẽ nằm ở đây.</p>
            </div>
          </div>
          <span
            data-testid="mistake-notebook-count"
            className="shrink-0 px-2 py-0.5 rounded-md bg-accent-soft text-accent text-xs font-medium tabular-nums"
          >
            {mistakeList.length} từ
          </span>
        </div>
        <div className="space-y-1.5 max-h-[320px] overflow-y-auto -mx-1 px-1">
          {mistakeList.length === 0 ? (
            <div className="py-8 text-center text-sm text-ink-muted">Chưa có từ nào. Cứ tiếp tục ôn nhé!</div>
          ) : (
            mistakeList.map((item) => (
              <button
                key={item.slideId}
                type="button"
                data-testid={`mistake-word-${item.hanzi}`}
                onClick={() => speakChinese(item.hanzi, speechRate)}
                className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-surface-2 text-left transition-colors cursor-pointer"
              >
                <span className="mizige-tile min-w-11 h-11 px-2 font-hanzi text-lg text-ink whitespace-nowrap">
                  {item.hanzi}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink truncate">
                    {item.pinyin} · {item.meaning}
                  </span>
                  <span className={`block text-xs ${item.rating === 'hard' ? 'text-gold' : 'text-accent'}`}>
                    {item.rating === 'hard' ? 'Hơi nhớ — ôn củng cố' : 'Chưa nhớ — ôn ngay'}
                  </span>
                </span>
                <Volume2 className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              </button>
            ))
          )}
        </div>
        <div className="pt-3 border-t border-border flex flex-col gap-2">
          {mistakeList.length > 0 && (
            <button
              type="button"
              onClick={() => chooseFilter('hard')}
              className="h-10 rounded-xl bg-accent-soft text-accent text-sm font-semibold cursor-pointer"
            >
              Ôn ngay {mistakeList.length} từ hay quên
            </button>
          )}
          {onSwitchToHomework && (
            <button
              type="button"
              onClick={onSwitchToHomework}
              className="h-10 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold cursor-pointer transition-colors"
            >
              Làm bài tập HSK
            </button>
          )}
          {onSwitchToWriting && (
            <button
              type="button"
              onClick={onSwitchToWriting}
              className="h-10 rounded-xl border border-border-strong bg-surface hover:bg-surface-2 text-ink text-sm font-medium cursor-pointer transition-colors"
            >
              Luyện viết chữ
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
