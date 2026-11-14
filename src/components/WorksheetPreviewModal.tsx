import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, Layers, Printer, Sparkles, X } from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import {
  alignHanVietToChars,
  alignPinyinToChars,
  compactChineseSentence,
} from '../utils/lessonInsights';
import { fetchHanziWriterCharacter } from '../utils/chineseEngine';
import { Dialog } from './ui/Dialog';

export interface WorksheetPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  slides: VocabSlide[];
  activeSlide?: VocabSlide | null;
}

/** 8 progressively fading 米字格 practice boxes after the bold model box */
const FADING_MIZIGE_OPACITIES = [0.62, 0.5, 0.38, 0.28, 0.2, 0.14, 0.08, 0.04];

/** One 米字格 box drawn for paper: fixed colours, independent of the app theme. */
function GridBox({
  char,
  variant,
  fadeOpacity = 0.25,
  stepLabel,
}: {
  char?: string;
  variant: 'model' | 'fade' | 'empty';
  fadeOpacity?: number;
  stepLabel?: string;
}) {
  return (
    <svg viewBox="0 0 100 100" className="ws-box" aria-hidden="true">
      <rect
        x="0.75"
        y="0.75"
        width="98.5"
        height="98.5"
        fill="#fff"
        stroke={variant === 'model' ? '#9A3412' : '#C2410C'}
        strokeWidth={variant === 'model' ? '2' : '1.4'}
      />
      <g stroke="#E8B4A0" strokeWidth="0.85" strokeDasharray="4 3">
        <line x1="50" y1="0" x2="50" y2="100" />
        <line x1="0" y1="50" x2="100" y2="50" />
        <line x1="0" y1="0" x2="100" y2="100" />
        <line x1="100" y1="0" x2="0" y2="100" />
      </g>
      {char && variant !== 'empty' && (
        <text
          x="50"
          y="53"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="74"
          fontFamily="'Kaiti SC','STKaiti','KaiTi','Noto Serif SC','Noto Sans SC',serif"
          fill="#1C1917"
          fillOpacity={variant === 'model' ? 1 : fadeOpacity}
        >
          {char}
        </text>
      )}
      {stepLabel && (
        <text
          x="6"
          y="14"
          fontSize="11"
          fontFamily="monospace"
          fontWeight="700"
          fill="#9A3412"
          fillOpacity="0.65"
        >
          {stepLabel}
        </text>
      )}
    </svg>
  );
}

/** Mini box showing cumulative stroke progression step (1..k strokes) */
function StrokeProgressionBox({
  char,
  strokes,
  upToStroke,
  isHanziWriterCoords,
}: {
  char: string;
  strokes: string[];
  upToStroke: number;
  isHanziWriterCoords: boolean;
}) {
  const visibleStrokes = strokes.slice(0, upToStroke);
  return (
    <div
      className="inline-flex flex-col items-center gap-0.5"
      title={`Nét ${upToStroke}/${strokes.length || upToStroke}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-8 h-8 sm:w-9 sm:h-9 rounded border border-amber-700/35 bg-white shrink-0"
        aria-hidden="true"
      >
        <line x1="50" y1="0" x2="50" y2="100" stroke="#F3D5C8" strokeWidth="0.8" strokeDasharray="3 2" />
        <line x1="0" y1="50" x2="100" y2="50" stroke="#F3D5C8" strokeWidth="0.8" strokeDasharray="3 2" />
        {visibleStrokes.length > 0 ? (
          isHanziWriterCoords ? (
            <g transform="translate(0, 88) scale(0.0976, -0.0976)">
              { strokes.map((d, idx) => (
                <path key={`bg-${idx}`} d={d} fill="#F5F5F4" />
              ))}
              {visibleStrokes.map((d, idx) => (
                <path
                  key={`st-${idx}`}
                  d={d}
                  fill={idx === visibleStrokes.length - 1 ? '#C2410C' : '#1C1917'}
                />
              ))}
            </g>
          ) : (
            <g>
              {visibleStrokes.map((d, idx) => (
                <path
                  key={`st-${idx}`}
                  d={d}
                  fill="none"
                  stroke={idx === visibleStrokes.length - 1 ? '#C2410C' : '#1C1917'}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </g>
          )
        ) : (
          <text
            x="50"
            y="53"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="64"
            fontFamily="'Kaiti SC','STKaiti','Noto Serif SC',serif"
            fill="#1C1917"
            fillOpacity={Math.min(1, 0.25 + (upToStroke / 6) * 0.75)}
          >
            {char}
          </text>
        )}
      </svg>
      <span className="text-[9px] font-mono text-stone-500 leading-none">#{upToStroke}</span>
    </div>
  );
}

/** Deterministic shuffle so preview and print show the same order. */
function stableShuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let x = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 16807) % 2147483647;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.join('') === list.join('') && out.length > 1) out.reverse();
  return out;
}

export const WorksheetPreviewModal: React.FC<WorksheetPreviewModalProps> = ({
  isOpen,
  onClose,
  slides,
  activeSlide,
}) => {
  const [scope, setScope] = useState<'current' | 'all'>('all');
  const [withAnswers, setWithAnswers] = useState(false);
  const [withPinyin, setWithPinyin] = useState(true);
  const [hydratedStrokesMap, setHydratedStrokesMap] = useState<Record<string, string[]>>({});

  const targetSlides = useMemo(() => {
    if (scope === 'current' && activeSlide) {
      return [activeSlide];
    }
    return slides;
  }, [scope, activeSlide, slides]);

  // Hydrate real stroke order vectors for displayed characters when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const uniqueChars = new Set<string>();
    for (const s of targetSlides) {
      for (const c of Array.from(String(s.hanzi))) {
        if (/[㐀-鿿]/.test(c)) uniqueChars.add(c);
      }
    }
    uniqueChars.forEach((ch) => {
      if (hydratedStrokesMap[ch]) return;
      void fetchHanziWriterCharacter(ch).then((data) => {
        const strokes = data?.hanziWriterStrokes || data?.strokes;
        if (cancelled || !strokes?.length) return;
        setHydratedStrokesMap((prev) => ({ ...prev, [ch]: strokes }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, targetSlides]);

  // Each unique character gets one comprehensive practice row.
  const charRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: {
      char: string;
      pinyin: string;
      hanViet: string;
      meaning: string;
      word: string;
      strokes: number;
      strokePaths: string[];
      isHanziWriterCoords: boolean;
    }[] = [];

    for (const s of targetSlides) {
      const chars: string[] = Array.from(String(s.hanzi)).filter((c: string) => /[㐀-鿿]/.test(c));
      const syl = alignPinyinToChars(s.pinyin, chars.length);
      const hv = alignHanVietToChars(s.hanViet, chars.length);
      chars.forEach((c, i) => {
        if (seen.has(c)) return;
        seen.add(c);
        const meta = s.characters.find((x) => x.char === c);
        const hwStrokes = hydratedStrokesMap[c] || meta?.hanziWriterStrokes || [];
        const fallbackStrokes = meta?.strokes || [];
        const strokePaths = hwStrokes.length > 0 ? hwStrokes : fallbackStrokes;
        rows.push({
          char: c,
          pinyin: syl?.[i] || meta?.pinyin || s.pinyin || '',
          hanViet: (hv?.[i] || s.hanViet || '').toUpperCase(),
          meaning: s.meaning,
          word: s.hanzi,
          strokes: strokePaths.length || meta?.strokeCount || 5,
          strokePaths,
          isHanziWriterCoords: hwStrokes.length > 0,
        });
      });
    }
    return rows;
  }, [targetSlides, hydratedStrokesMap]);

  const exercises = useMemo(() => {
    const sourceSlides = targetSlides.length >= 3 ? targetSlides : slides;
    const withExample = sourceSlides.filter(
      (s) => s.exampleHanzi && compactChineseSentence(s.exampleHanzi).includes(s.hanzi)
    );
    const fill = withExample.slice(0, 5).map((s) => ({
      sentence: compactChineseSentence(s.exampleHanzi).replace(s.hanzi, '＿＿＿＿'),
      hint: `${s.pinyin} · ${s.meaning}`,
      answer: s.hanzi,
    }));
    const order = sourceSlides
      .filter((s) => {
        const t = s.exampleHanzi.trim().split(/\s+/);
        return t.length >= 3 && t.length <= 9;
      })
      .slice(0, 3)
      .map((s, i) => {
        const tokens = s.exampleHanzi
          .trim()
          .split(/\s+/)
          .map((t) => t.replace(/[。！？，、]+$/, ''))
          .filter(Boolean);
        return { tokens: stableShuffle(tokens, i + 7), answer: compactChineseSentence(s.exampleHanzi) };
      });
    const translate = sourceSlides
      .filter((s) => s.exampleMeaning && s.exampleHanzi)
      .slice(0, 3)
      .map((s) => ({
        vi: s.exampleMeaning,
        word: s.hanzi,
        answer: compactChineseSentence(s.exampleHanzi),
      }));
    return { fill, order, translate, bank: stableShuffle(fill.map((f) => f.answer), 3) };
  }, [targetSlides, slides]);

  const sheetRef = React.useRef<HTMLElement>(null);
  const print = () => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    document.getElementById('worksheet-print-root')?.remove();
    const root = document.createElement('div');
    root.id = 'worksheet-print-root';
    root.appendChild(sheet.cloneNode(true));
    document.body.appendChild(root);
    document.documentElement.classList.add('worksheet-printing');
    const done = () => {
      document.documentElement.classList.remove('worksheet-printing');
      root.remove();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
    window.setTimeout(done, 1500);
  };

  useEffect(
    () => () => {
      document.documentElement.classList.remove('worksheet-printing');
      document.getElementById('worksheet-print-root')?.remove();
    },
    []
  );

  const today = new Date().toLocaleDateString('vi-VN');

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="worksheet-modal-title"
      maxWidthClass="max-w-5xl"
      testId="worksheet-a4-modal"
    >
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-3xl glass-popover">
        {/* Toolbar (not printed) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileDown className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="worksheet-modal-title" className="text-sm font-semibold text-ink">
                Phiếu luyện viết A4 chuẩn <span lang="zh-CN">米字格</span> · {charRows.length} chữ /{' '}
                {targetSlides.length} từ
              </h2>
              <p className="text-xs text-ink-muted">
                Hiển thị Chữ Hán mẫu, Pinyin, Hán Việt, Thứ tự từng nét và 8 ô vuông 米字格 mờ dần.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Toggle: Từ đang học vs Toàn bộ danh sách 27 từ */}
            {activeSlide && (
              <div
                role="group"
                aria-label="Phạm vi xuất phiếu tập viết A4"
                className="inline-flex items-center rounded-xl bg-surface-2 border border-border p-1"
              >
                <button
                  type="button"
                  data-testid="worksheet-scope-current"
                  onClick={() => setScope('current')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    scope === 'current'
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Từ đang học ({activeSlide.hanzi})</span>
                </button>
                <button
                  type="button"
                  data-testid="worksheet-scope-all"
                  onClick={() => setScope('all')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    scope === 'all'
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Toàn bộ bài học ({slides.length} từ)</span>
                </button>
              </div>
            )}

            <label className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={withPinyin}
                onChange={(e) => setWithPinyin(e.target.checked)}
                className="h-4 w-4 accent-[var(--token-primary)]"
              />
              Pinyin
            </label>
            <label className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                data-testid="worksheet-answers-toggle"
                checked={withAnswers}
                onChange={(e) => setWithAnswers(e.target.checked)}
                className="h-4 w-4 accent-[var(--token-primary)]"
              />
              Kèm đáp án
            </label>
            <button
              type="button"
              data-testid="print-worksheet-confirm-btn"
              onClick={print}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              In / Lưu PDF A4
            </button>
            <button
              type="button"
              data-testid="close-worksheet-modal-btn"
              onClick={onClose}
              aria-label="Đóng phiếu"
              className="grid h-10 w-10 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Paper preview */}
        <div className="flex-1 overflow-auto bg-surface-2/60 p-3 sm:p-6">
          <article ref={sheetRef} className="print-a4-worksheet ws-sheet mx-auto" lang="vi">
            <div className="ws-header">
              <div>
                <div className="ws-brand">
                  Don Don HSK · <span lang="zh-CN">咚咚汉语</span>
                </div>
                <h1 className="ws-title">
                  Phiếu luyện viết chữ Hán A4 <span lang="zh-CN">米字格汉字练习</span>
                </h1>
              </div>
              <div className="ws-meta">
                <div>Họ tên: ________________________</div>
                <div>Lớp: __________ Ngày: {today}</div>
              </div>
            </div>

            <section data-testid="worksheet-vocab-summary-table">
              <h2 className="ws-h2">
                I. Bảng từ vựng ({targetSlides.length} từ ·{' '}
                {scope === 'current' ? `Từ trọng tâm: ${activeSlide?.hanzi}` : `Trọn bộ ${slides.length} từ trong bài`})
              </h2>
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Chữ Hán</th>
                    {withPinyin && <th>Pinyin</th>}
                    <th>Hán Việt</th>
                    <th>Nghĩa tiếng Việt</th>
                  </tr>
                </thead>
                <tbody>
                  {targetSlides.map((s, idx) => (
                    <tr key={`tbl-${s.id}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td lang="zh-CN" className="ws-hz">
                        {s.hanzi}
                      </td>
                      {withPinyin && <td>{s.pinyin}</td>}
                      <td className="ws-upper">{s.hanViet}</td>
                      <td>{s.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section data-testid="worksheet-grid-section">
              <h2 className="ws-h2">
                II. Luyện viết theo thứ tự từng nét &amp; 8 ô vuông <span lang="zh-CN">米字格</span> mờ dần
              </h2>
              <div className="ws-rows space-y-3">
                {charRows.map((row) => {
                  const totalSteps = Math.min(12, Math.max(1, row.strokePaths.length || row.strokes || 4));
                  const stepIndices = Array.from({ length: totalSteps }, (_, idx) => idx + 1);
                  return (
                    <div
                      key={row.char}
                      className="ws-row rounded-xl border border-stone-300/80 p-2.5 bg-white"
                      data-testid={`worksheet-row-${row.char}`}
                    >
                      {/* Top Strip: Character metadata + Stroke-by-stroke progression */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-stone-200">
                        <div className="flex items-center gap-2.5">
                          <span
                            lang="zh-CN"
                            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-50 border border-amber-700/30 font-hanzi text-2xl font-bold text-stone-900"
                          >
                            {row.char}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-stone-900">
                              {withPinyin && <span className="text-amber-800">{row.pinyin}</span>}
                              {row.hanViet && (
                                <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] tracking-wider uppercase">
                                  {row.hanViet}
                                </span>
                              )}
                              <span className="text-stone-600 font-medium">· {row.meaning}</span>
                            </div>
                            <div className="text-[11px] text-stone-500">
                              Từ vựng: <strong lang="zh-CN">{row.word}</strong> · Tổng số nét: <strong>{row.strokes} nét</strong>
                            </div>
                          </div>
                        </div>

                        {/* Stroke-by-stroke progression */}
                        <div
                          data-testid={`worksheet-stroke-progression-${row.char}`}
                          className="flex flex-wrap items-center gap-1"
                          aria-label={`Thứ tự từng nét của chữ ${row.char}`}
                        >
                          <span className="text-[10px] font-semibold text-stone-500 mr-1">
                            Thứ tự nét:
                          </span>
                          {stepIndices.map((stepNo) => (
                            <StrokeProgressionBox
                              key={stepNo}
                              char={row.char}
                              strokes={row.strokePaths}
                              upToStroke={stepNo}
                              isHanziWriterCoords={row.isHanziWriterCoords}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Bottom Strip: 1 Model Hanzi Box + 8 Progressively Fading 米字格 Boxes */}
                      <div
                        className="ws-boxes"
                        data-testid={`worksheet-mizige-8boxes-${row.char}`}
                      >
                        {/* 1. Chữ Hán mẫu */}
                        <GridBox char={row.char} variant="model" stepLabel="Mẫu" />
                        {/* 2..9. 8 ô vuông 米字格 mờ dần */}
                        {FADING_MIZIGE_OPACITIES.map((fadeOpacity, idx) => (
                          <GridBox
                            key={idx}
                            char={row.char}
                            variant="fade"
                            fadeOpacity={fadeOpacity}
                            stepLabel={`${idx + 1}`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section data-testid="worksheet-practice-exercises-section" className="ws-break">
              <h2 className="ws-h2">III. Bài tập vận dụng</h2>
              {exercises.fill.length > 0 && (
                <div className="ws-block">
                  <h3 className="ws-h3">1. Chọn từ trong khung điền vào chỗ trống</h3>
                  <div className="ws-bank" lang="zh-CN">
                    {exercises.bank.join('　　')}
                  </div>
                  <ol className="ws-list">
                    {exercises.fill.map((f, i) => (
                      <li key={i}>
                        <span lang="zh-CN" className="ws-hz">
                          {f.sentence}
                        </span>
                        {withAnswers && <span className="ws-answer"> → {f.answer}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {exercises.order.length > 0 && (
                <div className="ws-block">
                  <h3 className="ws-h3">2. Sắp xếp thành câu đúng</h3>
                  <ol className="ws-list">
                    {exercises.order.map((o, i) => (
                      <li key={i}>
                        <span lang="zh-CN" className="ws-hz">
                          {o.tokens.join(' / ')}
                        </span>
                        <div className="ws-line" />
                        {withAnswers && (
                          <span className="ws-answer" lang="zh-CN">
                            {o.answer}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {exercises.translate.length > 0 && (
                <div className="ws-block">
                  <h3 className="ws-h3">3. Dịch sang tiếng Trung (dùng từ gợi ý)</h3>
                  <ol className="ws-list">
                    {exercises.translate.map((t, i) => (
                      <li key={i}>
                        {t.vi} <span className="ws-sub">({t.word})</span>
                        <div className="ws-line" />
                        {withAnswers && (
                          <span className="ws-answer" lang="zh-CN">
                            {t.answer}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          </article>
        </div>
      </div>
    </Dialog>
  );
};
