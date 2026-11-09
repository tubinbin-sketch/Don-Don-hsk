import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import { alignPinyinToChars, compactChineseSentence } from '../utils/lessonInsights';
import { Dialog } from './ui/Dialog';

export interface WorksheetPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  slides: VocabSlide[];
}

const BOXES_PER_ROW = 10;
const TRACE_BOXES = 3;

/** One 米字格 box drawn for paper: fixed colours, independent of the app theme. */
function GridBox({ char, variant }: { char?: string; variant: 'model' | 'trace' | 'empty' }) {
  return (
    <svg viewBox="0 0 100 100" className="ws-box" aria-hidden="true">
      <rect x="0.75" y="0.75" width="98.5" height="98.5" fill="#fff" stroke="#C2410C" strokeWidth="1.5" />
      <g stroke="#E8B4A0" strokeWidth="0.9" strokeDasharray="4 3">
        <line x1="50" y1="0" x2="50" y2="100" />
        <line x1="0" y1="50" x2="100" y2="50" />
        <line x1="0" y1="0" x2="100" y2="100" />
        <line x1="100" y1="0" x2="0" y2="100" />
      </g>
      {char && variant !== 'empty' && (
        <text
          x="50"
          y="52"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="74"
          fontFamily="'Noto Serif SC','Noto Sans SC','Songti SC',serif"
          fill={variant === 'model' ? '#1C1917' : '#D6D3D1'}
        >
          {char}
        </text>
      )}
    </svg>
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

export const WorksheetPreviewModal: React.FC<WorksheetPreviewModalProps> = ({ isOpen, onClose, slides }) => {
  const [withAnswers, setWithAnswers] = useState(false);
  const [withPinyin, setWithPinyin] = useState(true);

  // Each unique character gets one practice row.
  const charRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: { char: string; pinyin: string; word: string; strokes: number }[] = [];
    for (const s of slides) {
      const chars: string[] = Array.from(String(s.hanzi)).filter((c: string) => /[㐀-鿿]/.test(c));
      const syl = alignPinyinToChars(s.pinyin, chars.length);
      chars.forEach((c, i) => {
        if (seen.has(c)) return;
        seen.add(c);
        const meta = s.characters.find((x) => x.char === c);
        rows.push({ char: c, pinyin: syl?.[i] || meta?.pinyin || '', word: s.hanzi, strokes: meta?.strokeCount || 0 });
      });
    }
    return rows;
  }, [slides]);

  const exercises = useMemo(() => {
    const withExample = slides.filter((s) => s.exampleHanzi && compactChineseSentence(s.exampleHanzi).includes(s.hanzi));
    const fill = withExample.slice(0, 5).map((s) => ({
      sentence: compactChineseSentence(s.exampleHanzi).replace(s.hanzi, '＿＿＿＿'),
      hint: `${s.pinyin} · ${s.meaning}`,
      answer: s.hanzi,
    }));
    const order = slides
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
    const translate = slides
      .filter((s) => s.exampleMeaning && s.exampleHanzi)
      .slice(5, 8)
      .map((s) => ({ vi: s.exampleMeaning, word: s.hanzi, answer: compactChineseSentence(s.exampleHanzi) }));
    return { fill, order, translate, bank: stableShuffle(fill.map((f) => f.answer), 3) };
  }, [slides]);

  // Print only the sheet. The dialog is position:fixed, which browsers repeat on
  // every printed page, so a static copy of the sheet is placed directly under
  // <body> for the print and the app is hidden.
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
    // Safari may not fire afterprint when the dialog is cancelled.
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
    <Dialog isOpen={isOpen} onClose={onClose} labelledBy="worksheet-modal-title" maxWidthClass="max-w-5xl" testId="worksheet-a4-modal">
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-3xl glass-popover">
        {/* Toolbar (not printed) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileDown className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="worksheet-modal-title" className="text-sm font-semibold text-ink">
                Phiếu luyện viết A4 · {charRows.length} chữ / {slides.length} từ
              </h2>
              <p className="text-xs text-ink-muted">Xem trước đúng như bản in. Chọn “Lưu dưới dạng PDF” trong hộp in để xuất file.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm text-ink cursor-pointer">
              <input type="checkbox" checked={withPinyin} onChange={(e) => setWithPinyin(e.target.checked)} className="h-4 w-4 accent-[var(--token-primary)]" />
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
              In / Lưu PDF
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
                  Phiếu luyện viết chữ Hán <span lang="zh-CN">汉字练习</span>
                </h1>
              </div>
              <div className="ws-meta">
                <div>Họ tên: ________________________</div>
                <div>Lớp: __________ Ngày: {today}</div>
              </div>
            </div>

            <section data-testid="worksheet-vocab-summary-table">
              <h2 className="ws-h2">I. Từ vựng ({slides.length} từ)</h2>
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Chữ Hán</th>
                    {withPinyin && <th>Pinyin</th>}
                    <th>Hán Việt</th>
                    <th>Nghĩa</th>
                  </tr>
                </thead>
                <tbody>
                  {slides.map((s, idx) => (
                    <tr key={`tbl-${s.id}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td lang="zh-CN" className="ws-hz">{s.hanzi}</td>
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
                II. Luyện viết trên ô <span lang="zh-CN">米字格</span> — 1 ô mẫu, {TRACE_BOXES} ô tô, còn lại tự viết
              </h2>
              <div className="ws-rows">
                {charRows.map((row) => (
                  <div key={row.char} className="ws-row" data-testid={`worksheet-row-${row.char}`}>
                    <div className="ws-row-label">
                      {withPinyin && <span className="ws-py">{row.pinyin}</span>}
                      <span className="ws-sub">
                        {row.word}
                        {row.strokes ? ` · ${row.strokes} nét` : ''}
                      </span>
                    </div>
                    <div className="ws-boxes">
                      {Array.from({ length: BOXES_PER_ROW }).map((_, i) => (
                        <GridBox key={i} char={row.char} variant={i === 0 ? 'model' : i <= TRACE_BOXES ? 'trace' : 'empty'} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section data-testid="worksheet-practice-exercises-section" className="ws-break">
              <h2 className="ws-h2">III. Bài tập</h2>
              {exercises.fill.length > 0 && (
                <div className="ws-block">
                  <h3 className="ws-h3">1. Chọn từ trong khung điền vào chỗ trống</h3>
                  <div className="ws-bank" lang="zh-CN">{exercises.bank.join('　　')}</div>
                  <ol className="ws-list">
                    {exercises.fill.map((f, i) => (
                      <li key={i}>
                        <span lang="zh-CN" className="ws-hz">{f.sentence}</span>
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
                        <span lang="zh-CN" className="ws-hz">{o.tokens.join(' / ')}</span>
                        <div className="ws-line" />
                        {withAnswers && <span className="ws-answer" lang="zh-CN">{o.answer}</span>}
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
                        {withAnswers && <span className="ws-answer" lang="zh-CN">{t.answer}</span>}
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
