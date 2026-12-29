import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Brain,
  Check,
  ChevronRight,
  Lightbulb,
  PenLine,
  Play,
  Printer,
  RotateCcw,
  Route,
  Undo2,
} from 'lucide-react';
import type { StrokeData } from '../../data/chineseData';
import { alignPinyinToChars, getCharacterInsight, STRUCTURE_LABELS } from '../../utils/lessonInsights';
import { getPinyinSyllableArrayForHanzi } from '../../utils/polyphonicTts';
import { tonePlaybackText } from '../../utils/tonePlayback';
import { strokeLabelPositions } from '../../utils/strokeLabels';
import { checkStroke } from '../../utils/strokeMatcher';
import { playGentleChime, speakChinese } from '../../utils/speech';
import {
  loadWritingProgress,
  nextUnpracticedIndex,
  recordCharWritingPractice,
  WRITING_PROGRESS_EVENT,
  WritingWordProgress,
} from '../../utils/storageService';

export type WritingMode = 'demo' | 'trace' | 'memory';

export interface StrokeWritingStudioHandle {
  /** Play the stroke-order demo and bring the panel into view (shortcut W). */
  openAndPlay: () => void;
}

type Pt = number[];
type Feedback = { tone: 'success' | 'error' | 'info'; text: string } | null;

const MODES: { id: WritingMode; label: string; short: string; icon: typeof Play; testId: string; hint: string }[] = [
  { id: 'demo', label: 'Xem nét mẫu', short: 'Nét mẫu', icon: Play, testId: 'writing-mode-demo', hint: 'Xem từng nét theo đúng thứ tự, có số thứ tự nét.' },
  { id: 'trace', label: 'Tập tô', short: 'Tập tô', icon: Route, testId: 'writing-mode-trace', hint: 'Tô theo nét mờ, nét tiếp theo được gợi ý.' },
  { id: 'memory', label: 'Viết tự do', short: 'Tự viết', icon: Brain, testId: 'writing-mode-memory', hint: 'Ẩn nét mẫu — viết lại từ trí nhớ.' },
];

const OUTLINE_TRANSFORM = 'scale(0.09765625, -0.09765625) translate(0, -900)';

function pointsToPath(points: Pt[]): string {
  if (points.length === 0) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
}

function pointAlong(points: Pt[] | undefined, percent: number): Pt | null {
  if (!points || points.length === 0) return null;
  if (points.length === 1 || percent <= 0) return points[0];
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    segs.push(d);
    total += d;
  }
  let target = (Math.min(100, percent) / 100) * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const t = segs[i] === 0 ? 0 : Math.min(1, target / segs[i]);
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
    }
    target -= segs[i];
  }
  return points[points.length - 1];
}

export const StrokeWritingStudio = forwardRef<
  StrokeWritingStudioHandle,
  {
    word: string;
    pinyin?: string;
    characters: StrokeData[];
    activeIndex: number;
    onActiveIndexChange: (index: number) => void;
    strokeSpeedMs: number;
    speedControl?: React.ReactNode;
    speechRate: number;
    strokeRequest: { pending: (char: string) => boolean; retry: (char: string) => void };
    onOpenWorksheet?: () => void;
    onWordPracticed?: (word: string) => void;
  }
>(function StrokeWritingStudio(
  { word, pinyin, characters, activeIndex, onActiveIndexChange, strokeSpeedMs, speedControl, speechRate, strokeRequest, onOpenWorksheet, onWordPracticed },
  ref
) {
  const uid = useId().replace(/:/g, '');
  const panelRef = useRef<HTMLElement>(null);
  const modeChooser = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const safeIndex = Math.min(activeIndex, Math.max(0, characters.length - 1));
  const char = characters[safeIndex];
  const playback = useMemo(() => {
    // Stroke data may be cached from another word with a different reading.
    const readings = alignPinyinToChars(pinyin || '', characters.length) ?? getPinyinSyllableArrayForHanzi(word);
    return characters.map((c, idx) => tonePlaybackText(word, c.char, readings[idx] || c.pinyin));
  }, [word, pinyin, characters]);

  const [mode, setMode] = useState<WritingMode>('demo');
  const [animIndex, setAnimIndex] = useState(1);
  const [subProgress, setSubProgress] = useState(100);
  const [isAnimating, setIsAnimating] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const [accuracies, setAccuracies] = useState<number[]>([]);
  const [currentStroke, setCurrentStroke] = useState<Pt[]>([]);
  const drawingRef = useRef<{ pointerId: number; points: Pt[] } | null>(null);
  const [missesOnStroke, setMissesOnStroke] = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [hintIdx, setHintIdx] = useState<number | null>(null);
  const hintTimer = useRef<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [lastCompletedStrokeIdx, setLastCompletedStrokeIdx] = useState<number | null>(null);
  const [progress, setProgress] = useState<Record<string, WritingWordProgress>>(() => loadWritingProgress());

  const outlines = char?.hanziWriterStrokes && char.hanziWriterStrokes.length > 0 ? char.hanziWriterStrokes : null;
  const medians = char?.strokePoints || [];
  const labels = useMemo(() => strokeLabelPositions(medians), [medians]);
  const total = Math.max(1, outlines?.length || char?.strokeCount || char?.strokes.length || 1);
  const ready = Boolean(char && (outlines || !strokeRequest.pending(char.char))) &&
    medians.length === total && medians.every(points => points.length >= 2);
  const isComplete = ready && mode !== 'demo' && doneCount >= total;
  const info = useMemo(() => (char ? getCharacterInsight(char) : null), [char]);
  const wordChars = useMemo(() => characters.map((c) => c.char), [characters]);
  const wordProgress = progress[word];

  useEffect(() => {
    const sync = () => setProgress(loadWritingProgress());
    window.addEventListener(WRITING_PROGRESS_EVENT, sync);
    return () => window.removeEventListener(WRITING_PROGRESS_EVENT, sync);
  }, []);

  const resetPractice = useCallback(() => {
    setDoneCount(0);
    setAccuracies([]);
    setCurrentStroke([]);
    drawingRef.current = null;
    setMissesOnStroke(0);
    setTotalMistakes(0);
    setHintIdx(null);
    setLastCompletedStrokeIdx(null);
    setFeedback(null);
  }, []);

  /** Hoàn tác đúng 1 nét vừa viết xong (không xóa cả bài như "Xóa viết lại"). */
  const undoStroke = useCallback(() => {
    if (mode === 'demo' || !doneCount || isComplete) return;
    const prevDone = doneCount - 1;
    setDoneCount(prevDone);
    setAccuracies((prev) => prev.slice(0, -1));
    setCurrentStroke([]);
    drawingRef.current = null;
    setMissesOnStroke(0);
    setHintIdx(null);
    setLastCompletedStrokeIdx(null);
    setFeedback({ tone: 'info', text: `Đã hoàn tác nét ${doneCount}. Viết lại nét ${doneCount}/${total}.` });
  }, [mode, doneCount, total, isComplete]);

  // New word or new character: back to the demo.
  useEffect(() => {
    resetPractice();
    setMode('demo');
    setIsAnimating(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [word, safeIndex, char?.char, resetPractice]);

  useEffect(() => () => {
    if (hintTimer.current) window.clearTimeout(hintTimer.current);
  }, []);

  // Stroke-by-stroke demo animation.
  useEffect(() => {
    if (!ready || mode !== 'demo' || !isAnimating) {
      setAnimIndex(total);
      setSubProgress(100);
      return;
    }
    let step = 1;
    let stepStart = performance.now();
    setAnimIndex(1);
    setSubProgress(0);
    const id = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - stepStart;
      const drawMs = Math.max(200, strokeSpeedMs * 0.78);
      const eased = 1 - Math.pow(1 - Math.min(1, elapsed / drawMs), 2.4);
      setSubProgress(Math.round(eased * 100));
      if (elapsed >= strokeSpeedMs) {
        if (step < total) {
          step += 1;
          stepStart = now;
          setAnimIndex(step);
          setSubProgress(0);
        } else {
          setSubProgress(100);
          setIsAnimating(false);
          window.clearInterval(id);
        }
      }
    }, 38);
    return () => window.clearInterval(id);
  }, [ready, mode, isAnimating, strokeSpeedMs, total, char?.char]);

  const switchMode = (next: WritingMode) => {
    resetPractice();
    setMode(next);
    if (next === 'demo') {
      setIsAnimating(true);
      if (char) speakChinese(playback[safeIndex], speechRate);
    } else {
      setIsAnimating(false);
      setFeedback({
        tone: 'info',
        text: next === 'trace' ? `Tô nét 1/${total} — bắt đầu từ chấm đỏ.` : `Viết chữ ${char?.char} từ trí nhớ, nét 1/${total}.`,
      });
    }
  };

  const activeModeIndex = Math.max(0, MODES.findIndex((m) => m.id === mode));
  const selectMode = (next: WritingMode) => {
    switchMode(next);
    // Only reposition after an explicit mode choice, never during a pen stroke.
    requestAnimationFrame(() => {
      const chooser = modeChooser.current;
      const end = actions.current;
      if (!chooser || !end) return;
      const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0;
      if (end.getBoundingClientRect().bottom > window.innerHeight - padding) {
        chooser.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
  };

  const navigateModes = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? MODES.length - 1
      : (activeModeIndex + delta + MODES.length) % MODES.length;
    modeChooser.current?.querySelectorAll('button')[index]?.focus({ preventScroll: true });
    if (index !== activeModeIndex) selectMode(MODES[index].id);
  };

  useImperativeHandle(ref, () => ({
    openAndPlay: () => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      panelRef.current?.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'nearest' });
      panelRef.current?.focus({ preventScroll: true });
      switchMode('demo');
    },
  }));

  const flashHint = () => {
    if (mode === 'demo') {
      switchMode('trace');
    }
    const idx = Math.min(mode === 'demo' ? 0 : doneCount, total - 1);
    if (hintTimer.current) window.clearTimeout(hintTimer.current);
    setHintIdx(idx);
    hintTimer.current = window.setTimeout(() => setHintIdx(null), 1600);
  };

  /* ---------------------------- drawing input ---------------------------- */

  const toBoxPoint = (e: React.PointerEvent): Pt | null => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return [Math.round(Math.max(0, Math.min(100, x)) * 10) / 10, Math.round(Math.max(0, Math.min(100, y)) * 10) / 10];
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!char || isComplete || drawingRef.current || !e.isPrimary || e.button !== 0) return;
    if (mode === 'demo') {
      // Drawing on the demo starts tracing right away.
      resetPractice();
      setMode('trace');
      setIsAnimating(false);
    }
    const pt = toBoxPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = { pointerId: e.pointerId, points: [pt] };
    setCurrentStroke([pt]);
  };

  // Keep the last points even if React batches a quick pen move with pointerup.
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const stroke = drawingRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    const pt = toBoxPoint(e);
    if (!pt) return;
    const last = stroke.points[stroke.points.length - 1];
    if (Math.hypot(last[0] - pt[0], last[1] - pt[1]) < 0.8) return;
    stroke.points = [...stroke.points, pt];
    setCurrentStroke(stroke.points);
  };

  const cancelStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawingRef.current?.pointerId !== e.pointerId) return;
    drawingRef.current = null;
    setCurrentStroke([]);
  };

  const finishStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    const stroke = drawingRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    onPointerMove(e);
    const drawn = stroke.points;
    cancelStroke(e);
    if (!char) return;

    const expected = doneCount;
    const result = checkStroke(drawn, medians, expected);
    const n = expected + 1;

    if (result.status === 'too-short') {
      setFeedback({ tone: 'info', text: `Kéo bút thêm một chút để viết nét ${n}.` });
      return;
    }

    if (result.status === 'correct') {
      const nextDone = expected + 1;
      const nextAcc = [...accuracies, result.accuracy];
      setDoneCount(nextDone);
      setLastCompletedStrokeIdx(expected);
      setAccuracies(nextAcc);
      setMissesOnStroke(0);
      setHintIdx(null);
      if (nextDone >= total) {
        const avg = Math.round(nextAcc.reduce((a, b) => a + b, 0) / nextAcc.length);
        const saved = recordCharWritingPractice(word, char.char, wordChars, avg, mode === 'memory' ? 'memory' : 'trace');
        playGentleChime(783.99, 0.2);
        setFeedback({
          tone: 'success',
          text: `Hoàn thành ${char.char} · Khớp nét ${avg}%${totalMistakes ? ` · ${totalMistakes} lần sửa` : ''}`,
        });
        if (saved.justCompleted) onWordPracticed?.(word);
      } else {
        playGentleChime(659.25, 0.12);
        setFeedback({ tone: 'success', text: `Nét ${n} đúng thứ tự (${result.accuracy}%). Tiếp: nét ${n + 1}/${total}.` });
      }
      return;
    }

    const misses = missesOnStroke + 1;
    setMissesOnStroke(misses);
    setTotalMistakes((t) => t + 1);
    setShakeKey((k) => k + 1);
    if (result.status === 'wrong-order' && result.matchedIndex !== null) {
      setFeedback({
        tone: 'error',
        text: `Sai thứ tự: bạn vừa viết nét ${result.matchedIndex + 1}. Cần viết nét ${n} trước.`,
      });
    } else if (result.status === 'reversed') {
      setFeedback({ tone: 'error', text: `Nét ${n} bị ngược chiều bút. Viết lại từ điểm bắt đầu.` });
    } else {
      setFeedback({ tone: 'error', text: `Chưa khớp nét ${n}. ${mode === 'trace' ? 'Tô theo nét được tô sáng.' : 'Thử lại, hoặc bấm Gợi ý 1 nét.'}` });
    }
    // Tracing: after two misses on the same stroke, show it briefly.
    if (mode === 'trace' && misses >= 2) {
      if (hintTimer.current) window.clearTimeout(hintTimer.current);
      setHintIdx(expected);
      hintTimer.current = window.setTimeout(() => setHintIdx(null), 1600);
    }
  };

  if (!char || !info) return null;
  if (!ready) {
    const pending = strokeRequest.pending(char.char);
    return (
      <section data-testid="inline-stroke-panel" className="py-6 space-y-3 text-center text-ink">
        <span lang="zh-Hans" className="font-hanzi text-5xl">{char.char}</span>
        <p role="status" className="text-sm">{pending ? 'Đang tải mẫu nét…' : 'Chưa tải được mẫu viết cho chữ này.'}</p>
        {!pending && (
          <button type="button" onClick={() => strokeRequest.retry(char.char)}
            className="min-h-11 rounded-xl bg-primary text-on-primary px-4 font-semibold cursor-pointer">
            Thử lại
          </button>
        )}
        {characters.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Chọn chữ để luyện">
            {characters.map((item, index) => (
              <button type="button" key={index} lang="zh-Hans" aria-pressed={index === safeIndex}
                className="min-h-11 min-w-11 rounded-xl border border-border font-hanzi text-xl aria-pressed:text-primary-text aria-pressed:bg-primary-soft"
                onClick={() => onActiveIndexChange(index)}>{item.char}</button>
            ))}
          </div>
        )}
      </section>
    );
  }

  /* ------------------------------ rendering ------------------------------ */

  const showAnimatedUpTo = mode === 'demo' ? animIndex : 0;
  const nextIdx = mode === 'demo' ? -1 : doneCount;
  const strokeState = (idx: number): 'done' | 'current' | 'next' | 'hint' | 'ghost' | 'hidden' => {
    if (mode === 'demo') {
      if (idx < showAnimatedUpTo - 1) return 'done';
      if (idx === showAnimatedUpTo - 1) return isAnimating ? 'current' : 'done';
      return 'ghost';
    }
    if (idx < doneCount) return 'done';
    if (idx === hintIdx) return 'hint';
    if (mode === 'memory') return 'hidden';
    return idx === nextIdx ? 'next' : 'ghost';
  };
  const fillFor = (state: ReturnType<typeof strokeState>): string | undefined => {
    switch (state) {
      case 'done':
        return 'var(--token-ink)';
      case 'next':
        return 'color-mix(in oklab, var(--token-primary) 38%, transparent)';
      case 'hint':
        return 'var(--token-primary)';
      case 'ghost':
        return 'color-mix(in oklab, var(--token-ink) 13%, transparent)';
      default:
        return undefined;
    }
  };

  const numbersToShow: number[] =
    mode === 'demo'
      ? Array.from({ length: Math.min(showAnimatedUpTo, total) }, (_, i) => i)
      : mode === 'trace' && !isComplete
      ? [nextIdx]
      : hintIdx !== null
      ? [hintIdx]
      : [];

  const brushTip =
    mode === 'demo' && isAnimating ? pointAlong(medians[animIndex - 1], subProgress) : null;
  const practicedChars = wordProgress?.chars || {};
  const wordDone = Boolean(wordProgress?.completedAt);
  const counter = mode === 'demo' ? Math.min(animIndex, total) : Math.min(doneCount, total);
  const nextCharIndex = isComplete ? nextUnpracticedIndex(wordChars, safeIndex, wordProgress) : null;

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={`${uid}-title`}
      style={{ '--stagger-idx': 1 } as React.CSSProperties}
      className="stagger-spring-item lg:col-span-5 rounded-3xl liquid-glass-card p-4 sm:p-5 flex flex-col gap-3 outline-none"
      data-testid="inline-stroke-panel"
    >
      <div className={speedControl ? 'writing-options' : 'flex items-start justify-between gap-2'}>
        {speedControl}
        <div className={speedControl ? 'sr-only' : 'min-w-0'}>
          <h2 id={`${uid}-title`} className="text-base font-semibold text-ink">
            Luyện viết <span lang="zh-CN" className="font-hanzi font-normal text-ink-subtle">米字格</span>
          </h2>
          <p id={uid + "-mode-hint"} className="text-sm text-ink-muted" data-testid="inline-stroke-meta">
            {MODES.find((m) => m.id === mode)?.hint}
          </p>
        </div>
        {wordDone ? (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success animate-badge-bounce"
            data-testid="writing-practiced-badge"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
            Đã luyện viết
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-muted">
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            {Object.keys(practicedChars).filter((c) => wordChars.includes(c)).length}/{new Set(wordChars).size} chữ
          </span>
        )}
      </div>

      {/* Mode switch with sliding active pill indicator */}
      <div ref={modeChooser} role="radiogroup" aria-label="Chế độ luyện viết" aria-describedby={uid + "-mode-hint"} className="relative grid grid-cols-3 gap-1 rounded-2xl liquid-glass-bar p-1">
        <span
          aria-hidden="true"
          data-testid="writing-mode-sliding-pill"
          className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-xl bg-primary shadow-[0_8px_18px_-10px_var(--token-primary)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            width: 'calc((100% - 16px) / 3)',
            transform: `translateX(calc(${activeModeIndex} * (100% + 4px)))`,
          }}
        />
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-description={m.id === 'demo' ? `Nghe ${playback[safeIndex]}` : undefined}
              data-testid={m.testId}
              tabIndex={active ? 0 : -1}
              onClick={() => selectMode(m.id)}
              onKeyDown={navigateModes}
              className={`relative z-10 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-1.5 text-[13px] sm:text-sm transition-transform active:scale-[0.96] cursor-pointer ${
                active ? 'font-semibold text-on-primary' : 'font-medium text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{m.short}</span>
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Character facts — unified hairline-divided strip */}
      <dl
        className="grid grid-cols-3 divide-x divide-border/80 rounded-2xl border border-border/80 bg-surface-2/45 py-2 text-center"
        data-testid="writing-char-stats"
      >
        <div className="px-2">
          <dt className="text-[11px] font-medium text-ink-subtle">Tổng số nét</dt>
          <dd className="text-lg font-semibold text-ink tabular-nums" data-testid="inline-stroke-counter">
            <span key={`cnt-${counter}`} className="text-primary animate-counter-pop">{counter}</span>
            <span className="text-ink-subtle text-sm">/{total}</span>
          </dd>
        </div>
        <div className="px-2">
          <dt className="text-[11px] font-medium text-ink-subtle">Bộ thủ chính</dt>
          <dd className="text-sm font-semibold text-ink leading-tight">
            <span lang="zh-CN" className="font-hanzi text-lg">{info.radicalGlyph || '—'}</span>{' '}
            <span className="block truncate text-[11px] font-normal text-ink-muted">{info.radicalName}</span>
          </dd>
        </div>
        <div className="px-2">
          <dt className="text-[11px] font-medium text-ink-subtle">Cấu trúc</dt>
          <dd className="text-sm font-semibold text-ink leading-tight">
            {info.structure ? STRUCTURE_LABELS[info.structure].label : '—'}
            {info.structure && (
              <span lang="zh-CN" className="block font-hanzi text-[11px] font-normal text-ink-muted">
                {STRUCTURE_LABELS[info.structure].zh}
              </span>
            )}
          </dd>
        </div>
      </dl>

      {/* Stroke progress number pills (1..N) that pop green as each stroke is completed */}
      <div
        className="flex flex-wrap items-center justify-center gap-1"
        data-testid="stroke-progress-strip"
        aria-label={`Tiến độ ${counter}/${total} nét`}
      >
        {Array.from({ length: total }, (_, idx) => {
          const isStrokeDone = mode === 'demo' ? idx < showAnimatedUpTo : idx < doneCount;
          const isCurrentStroke = mode === 'demo' ? idx === showAnimatedUpTo - 1 && isAnimating : idx === doneCount && !isComplete;
          const justPopped = mode !== 'demo' && lastCompletedStrokeIdx === idx;
          return (
            <span
              key={idx}
              data-testid={`stroke-pill-${idx + 1}`}
              className={`inline-grid h-5 min-w-5 px-1 place-items-center rounded-md text-[10px] font-bold tabular-nums transition-colors ${
                justPopped ? 'stroke-pill-pop' : ''
              } ${
                isStrokeDone
                  ? 'bg-success-soft text-success border border-success/40'
                  : isCurrentStroke
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'bg-surface-2 text-ink-subtle'
              }`}
            >
              {idx + 1}
            </span>
          );
        })}
      </div>

      {/* Canvas */}
      <div className="flex flex-col items-center">
        <div
          key={shakeKey}
          className={`relative mx-auto aspect-square w-full max-w-[17rem] sm:max-w-[18rem] mizige-tile overflow-hidden select-none touch-none ${shakeKey ? 'stroke-shake' : ''}`}
        >
          {/* touch-none = touch-action: none: viết nét trên điện thoại không cuộn trang. */}
          <svg
            ref={svgRef}
            viewBox="0 0 100 100"
            role="img"
            aria-label={`Ô 米字格 luyện viết chữ ${char.char}, ${total} nét`}
            className={`h-full w-full touch-none ${isComplete ? 'cursor-default' : 'cursor-crosshair'}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={cancelStroke}
            onLostPointerCapture={cancelStroke}
            data-testid="inline-mizige-canvas"
            data-mode={mode}
          >
            <defs>
              <radialGradient id={`${uid}-brush-glow`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="var(--token-highlight)" stopOpacity="0.95" />
                <stop offset="50%" stopColor="var(--token-primary)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--token-primary)" stopOpacity="0" />
              </radialGradient>
              {mode === 'demo' && isAnimating && char.strokes[animIndex - 1] && (
                <mask id={`${uid}-brush`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                  <path
                    d={char.strokes[animIndex - 1]}
                    pathLength={100}
                    fill="none"
                    stroke="#fff"
                    strokeWidth="28"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="100"
                    strokeDashoffset={Math.max(0, 100 - subProgress)}
                  />
                </mask>
              )}
            </defs>

            {/* 米字格 guide */}
            <g className="text-primary" stroke="currentColor" fill="none">
              <rect x="1.5" y="1.5" width="97" height="97" strokeWidth="0.9" strokeOpacity="0.5" rx="2" />
              <g strokeWidth="0.6" strokeDasharray="2.5 2.5" strokeOpacity="0.4">
                <line x1="0" y1="50" x2="100" y2="50" />
                <line x1="50" y1="0" x2="50" y2="100" />
                <line x1="0" y1="0" x2="100" y2="100" />
                <line x1="100" y1="0" x2="0" y2="100" />
              </g>
            </g>

            {outlines ? (
              <g transform={OUTLINE_TRANSFORM}>
                {outlines.map((d, idx) => {
                  const state = strokeState(idx);
                  if (state === 'hidden' || state === 'current') return null;
                  const isJustCompleted = mode !== 'demo' && state === 'done' && lastCompletedStrokeIdx === idx;
                  return (
                    <path
                      key={`${idx}-${isJustCompleted ? 'flash' : 'idle'}`}
                      d={d}
                      fill={isJustCompleted ? 'var(--token-success)' : fillFor(state)}
                      className={
                        isJustCompleted
                          ? 'stroke-gold-jade-flash'
                          : state === 'hint'
                          ? 'animate-pulse'
                          : undefined
                      }
                    />
                  );
                })}
              </g>
            ) : (
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                {char.strokes.map((d, idx) => {
                  const state = strokeState(idx);
                  if (state === 'hidden' || state === 'current') return null;
                  const isJustCompleted = mode !== 'demo' && state === 'done' && lastCompletedStrokeIdx === idx;
                  return (
                    <path
                      key={`${idx}-${isJustCompleted ? 'flash' : 'idle'}`}
                      d={d}
                      stroke={isJustCompleted ? 'var(--token-success)' : fillFor(state)}
                      strokeWidth="6.5"
                      className={
                        isJustCompleted
                          ? 'stroke-gold-jade-flash'
                          : state === 'hint'
                          ? 'animate-pulse'
                          : undefined
                      }
                    />
                  );
                })}
              </g>
            )}

            {/* The stroke being drawn in the demo */}
            {mode === 'demo' && isAnimating && animIndex >= 1 && (
              outlines && outlines[animIndex - 1] ? (
                <g mask={char.strokes[animIndex - 1] ? `url(#${uid}-brush)` : undefined}>
                  <g transform={OUTLINE_TRANSFORM}>
                    <path d={outlines[animIndex - 1]} fill="var(--token-primary)" />
                  </g>
                </g>
              ) : char.strokes[animIndex - 1] ? (
                <path
                  d={char.strokes[animIndex - 1]}
                  pathLength={100}
                  fill="none"
                  stroke="var(--token-primary)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="100"
                  strokeDashoffset={Math.max(0, 100 - subProgress)}
                />
              ) : null
            )}

            {/* Glowing brush tip during demo animation */}
            {brushTip && (
              <g
                transform={`translate(${brushTip[0]}, ${brushTip[1]})`}
                aria-hidden="true"
                data-testid="glowing-brush-tip"
              >
                <circle r="6.2" fill={`url(#${uid}-brush-glow)`} className="brush-tip-halo" />
                <circle r="2.8" fill="var(--token-primary)" opacity="0.55" />
                <circle r="1.7" fill="var(--token-gold)" />
              </g>
            )}

            {/* Start dot of the stroke to write next */}
            {mode === 'trace' && !isComplete && medians[nextIdx]?.[0] && (
              <circle cx={medians[nextIdx][0][0]} cy={medians[nextIdx][0][1]} r="2.6" fill="var(--token-primary)" />
            )}

            {/* Stroke numbers */}
            {numbersToShow.map((idx) => {
              const p = labels[idx];
              if (!p) return null;
              const [x, y] = medians[idx][0];
              const dx = x - p[0], dy = y - p[1];
              const active = mode === 'demo' ? idx === animIndex - 1 && isAnimating : true;
              return (
                <g key={`n-${idx}`} transform={`translate(${p[0]}, ${p[1]})`} data-testid={`stroke-number-${idx + 1}`}>
                  {Math.hypot(dx, dy) > 6 && (
                    <line x2={dx} y2={dy} stroke="var(--token-primary-text)" strokeWidth=".6" />
                  )}
                  <circle r="3.9" fill={active ? 'var(--token-primary)' : 'var(--token-surface)'} stroke="var(--token-primary)" strokeWidth="0.6" />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="4.4"
                    fontWeight="700"
                    fill={active ? 'var(--token-on-primary)' : 'var(--token-primary-text)'}
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}

            {/* Live ink */}
            {currentStroke.length > 1 && (
              <path
                d={pointsToPath(currentStroke)}
                fill="none"
                stroke="var(--token-primary)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>

          {isComplete && (
            <div
              aria-hidden="true"
              data-testid="stroke-complete-confetti"
              className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
            >
              {[
                { left: '50%', top: '52%', tx: '-54px', ty: '-58px', rot: '-140deg', color: 'var(--token-gold)' },
                { left: '50%', top: '52%', tx: '56px', ty: '-52px', rot: '160deg', color: 'var(--token-success)' },
                { left: '50%', top: '52%', tx: '-62px', ty: '18px', rot: '-95deg', color: 'var(--token-primary)' },
                { left: '50%', top: '52%', tx: '64px', ty: '22px', rot: '120deg', color: 'var(--token-highlight)' },
                { left: '50%', top: '52%', tx: '-24px', ty: '-68px', rot: '-65deg', color: 'var(--token-success)' },
                { left: '50%', top: '52%', tx: '28px', ty: '-66px', rot: '80deg', color: 'var(--token-gold)' },
                { left: '50%', top: '52%', tx: '-38px', ty: '52px', rot: '-130deg', color: 'var(--token-highlight)' },
                { left: '50%', top: '52%', tx: '42px', ty: '48px', rot: '145deg', color: 'var(--token-primary)' },
              ].map((p, idx) => (
                <span
                  key={idx}
                  className="confetti-sparkle-particle absolute h-2.5 w-2.5 rounded-full"
                  style={
                    {
                      left: p.left,
                      top: p.top,
                      backgroundColor: p.color,
                      boxShadow: `0 0 8px ${p.color}`,
                      '--tx': p.tx,
                      '--ty': p.ty,
                      '--rot': p.rot,
                      animationDelay: `${idx * 25}ms`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>

        <p
          role="status"
          aria-live="polite"
          data-testid="stroke-practice-feedback"
          data-tone={feedback?.tone || 'none'}
          className={`mt-2 min-h-10 w-full rounded-xl px-3 py-2 text-center text-sm leading-snug ${
            feedback?.tone === 'success'
              ? 'bg-success-soft text-success'
              : feedback?.tone === 'error'
              ? 'bg-accent-soft text-accent'
              : feedback
              ? 'bg-surface-2/70 text-ink-muted'
              : 'text-ink-subtle'
          }`}
        >
          {isComplete && (
            <span data-testid="stroke-complete-reward-badge" aria-hidden="true"
              className="mr-1 inline-flex size-5 items-center justify-center rounded-full bg-success text-on-primary align-middle animate-badge-bounce">
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            </span>
          )}
          {feedback?.text ||
            (mode === 'demo' ? (isAnimating ? `Đang viết nét ${Math.min(animIndex, total)}/${total}…` : 'Bấm “Tập tô” hoặc vẽ thẳng lên ô để luyện.') : '')}
        </p>

        {isComplete && nextCharIndex !== null && (
          <button
            type="button"
            data-testid="writing-next-char-btn"
            onClick={() => {
              onActiveIndexChange(nextCharIndex);
              requestAnimationFrame(() => {
                modeChooser.current?.querySelector<HTMLButtonElement>('[role="radio"]')?.focus({ preventScroll: true });
                modeChooser.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
              });
            }}
            className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
          >
            Chữ tiếp theo
            <span lang="zh-CN" className="font-hanzi">{characters[nextCharIndex].char}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {isComplete && nextCharIndex === null && mode === 'trace' && (
          <button
            type="button"
            onClick={() => switchMode('memory')}
            className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-xl liquid-glass-bar px-4 text-sm font-semibold text-ink cursor-pointer"
          >
            <Brain className="h-4 w-4 text-primary" aria-hidden="true" />
            Thử viết tự do
          </button>
        )}
      </div>

      {/* Characters + actions */}
      <div className="flex flex-col gap-2.5 border-t border-border pt-3">
        {characters.length > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Chọn chữ để luyện">
            {characters.map((c, idx) => {
              const practiced = Boolean(practicedChars[c.char]);
              return (
                <button
                  key={`${c.char}-${idx}`}
                  type="button"
                  data-testid={`char-tab-${c.char}`}
                  aria-pressed={safeIndex === idx}
                  aria-description={`Nghe ${playback[idx]}`}
                  onClick={() => {
                    onActiveIndexChange(idx);
                    speakChinese(playback[idx], speechRate);
                  }}
                  className="mizige-tile relative h-11 w-11 overflow-visible! cursor-pointer"
                  title={practiced ? `${c.char} — đã luyện viết` : c.char}
                >
                  <span lang="zh-CN" className={`font-hanzi text-xl ${safeIndex === idx ? 'text-primary' : 'text-ink'}`}>
                    {c.char}
                  </span>
                  {practiced && (
                    <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-success text-on-primary">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                      <span className="sr-only">đã luyện</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <div ref={actions} className="stroke-actions grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <button
            type="button"
            data-testid="writing-undo-stroke-btn"
            onClick={undoStroke}
            disabled={mode === 'demo' || doneCount === 0 || isComplete}
            title="Hoàn tác 1 nét vừa viết"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl liquid-glass-bar px-2 text-[13px] sm:text-sm font-medium text-ink hover:-translate-y-px transition-transform disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            Hoàn tác nét
          </button>
          <button
            type="button"
            data-testid="writing-clear-btn"
            onClick={() => (mode === 'demo' ? switchMode('demo') : switchMode(mode))}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl liquid-glass-bar px-2 text-[13px] sm:text-sm font-medium text-ink hover:-translate-y-px transition-transform cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            {mode === 'demo' ? 'Phát lại' : 'Xóa viết lại'}
          </button>
          <button
            type="button"
            data-testid="flash-stroke-hint-btn"
            onClick={flashHint}
            disabled={isComplete}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl liquid-glass-bar px-2 text-[13px] sm:text-sm font-medium text-ink hover:-translate-y-px transition-transform disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <Lightbulb className="h-4 w-4 text-gold" aria-hidden="true" />
            Gợi ý 1 nét
          </button>
          {onOpenWorksheet && <button
            type="button"
            data-testid="open-print-worksheet-btn"
            onClick={onOpenWorksheet}
            title="In phiếu tập viết (A4)"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl liquid-glass-bar px-2 text-[13px] sm:text-sm font-medium text-ink hover:-translate-y-px transition-transform cursor-pointer"
          >
            <Printer className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            In phiếu
          </button>}
        </div>
      </div>
    </section>
  );
});
