import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Mic, PenLine, Snail, Volume2, X } from 'lucide-react';
import type { StrokeData, VocabSlide } from '../../data/chineseData';
import {
  alignHanVietToChars,
  alignPinyinToChars,
  getCharacterInsight,
  getPinyinTone,
  splitPinyinSyllables,
  STRUCTURE_LABELS,
} from '../../utils/lessonInsights';
import { speakChinese } from '../../utils/speech';
import { tonePlaybackText } from '../../utils/tonePlayback';
import { EqualizerBars, MiZiGeBackdrop } from '../ui/MiZiGe';

/* -------------------------------------------------------------------------- */
/* Pinyin with tone colours                                                    */
/* -------------------------------------------------------------------------- */

export function PinyinText({
  pinyin,
  toneColors,
  className = '',
  testId,
}: {
  pinyin: string;
  toneColors: boolean;
  className?: string;
  testId?: string;
}) {
  // Normalize before splitting so combining marks are never repeated as punctuation.
  const normalized = (pinyin || '').normalize('NFC');
  if (!toneColors) {
    return (
      <span lang="zh-Latn-pinyin" className={`font-dondon text-primary ${className}`} data-testid={testId}>
        {normalized}
      </span>
    );
  }
  // Keep the original spacing; colour each syllable inside every word.
  const words = normalized.split(/(\s+)/);
  return (
    <span lang="zh-Latn-pinyin" className={`font-dondon ${className}`} data-testid={testId} data-tone-colors="on">
      {words.map((word, wi) =>
        /^\s+$/.test(word) ? (
          word
        ) : (
          <React.Fragment key={wi}>
            {splitPinyinSyllables(word).map((syl, si) => (
              <span key={si} className={`tone-${getPinyinTone(syl)}`}>
                {syl}
              </span>
            ))}
            {/* punctuation after the syllables (e.g. "nuǎn.") */}
            {word.replace(/[\p{L}'’-]+/gu, '')}
          </React.Fragment>
        )
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Character pop-up                                                            */
/* -------------------------------------------------------------------------- */

function CharInfoPopover({
  stroke,
  playback,
  pinyin,
  hanViet,
  toneColors,
  speechRate,
  arrowLeft,
  onClose,
  onPractice,
}: {
  stroke: StrokeData;
  playback: string;
  pinyin: string;
  hanViet: string;
  toneColors: boolean;
  speechRate: number;
  arrowLeft: number | null;
  onClose: () => void;
  onPractice: () => void;
}) {
  const info = getCharacterInsight(stroke, { pinyin, hanViet });
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      data-testid="char-info-popover"
      className="glass-popover absolute left-1/2 top-full z-30 mt-3 w-[min(340px,calc(100vw-40px))] -translate-x-1/2 rounded-2xl p-4 text-left animate-pop-in outline-none"
    >
      {arrowLeft !== null && (
        <span
          aria-hidden="true"
          className="glass-popover-arrow absolute -top-1.5 h-3 w-3 rotate-45 rounded-[3px]"
          style={{ left: arrowLeft - 6 }}
        />
      )}
      <div className="flex items-start gap-3">
        <span className="mizige-tile h-16 w-16 shrink-0">
          <MiZiGeBackdrop className="text-primary/45" frame={false} lineWidth={0.9} />
          <span lang="zh-CN" className="relative font-hanzi text-[44px] leading-none text-ink">
            {info.char}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <div id={titleId} className="flex flex-wrap items-baseline gap-x-2">
            <PinyinText pinyin={info.pinyin} toneColors={toneColors} className="text-lg font-semibold" />
            {info.hanViet && (
              <span className="text-xs font-semibold uppercase tracking-wide text-gold">{info.hanViet}</span>
            )}
          </div>
          {info.meaning ? (
            <p className="text-sm font-medium text-ink leading-snug">{info.meaning}</p>
          ) : (
            <p className="text-sm text-ink-muted">Chữ trong từ “{stroke.char}”</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng giải nghĩa chữ"
          className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-surface-2/70 px-2 py-1.5">
          <dt className="text-[11px] text-ink-subtle">Bộ thủ</dt>
          <dd className="text-sm font-semibold text-ink">
            <span lang="zh-CN" className="font-hanzi text-base">{info.radicalGlyph || '—'}</span>
            {info.radicalName && <span className="block text-[11px] font-normal text-ink-muted leading-tight">{info.radicalName}</span>}
          </dd>
        </div>
        <div className="rounded-xl bg-surface-2/70 px-2 py-1.5">
          <dt className="text-[11px] text-ink-subtle">Số nét</dt>
          <dd className="text-base font-semibold text-ink tabular-nums">{info.strokeCount || '—'}</dd>
        </div>
        <div className="rounded-xl bg-surface-2/70 px-2 py-1.5">
          <dt className="text-[11px] text-ink-subtle">Cấu trúc</dt>
          <dd className="text-sm font-semibold text-ink leading-tight">
            {info.structure ? STRUCTURE_LABELS[info.structure].label : '—'}
          </dd>
        </div>
      </dl>

      {info.components.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-sm" aria-label="Tách bộ">
          {info.components.map((c, i) => (
            <React.Fragment key={c.glyph + i}>
              {i > 0 && <span className="text-ink-subtle">+</span>}
              <span className="glass-pill px-2.5 py-1">
                <span lang="zh-CN" className="font-hanzi text-base text-ink">{c.glyph}</span>
                <span className="text-xs text-ink-muted">{c.name}</span>
              </span>
            </React.Fragment>
          ))}
        </div>
      )}
      {info.tip && <p className="mt-2 text-sm text-ink-muted leading-relaxed">{info.tip}</p>}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => speakChinese(playback, speechRate)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
        >
          <Volume2 className="h-4 w-4 text-primary" />
          {playback === info.char ? 'Nghe chữ' : 'Nghe cả từ'}
        </button>
        <button
          type="button"
          data-testid="char-popover-practice-btn"
          onClick={onPractice}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
        >
          <PenLine className="h-4 w-4" />
          Luyện viết
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Hero: characters, pinyin, Hán Việt, meaning                                 */
/* -------------------------------------------------------------------------- */

export function LessonWordHero({
  slide,
  characters,
  showPinyin,
  showMeaning,
  toneColors,
  level,
  speechRate,
  onPracticeChar,
  isSpeaking = false,
}: {
  slide: VocabSlide;
  characters: StrokeData[];
  showPinyin: boolean;
  showMeaning: boolean;
  toneColors: boolean;
  level: string;
  speechRate: number;
  onPracticeChar: (index: number) => void;
  isSpeaking?: boolean;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [arrowLeft, setArrowLeft] = useState<number | null>(null);
  const [bouncingIdx, setBouncingIdx] = useState<number | 'all' | null>(null);
  const [bounceKey, setBounceKey] = useState(0);
  const rowRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastOpenedRef = useRef<number | null>(null);
  const bounceTimerRef = useRef<number | null>(null);

  const chars = characters.length > 0 ? characters : slide.characters;
  const partOfSpeech = slide.partOfSpeech?.normalize('NFC').toLocaleLowerCase('vi') || '';
  const perCharPinyin = alignPinyinToChars(slide.pinyin, chars.length);
  const playback = chars.map((ch, idx) =>
    tonePlaybackText(slide.hanzi, ch.char, perCharPinyin?.[idx] || ch.pinyin)
  );
  const perCharHanViet = alignHanVietToChars(slide.hanViet, chars.length);
  const tileSize = chars.length >= 4 ? 'h-[72px] w-[72px] sm:h-[84px] sm:w-[84px] text-[48px] sm:text-[56px]' : chars.length === 3 ? 'h-[84px] w-[84px] sm:h-24 sm:w-24 text-[56px] sm:text-[64px]' : 'h-24 w-24 sm:h-28 sm:w-28 text-[64px] sm:text-[76px]';

  // Close the pop-up when the word changes.
  useEffect(() => {
    setOpenIdx(null);
    setBouncingIdx(null);
  }, [slide.id]);

  // Trigger syllable bounce across all character tiles when word audio plays
  useEffect(() => {
    if (isSpeaking) {
      setBouncingIdx('all');
      setBounceKey((k) => k + 1);
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = window.setTimeout(() => {
        setBouncingIdx(null);
      }, 950);
    }
  }, [isSpeaking]);

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    };
  }, []);

  const handleTilePointerMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    const rx = ((0.5 - y) * 11).toFixed(2);
    const ry = ((x - 0.5) * 11).toFixed(2);
    el.style.setProperty('--rx', `${rx}deg`);
    el.style.setProperty('--ry', `${ry}deg`);
    el.style.setProperty('--sheen-x', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--sheen-y', `${(y * 100).toFixed(1)}%`);
  };

  const handleTilePointerLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--sheen-x', '50%');
    el.style.setProperty('--sheen-y', '25%');
  };

  useLayoutEffect(() => {
    if (openIdx === null) return;
    const row = rowRef.current?.parentElement?.getBoundingClientRect();
    const tile = tileRefs.current[openIdx]?.getBoundingClientRect();
    if (!row || !tile) return;
    // The pop-up is centred under the row; place the arrow under the tile.
    const popWidth = Math.min(340, window.innerWidth - 40);
    const popLeft = row.left + row.width / 2 - popWidth / 2;
    setArrowLeft(Math.max(16, Math.min(popWidth - 16, tile.left + tile.width / 2 - popLeft)));
  }, [openIdx]);

  useEffect(() => {
    if (openIdx === null) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) setOpenIdx(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [openIdx]);

  const close = React.useCallback(() => {
    setOpenIdx(null);
    const idx = lastOpenedRef.current;
    if (idx !== null) tileRefs.current[idx]?.focus();
  }, []);

  return (
    <div className="lesson-word" data-single={chars.length === 1 && showMeaning}>
      <div ref={rowRef} className="lesson-tiles relative inline-flex flex-col items-center">
        <div className="flex max-w-full flex-wrap items-end justify-center gap-2" data-testid="active-slide-hanzi-tiles">
          {chars.map((ch, idx) => {
            const isTileBouncing = bouncingIdx === 'all' || bouncingIdx === idx || isSpeaking;
            return (
              <div key={`${ch.char}-${idx}`} className="flex flex-col items-center gap-1.5">
                {showPinyin && perCharPinyin && (
                  <PinyinText
                    pinyin={perCharPinyin[idx]}
                    toneColors={toneColors}
                    className="text-xl font-semibold leading-normal"
                  />
                )}
                <div className="relative">
                  {isTileBouncing && (
                    <span
                      key={`ripple-${bounceKey}-${idx}`}
                      aria-hidden="true"
                      data-testid={`hero-char-ripple-${idx}`}
                      className="acoustic-ripple-ring"
                      style={{ '--syl-idx': idx } as React.CSSProperties}
                    />
                  )}
                  <button
                    type="button"
                    ref={(el) => {
                      tileRefs.current[idx] = el;
                    }}
                    data-testid={`hero-char-tile-${idx}`}
                    aria-expanded={openIdx === idx}
                    aria-haspopup="dialog"
                    aria-label={`Chữ ${ch.char}${perCharPinyin ? ` (${perCharPinyin[idx]})` : ''} — xem nghĩa và bộ thủ, nghe ${playback[idx]}`}
                    onMouseMove={handleTilePointerMove}
                    onMouseLeave={handleTilePointerLeave}
                    onClick={() => {
                      lastOpenedRef.current = idx;
                      setOpenIdx((cur) => (cur === idx ? null : idx));
                      setBouncingIdx(idx);
                      setBounceKey((k) => k + 1);
                      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
                      bounceTimerRef.current = window.setTimeout(() => {
                        setBouncingIdx(null);
                      }, 700);
                      speakChinese(playback[idx], speechRate);
                    }}
                    style={{ '--syl-idx': bouncingIdx === 'all' ? idx : 0 } as React.CSSProperties}
                    className={`mizige-tile group cursor-pointer ${tileSize} ${
                      isTileBouncing ? 'mizige-tile-bouncing' : ''
                    }`}
                  >
                    <MiZiGeBackdrop className="text-primary/45" frame={false} lineWidth={0.9} />
                    <span lang="zh-CN" className="relative z-10 font-hanzi leading-none text-ink group-hover:text-primary transition-colors">
                      {ch.char}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {/* Screen readers and tests read the whole word */}
        <span className="sr-only" data-testid="active-slide-hanzi">
          {slide.hanzi}
        </span>

        {openIdx !== null && chars[openIdx] && (
          <CharInfoPopover
            stroke={chars[openIdx]}
            playback={playback[openIdx]}
            pinyin={perCharPinyin?.[openIdx] || chars[openIdx].pinyin}
            hanViet={perCharHanViet?.[openIdx] || ''}
            toneColors={toneColors}
            speechRate={speechRate}
            arrowLeft={arrowLeft}
            onClose={close}
            onPractice={() => {
              const idx = openIdx;
              setOpenIdx(null);
              onPracticeChar(idx);
            }}
          />
        )}
      </div>

      <div className="lesson-gloss">
        {showPinyin && (
          <PinyinText pinyin={slide.pinyin} toneColors={toneColors}
            className={perCharPinyin ? 'sr-only' : 'block text-xl font-semibold'} testId="active-slide-pinyin" />
        )}
        {showMeaning && <p className="lesson-meaning" data-testid="active-slide-meaning">{slide.meaning.normalize('NFC')}</p>}
        <div className="lesson-meta">
          <span>{level}</span>
          {showMeaning && partOfSpeech && <span>{partOfSpeech[0].toLocaleUpperCase('vi') + partOfSpeech.slice(1)}</span>}
          {showMeaning && slide.hanViet && (
            <span data-testid="active-slide-hanviet">Hán Việt <b>{slide.hanViet.toLocaleLowerCase('vi')}</b></span>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* The three audio actions                                                     */
/* -------------------------------------------------------------------------- */

export type LessonAudioSource = 'normal' | 'slow';

export function LessonAudioControls({
  playing,
  onPlay,
  isRecording,
  onTogglePractice,
}: {
  playing: LessonAudioSource | null;
  onPlay: (source: LessonAudioSource) => void;
  isRecording: boolean;
  onTogglePractice: () => void;
}) {
  return (
    <div data-testid="col1-card-controls-row" className="lesson-listen">
      <button type="button" data-testid="pronounce-active-word-btn" aria-pressed={playing === 'normal'}
        onClick={() => onPlay('normal')} disabled={isRecording}>
        {playing === 'normal' ? <EqualizerBars className="h-4" /> : <Volume2 size={18} />}
        <span>{playing === 'normal' ? 'Dừng' : 'Nghe'}</span>
      </button>
      <button type="button" data-testid="pronounce-slow-btn" aria-pressed={playing === 'slow'}
        onClick={() => onPlay('slow')} disabled={isRecording}>
        {playing === 'slow' ? <EqualizerBars className="h-4" /> : <Snail size={17} />}
        <span>{playing === 'slow' ? 'Dừng' : 'Chậm'}</span>
      </button>
      <button type="button" data-testid="lesson-pronounce-practice-btn" aria-pressed={isRecording}
        onClick={onTogglePractice}>
        <Mic size={17} />
        <span>{isRecording ? 'Dừng thu' : 'Đọc thử'}</span>
      </button>
    </div>
  );
}
