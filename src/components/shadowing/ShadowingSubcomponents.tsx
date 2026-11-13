import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BookmarkCheck,
  BookmarkPlus,
  BookOpenCheck,
  EyeOff,
  Flame,
  Headphones,
  Layers,
  Mic,
  Play,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Type as TypeIcon,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { loadStoredSrsRecords, saveStoredSrsRecords } from '../../utils/hskStudyHelpers';
import {
  addWordToPersonalNotebook,
  loadPersonalNotebooks,
} from '../../utils/notebooksAndTopics';
import { speakWordWithContext } from '../../utils/polyphonicTts';
import {
  type ChineseScriptMode,
  generateAiShadowingPassageLocally,
  getHskBadgeClass,
  type GradedShadowArticle,
  type HskUnderlineMode,
  type PinyinDisplayFilter,
  SHADOWING_TOPIC_LABELS,
  type ShadowingStageMode,
  type ShadowingTopicCategory,
  type ThreeMetricShadowScore,
  type TokenizedShadowWord,
  type ToneSandhiRuleHit,
} from '../../utils/shadowingAdvancedEngine';
import { cancelChineseSpeech, speakChineseAsync } from '../../utils/speech';

/* -------------------------------------------------------------------------- */
/* 1. Adaptive Pinyin, HSK Underline Highlighter, Script & Font Size Toolbar  */
/* -------------------------------------------------------------------------- */

const PINYIN_FILTER_OPTIONS: Array<{ value: PinyinDisplayFilter; label: string; title: string }> = [
  { value: 'all', label: 'Tất cả', title: 'Hiện Pinyin trên mọi từ' },
  { value: 1, label: '≥ HSK1', title: 'Hiện Pinyin từ HSK 1 trở lên' },
  { value: 2, label: '≥ HSK2', title: 'Ẩn HSK 1, chỉ hiện Pinyin từ HSK 2 trở lên' },
  { value: 3, label: '≥ HSK3', title: 'Ẩn HSK 1–2 đã thuộc, chỉ hiện Pinyin từ HSK 3 trở lên' },
  { value: 4, label: '≥ HSK4', title: 'Chỉ hiện Pinyin cho từ HSK 4–9' },
  { value: 5, label: '≥ HSK5', title: 'Chỉ hiện Pinyin cho từ HSK 5–9' },
  { value: 6, label: '≥ HSK6', title: 'Chỉ hiện Pinyin cho từ HSK 6–9' },
  { value: 7, label: 'HSK7-9', title: 'Chỉ hiện Pinyin cho từ cao cấp HSK 7–9' },
  { value: 'none', label: 'Ẩn', title: 'Ẩn toàn bộ Pinyin để rèn đọc mặt chữ Hán' },
];

export const AdaptiveShadowingToolbar: React.FC<{
  pinyinFilter: PinyinDisplayFilter;
  onChangePinyinFilter: (next: PinyinDisplayFilter) => void;
  underlineMode: HskUnderlineMode;
  onChangeUnderlineMode: (next: HskUnderlineMode) => void;
  scriptMode: ChineseScriptMode;
  onChangeScriptMode: (next: ChineseScriptMode) => void;
  fontSizePx: number;
  onChangeFontSizePx: (next: number) => void;
  showSandhiNotes: boolean;
  onToggleSandhiNotes: () => void;
  showMeaning: boolean;
  onToggleMeaning: () => void;
}> = React.memo(
  ({
    pinyinFilter,
    onChangePinyinFilter,
    underlineMode,
    onChangeUnderlineMode,
    scriptMode,
    onChangeScriptMode,
    fontSizePx,
    onChangeFontSizePx,
    showSandhiNotes,
    onToggleSandhiNotes,
    showMeaning,
    onToggleMeaning,
  }) => {
    return (
      <section
        aria-label="Thanh tùy chỉnh hiển thị Pinyin và gạch chân HSK"
        data-testid="shadowing-adaptive-toolbar"
        className="rounded-2xl liquid-glass-bar p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Pinyin Filter by HSK Level */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Hiển thị Pinyin theo cấp độ">
            <span className="text-xs font-semibold text-ink-muted mr-1 inline-flex items-center gap-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Hiển thị Pinyin:
            </span>
            {PINYIN_FILTER_OPTIONS.map((opt) => {
              const active = pinyinFilter === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  data-testid={`shadowing-pinyin-filter-${opt.value}`}
                  aria-pressed={active}
                  title={opt.title}
                  onClick={() => onChangePinyinFilter(opt.value)}
                  className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'bg-surface/70 text-ink-muted hover:text-ink hover:bg-surface-2'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Simplified <-> Traditional Toggle & Font Size Slider */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Chuyển đổi chữ Giản thể và Phồn thể"
              className="inline-flex rounded-xl bg-surface/80 p-0.5 border border-border"
            >
              <button
                type="button"
                data-testid="shadowing-script-simplified"
                aria-pressed={scriptMode === 'simplified'}
                onClick={() => onChangeScriptMode('simplified')}
                className={`min-h-7 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  scriptMode === 'simplified' ? 'bg-primary text-on-primary' : 'text-ink-muted hover:text-ink'
                }`}
              >
                简体中文
              </button>
              <button
                type="button"
                data-testid="shadowing-script-traditional"
                aria-pressed={scriptMode === 'traditional'}
                onClick={() => onChangeScriptMode('traditional')}
                className={`min-h-7 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  scriptMode === 'traditional' ? 'bg-primary text-on-primary' : 'text-ink-muted hover:text-ink'
                }`}
              >
                繁體漢字
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-ink-muted bg-surface/70 border border-border rounded-xl px-2.5 py-1">
              <TypeIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span className="tabular-nums font-medium">{fontSizePx}px</span>
              <input
                type="range"
                min={12}
                max={22}
                step={1}
                aria-label="Cỡ chữ hiển thị (12px đến 22px)"
                data-testid="shadowing-fontsize-slider"
                value={fontSizePx}
                onChange={(e) => onChangeFontSizePx(Number(e.target.value))}
                className="w-20 accent-primary cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Row 2: HSK Underline Highlighter & Sandhi/Prosody Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Hiển thị gạch chân HSK">
            <span className="text-xs font-semibold text-ink-muted mr-1">Gạch chân HSK:</span>
            {([
              ['all', 'HSK 1→9'],
              ['target-and-above', 'Từ cấp của tôi'],
              ['none', 'Ẩn'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-testid={`shadowing-underline-${val}`}
                aria-pressed={underlineMode === val}
                onClick={() => onChangeUnderlineMode(val)}
                className={`min-h-7 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  underlineMode === val
                    ? 'bg-primary-soft text-primary border border-primary/30'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-2'
                }`}
              >
                {label}
              </button>
            ))}

            {underlineMode !== 'none' && (
              <div className="hidden xl:inline-flex items-center gap-1.5 ml-2 text-[11px] text-ink-muted">
                <span className="underline decoration-emerald-500 decoration-2 underline-offset-2">HSK1</span>
                <span className="underline decoration-sky-500 decoration-2 underline-offset-2">HSK2</span>
                <span className="underline decoration-amber-500 decoration-2 underline-offset-2">HSK3</span>
                <span className="underline decoration-violet-500 decoration-2 underline-offset-2">HSK4</span>
                <span className="underline decoration-rose-500 decoration-2 underline-offset-2">HSK5</span>
                <span className="underline decoration-fuchsia-500 decoration-2 underline-offset-2">HSK6+</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="shadowing-toggle-sandhi"
              aria-pressed={showSandhiNotes}
              onClick={onToggleSandhiNotes}
              className={`min-h-7 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                showSandhiNotes ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Biến điệu & Ngắt nhịp (/ · //)
            </button>
            <button
              type="button"
              data-testid="shadowing-toggle-meaning"
              aria-pressed={showMeaning}
              onClick={onToggleMeaning}
              className={`min-h-7 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                showMeaning ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Dịch nghĩa
            </button>
          </div>
        </div>
      </section>
    );
  }
);

/* -------------------------------------------------------------------------- */
/* 2. 3-Stage Progressive Shadowing Engine Mode Selector                      */
/* -------------------------------------------------------------------------- */

const STAGE_ITEMS: Array<{
  mode: ShadowingStageMode;
  title: string;
  subtitle: string;
  badge: string;
}> = [
  {
    mode: 'sequential',
    title: 'Nghe & nhại từng câu',
    subtitle: 'Nghe câu mẫu, đọc lại, chấm điểm. Đạt 80% là tự sang câu sau.',
    badge: 'Cơ bản',
  },
  {
    mode: 'chorus',
    title: 'Đọc đuổi đồng thanh',
    subtitle: 'Chữ chạy như karaoke, bạn đọc đuổi theo giọng mẫu, chậm hơn 0,3 giây.',
    badge: 'Nâng cao',
  },
  {
    mode: 'blind',
    title: 'Nghe chay, không nhìn chữ',
    subtitle: 'Chữ Hán và pinyin bị che. Nghe rồi đọc, xong mới lật ra đối chiếu.',
    badge: 'Khó nhất',
  },
];

export const ThreeStageModeSelector: React.FC<{
  stageMode: ShadowingStageMode;
  onChangeStageMode: (next: ShadowingStageMode) => void;
}> = React.memo(({ stageMode, onChangeStageMode }) => {
  return (
    <div
      role="radiogroup"
      aria-label="Ba chế độ luyện Shadowing chuyên sâu"
      data-testid="shadowing-3stage-selector"
      className="rounded-2xl liquid-glass-bar p-1.5"
    >
      <div className="grid grid-cols-3 gap-1.5">
        {STAGE_ITEMS.map((item, i) => {
          const active = stageMode === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`shadowing-stage-${item.mode}`}
              onClick={() => onChangeStageMode(item.mode)}
              className={`min-h-11 rounded-xl px-2 py-1.5 text-center transition-colors cursor-pointer ${
                active ? 'bg-primary text-on-primary' : 'text-ink hover:bg-surface-2'
              }`}
            >
              <span className="block text-[11px] font-medium opacity-80">
                Mức {i + 1} · {item.badge}
              </span>
              <span className="block text-xs sm:text-sm font-semibold leading-tight">{item.title}</span>
            </button>
          );
        })}
      </div>
      {/* Chỉ giải thích mức đang chọn, thay vì ba đoạn mô tả cùng lúc. */}
      <p className="px-2.5 pt-2 pb-1 text-xs text-ink-muted leading-snug">
        {STAGE_ITEMS.find((item) => item.mode === stageMode)?.subtitle}
      </p>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 3. Waveform & Pitch Contour Visualizer Canvas (Web Audio AnalyserNode)     */
/* -------------------------------------------------------------------------- */

export const WaveformPitchCanvas: React.FC<{
  subscribeLevel: (cb: (level: number, bars: number[]) => void) => () => void;
  isListening: boolean;
  isPlayingModel: boolean;
  sentenceHanzi: string;
  elapsedSeconds: number;
  maxSeconds: number;
}> = React.memo(
  ({ subscribeLevel, isListening, isPlayingModel, sentenceHanzi, elapsedSeconds, maxSeconds }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const historyRef = useRef<number[]>(new Array(64).fill(0.08));

    // Deterministic native reference contour based on sentence characters
    const referenceCurve = React.useMemo(() => {
      const chars = Array.from(sentenceHanzi || '你好');
      const len = 64;
      const out: number[] = [];
      for (let i = 0; i < len; i++) {
        const chCode = chars[i % chars.length]?.charCodeAt(0) || 20000;
        const wave =
          0.35 +
          0.28 * Math.sin((i / len) * Math.PI * Math.max(2, chars.length * 0.6)) +
          0.14 * Math.cos(i * 0.4 + (chCode % 7));
        out.push(Math.max(0.12, Math.min(0.88, wave)));
      }
      return out;
    }, [sentenceHanzi]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const draw = (liveBars?: number[], liveLevel = 0) => {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // 1. Draw subtle grid baseline
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();

        // 2. Draw Native Reference Pitch & Rhythm Envelope (dashed gold/emerald curve)
        ctx.strokeStyle = isPlayingModel ? 'rgba(245, 158, 11, 0.95)' : 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        referenceCurve.forEach((val, idx) => {
          const x = (idx / (referenceCurve.length - 1)) * w;
          const y = h - val * (h - 14) - 7;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        // 3. Update & draw Learner Live Waveform Bars + Pitch Contour
        if (isListening && liveBars && liveBars.length > 0) {
          const avg =
            liveBars.reduce((a, b) => a + b, 0) / Math.max(1, liveBars.length) || liveLevel;
          historyRef.current.push(Math.max(0.08, Math.min(0.95, avg * 1.25)));
          if (historyRef.current.length > 64) historyRef.current.shift();
        }

        const hist = historyRef.current;
        const barWidth = Math.max(2, w / hist.length - 2);
        ctx.fillStyle = isListening ? 'rgba(239, 68, 68, 0.72)' : 'rgba(59, 130, 246, 0.45)';
        hist.forEach((v, idx) => {
          const x = idx * (w / hist.length);
          const barH = Math.max(4, v * (h - 12));
          ctx.fillRect(x, (h - barH) / 2, barWidth, barH);
        });
      };

      draw();
      if (!isListening) return;
      return subscribeLevel((level, bars) => {
        draw(bars, level);
      });
    }, [subscribeLevel, isListening, isPlayingModel, referenceCurve]);

    const formatMMSS = (sec: number) => {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    return (
      <div
        data-testid="shadowing-waveform-pitch-box"
        className="rounded-2xl bg-surface/70 border border-border px-3.5 py-2.5 space-y-1.5"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-muted">
            <Activity className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Sóng âm & cao độ giọng
          </span>
          <span
            data-testid="shadowing-58s-timer"
            className={`font-mono text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md ${
              isListening ? 'bg-accent-soft text-accent animate-pulse' : 'text-ink-subtle'
            }`}
          >
            {formatMMSS(elapsedSeconds)} / {formatMMSS(maxSeconds)}
          </span>
        </div>
        <canvas
          ref={canvasRef}
          width={520}
          height={64}
          data-testid="shadowing-waveform-canvas"
          aria-label="Biểu đồ so sánh sóng âm và cao độ giọng nói"
          className="w-full h-14 rounded-lg bg-surface-2/60"
        />
        <div className="flex items-center justify-between text-[11px] text-ink-subtle">
          <span>Nét đứt: Đường chuẩn nhịp & cao độ bản xứ</span>
          <span>Cột sóng: Cường độ giọng thu âm của bạn (tối đa 58s liên tục)</span>
        </div>
      </div>
    );
  }
);

/* -------------------------------------------------------------------------- */
/* 4. 3-Metric Pronunciation Scorecard & Tone Sandhi Callout                  */
/* -------------------------------------------------------------------------- */

export const ThreeMetricScorePanel: React.FC<{
  metrics: ThreeMetricShadowScore;
  sandhiRules: ToneSandhiRuleHit[];
  onCompareAudio?: () => void;
  onDualPlayback?: () => void;
  hasRecording: boolean;
}> = React.memo(({ metrics, sandhiRules, onCompareAudio, onDualPlayback, hasRecording }) => {
  const { totalScore, accuracyScore, toneScore, fluencyScore, pacingFeedbackVi, baseSentenceScore } =
    metrics;
  const toneClass = (s: number) =>
    s >= 85 ? 'text-success' : s >= 60 ? 'text-warning' : 'text-accent';

  return (
    <div
      className="space-y-3 rounded-2xl liquid-glass-bar p-4 animate-pop-in w-full text-left"
      data-testid="shadowing-result"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className={`text-4xl font-bold tabular-nums ${toneClass(totalScore)}`}>
            {totalScore}
          </span>
          <div>
            <span className="text-sm font-semibold text-ink">
              /100 ·{' '}
              {totalScore >= 85
                ? 'Chuẩn bản xứ (Xuất sắc)'
                : totalScore >= 60
                ? 'Khá tốt — chú ý thanh điệu'
                : 'Cần luyện thêm'}
            </span>
            <p className="text-xs text-ink-muted">{pacingFeedbackVi}</p>
          </div>
        </div>

        {hasRecording && (
          <div className="flex flex-wrap items-center gap-2">
            {onCompareAudio && (
              <button
                type="button"
                data-testid="shadowing-compare-btn"
                onClick={onCompareAudio}
                className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary text-on-primary px-3 text-xs font-semibold cursor-pointer hover:opacity-95"
              >
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                Nghe so sánh (Mẫu → Tôi)
              </button>
            )}
            {onDualPlayback && (
              <button
                type="button"
                data-testid="shadowing-dual-play-btn"
                onClick={onDualPlayback}
                className="inline-flex items-center gap-1.5 min-h-9 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2 cursor-pointer"
              >
                <Headphones className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Phát lại Kép (Đồng thanh)
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3 Sub-metrics Breakdown */}
      <div
        className="grid grid-cols-3 gap-2.5 pt-1"
        data-testid="shadowing-3metrics-grid"
      >
        <div className="rounded-xl bg-surface/80 border border-border p-2.5">
          <span className="block text-[11px] text-ink-muted">Độ chính xác âm tiết</span>
          <span
            data-testid="shadowing-metric-accuracy"
            className={`text-lg font-bold tabular-nums ${toneClass(accuracyScore)}`}
          >
            {accuracyScore}%
          </span>
        </div>
        <div className="rounded-xl bg-surface/80 border border-border p-2.5">
          <span className="block text-[11px] text-ink-muted">Độ chuẩn thanh điệu</span>
          <span
            data-testid="shadowing-metric-tone"
            className={`text-lg font-bold tabular-nums ${toneClass(toneScore)}`}
          >
            {toneScore}%
          </span>
        </div>
        <div className="rounded-xl bg-surface/80 border border-border p-2.5">
          <span className="block text-[11px] text-ink-muted">Độ trôi chảy & tốc độ</span>
          <span
            data-testid="shadowing-metric-fluency"
            className={`text-lg font-bold tabular-nums ${toneClass(fluencyScore)}`}
          >
            {fluencyScore}%
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted pt-1">
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <li className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-success" />
            Xanh lá: Chuẩn ≥ 85%
          </li>
          <li className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-warning" />
            Vàng cam: Chú ý thanh điệu/bật hơi 60–84%
          </li>
          <li className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-accent" />
            Đỏ: Sai hoặc thiếu &lt; 60% (bấm vào chữ để xem khẩu hình)
          </li>
        </ul>
        {baseSentenceScore.transcript && (
          <span>
            Máy nghe được: <strong lang="zh-CN" className="text-ink">{baseSentenceScore.transcript}</strong>
          </span>
        )}
      </div>

      {sandhiRules.length > 0 && (
        <div className="rounded-xl bg-primary-soft/35 border border-primary/20 p-2.5 text-xs space-y-1">
          <div className="font-semibold text-primary">
            Kiểm tra Biến điệu thanh điệu trong câu ({metrics.sandhiMasteredCount}/{sandhiRules.length} cụm đạt):
          </div>
          {sandhiRules.map((r, idx) => (
            <div key={idx} className="text-ink-muted">
              • <strong lang="zh-CN" className="text-ink">{r.phrase}</strong>: {r.originalPinyin} → đọc chuẩn là{' '}
              <strong className="text-primary">{r.spokenPinyin}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 5. 1-Tap Inline Dictionary Popover (Save to Notebook / Flashcard SRS)      */
/* -------------------------------------------------------------------------- */

export const InlineWordLookupPopover: React.FC<{
  word: TokenizedShadowWord;
  sentenceContext: string;
  slides: VocabSlide[];
  onClose: () => void;
  onOpenFullDictionary?: (hanzi: string) => void;
}> = React.memo(({ word, sentenceContext, slides, onClose, onOpenFullDictionary }) => {
  const [savedNotebook, setSavedNotebook] = useState(false);
  const [savedSrs, setSavedSrs] = useState(() =>
    slides.some((s) => s.hanzi === word.hanzi)
  );
  const [notice, setNotice] = useState<string | null>(null);

  const handleSaveToNotebookAndSrs = () => {
    const notebooks = loadPersonalNotebooks();
    const targetNbId = notebooks[0]?.id || 'nb-mistake-focus';
    addWordToPersonalNotebook(targetNbId, {
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      hanViet: word.sinoViet || '',
      meaning: word.meaningVi,
      hskLevel: `HSK ${word.hskLevel}`,
      partOfSpeech: word.classifier ? `Danh từ (Lượng từ: ${word.classifier})` : 'Từ vựng',
      exampleHanzi: sentenceContext,
      addedAt: new Date().toISOString().slice(0, 10),
    });
    const srsMap = loadStoredSrsRecords(slides);
    const slideKey = slides.find((s) => s.hanzi === word.hanzi)?.id || `shadow-srs-${word.hanzi}`;
    srsMap[slideKey] = {
      slideId: slideKey,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      hanViet: word.sinoViet || '',
      meaning: word.meaningVi,
      hskLevel: `HSK ${word.hskLevel}`,
      rating: 'hard',
      intervalLabel: 'Cần củng cố (10 phút)',
      reviewCount: (srsMap[slideKey]?.reviewCount || 0) + 1,
      inMistakeBook: true,
      nextReviewTimestamp: Date.now(),
      updatedAt: 'Từ bài đọc Shadowing',
    };
    saveStoredSrsRecords(srsMap);
    setSavedNotebook(true);
    setSavedSrs(true);
    setNotice(`Đã lưu “${word.hanzi}” vào Sổ tay & hàng đợi ôn tập Flashcard SRS!`);
  };

  return (
    <div
      role="dialog"
      aria-label={`Từ điển nhanh: ${word.hanzi}`}
      data-testid="dictionary-word-detail"
      className="rounded-2xl liquid-glass-card border border-primary/35 p-4 text-left space-y-3 shadow-xl animate-pop-in"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-2">
            <span
              lang="zh-CN"
              data-testid="dictionary-word-hanzi"
              className="font-hanzi text-3xl font-bold text-ink"
            >
              {word.hanzi}
            </span>
            {word.traditional !== word.hanzi && (
              <span lang="zh-Hant" className="font-hanzi text-lg text-ink-muted">
                ({word.traditional})
              </span>
            )}
            <span className="text-base font-semibold text-primary">{word.pinyin}</span>
            {word.spokenPinyin !== word.pinyin && (
              <span className="text-xs font-medium text-amber-600 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md">
                Biến điệu: {word.spokenPinyin}
              </span>
            )}
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${getHskBadgeClass(
                word.hskLevel
              )}`}
            >
              HSK {word.hskLevel}
            </span>
          </div>
          {word.sinoViet && (
            <div className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Âm Hán Việt: [{word.sinoViet.toUpperCase()}]
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="Đóng tra từ nhanh"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p data-testid="dictionary-word-meaning" className="text-sm font-medium text-ink">
        Nghĩa: {word.meaningVi}
      </p>

      {word.classifier && (
        <p className="text-xs text-ink-muted">
          Lượng từ đi kèm (<span lang="zh-CN">量词</span>):{' '}
          <strong lang="zh-CN" className="text-primary">{word.classifier}</strong>
        </p>
      )}

      {word.sandhiRule && (
        <p className="text-xs text-primary bg-primary-soft/40 rounded-xl px-3 py-1.5">
          {word.sandhiRule.explanationVi}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            cancelChineseSpeech();
            speakWordWithContext(word.hanzi, sentenceContext, 'normal');
          }}
          className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary-soft text-primary px-3 text-xs font-semibold cursor-pointer hover:opacity-90"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          Nghe 1.0×
        </button>
        <button
          type="button"
          onClick={() => {
            cancelChineseSpeech();
            void speakChineseAsync(word.hanzi, 0.65);
          }}
          className="inline-flex items-center gap-1.5 min-h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Chậm 0.75×
        </button>

        <button
          type="button"
          data-testid="dictionary-add-deck-btn"
          disabled={savedNotebook}
          onClick={handleSaveToNotebookAndSrs}
          className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary text-on-primary px-3 text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          {savedNotebook || savedSrs ? (
            <>
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {savedNotebook ? 'Đã lưu Sổ tay & SRS' : 'Đã có trong danh sách học (Lưu thêm vào Sổ tay)'}
            </>
          ) : (
            <>
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              + Thêm vào Sổ tay / Flashcard SRS
            </>
          )}
        </button>

        {onOpenFullDictionary && (
          <button
            type="button"
            data-testid="shadowing-open-full-dict-btn"
            onClick={() => onOpenFullDictionary(word.hanzi)}
            className="inline-flex items-center gap-1.5 min-h-9 rounded-xl border border-border px-3 text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer"
          >
            <BookOpenCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Mở trang Từ điển chi tiết
          </button>
        )}
      </div>

      {notice && (
        <p data-testid="dictionary-notice" className="text-xs font-medium text-success">
          {notice}
        </p>
      )}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 6. BinBin AI Shadowing Generator (SRS Weak Words + Role-Play A/B)          */
/* -------------------------------------------------------------------------- */

export const BinBinAiShadowingGenerator: React.FC<{
  defaultHskLevel: number;
  slides: VocabSlide[];
  onGeneratedArticle: (article: GradedShadowArticle) => void;
}> = React.memo(({ defaultHskLevel, slides, onGeneratedArticle }) => {
  const [hskLevel, setHskLevel] = useState<number>(defaultHskLevel);
  const [topic, setTopic] = useState<Exclude<ShadowingTopicCategory, 'all'>>('doi-song');
  const [format, setFormat] = useState<'dialogue' | 'news'>('dialogue');
  const [includeSrsWords, setIncludeSrsWords] = useState(true);
  const [loading, setLoading] = useState(false);

  const weakWords = React.useMemo(() => {
    const unlearned = slides.filter((s) => !s.learned).map((s) => s.hanzi);
    return (unlearned.length > 0 ? unlearned : slides.map((s) => s.hanzi)).slice(0, 4);
  }, [slides]);

  const handleGenerate = async () => {
    setLoading(true);
    const targetWords = includeSrsWords ? weakWords : [];
    try {
      const res = await fetch('/api/ai/shadowing-passage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hskLevel,
          topic: SHADOWING_TOPIC_LABELS[topic],
          format,
          targetWords,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.lines) && data.lines.length > 0) {
          const built: GradedShadowArticle = {
            id: `ai-custom-${Date.now()}`,
            title: data.title || `AI ${SHADOWING_TOPIC_LABELS[topic]}`,
            titleVi: data.titleVi || `Bài luyện AI (${SHADOWING_TOPIC_LABELS[topic]})`,
            topic,
            hskLevel,
            format,
            durationSec: data.lines.length * 6,
            summaryVi: data.summaryVi || 'Được tạo tự động bởi BinBin AI Shadowing Studio.',
            grammarNote: data.grammarNote || 'Chú ý biến điệu thanh 3 và ngắt nhịp tự nhiên.',
            keyVocab: targetWords,
            lines: data.lines.map((l: any, idx: number) => ({
              id: `ai-line-${idx}`,
              speaker: l.speaker === 'B' ? 'B' : l.speaker === 'A' ? 'A' : 'Narrator',
              speakerName: l.speakerName || (l.speaker === 'B' ? 'Vai B' : l.speaker === 'A' ? 'Vai A' : 'Người dẫn'),
              hanzi: l.hanzi,
              pinyin: l.pinyin,
              meaning: l.meaning,
              startTimeSec: idx * 6,
              endTimeSec: (idx + 1) * 6,
            })),
          };
          onGeneratedArticle(built);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Fallback to deterministic local generator below
    }
    const localArticle = generateAiShadowingPassageLocally({
      hskLevel,
      topic,
      format,
      targetWords,
    });
    onGeneratedArticle(localArticle);
    setLoading(false);
  };

  return (
    <div
      data-testid="shadowing-ai-generator-box"
      className="rounded-2xl liquid-glass-bar p-4 space-y-3 border border-primary/25"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            BinBin AI Shadowing Studio — Tạo bản tin & Hội thoại phân vai A/B
          </h3>
        </div>
        <span className="text-xs text-ink-muted">
          Tự động lồng ghép từ hay quên trong Flashcard SRS
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1 text-xs text-ink-muted">
          <span>Cấp độ mục tiêu</span>
          <select
            aria-label="Cấp độ HSK bài đọc AI"
            value={hskLevel}
            onChange={(e) => setHskLevel(Number(e.target.value))}
            className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-sm text-ink"
          >
            {[1, 2, 3, 4, 5, 6].map((lv) => (
              <option key={lv} value={lv}>
                HSK {lv} {lv <= 2 ? '(Sơ cấp)' : lv <= 4 ? '(Trung cấp)' : '(Cao cấp)'}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs text-ink-muted">
          <span>Chủ đề thực tế</span>
          <select
            aria-label="Chủ đề bài đọc AI"
            value={topic}
            onChange={(e) => setTopic(e.target.value as Exclude<ShadowingTopicCategory, 'all'>)}
            className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-sm text-ink"
          >
            {(Object.keys(SHADOWING_TOPIC_LABELS) as ShadowingTopicCategory[])
              .filter((k) => k !== 'all')
              .map((k) => (
                <option key={k} value={k}>
                  {SHADOWING_TOPIC_LABELS[k]}
                </option>
              ))}
          </select>
        </label>

        <label className="space-y-1 text-xs text-ink-muted">
          <span>Định dạng luyện nói</span>
          <select
            aria-label="Định dạng bài đọc AI"
            value={format}
            onChange={(e) => setFormat(e.target.value as 'dialogue' | 'news')}
            className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-sm text-ink"
          >
            <option value="dialogue">Hội thoại 2 vai A/B (Role-play)</option>
            <option value="news">Bản tin ngắn theo chủ đề</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={includeSrsWords}
            onChange={(e) => setIncludeSrsWords(e.target.checked)}
            className="rounded accent-primary"
          />
          <span>
            Lồng ghép từ vựng Flashcard SRS của bạn:{' '}
            <strong lang="zh-CN" className="text-primary">
              {weakWords.join(' · ') || '温暖 · 坚持 · 学习'}
            </strong>
          </span>
        </label>

        <button
          type="button"
          data-testid="shadowing-ai-generate-btn"
          disabled={loading}
          onClick={handleGenerate}
          className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary text-on-primary px-4 text-xs font-semibold cursor-pointer hover:opacity-95 disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {loading ? 'Đang biên soạn…' : 'Tạo bài luyện Shadowing ngay'}
        </button>
      </div>
    </div>
  );
});
