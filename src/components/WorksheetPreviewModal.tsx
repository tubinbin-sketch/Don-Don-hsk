import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import {
  alignHanVietToChars,
  alignPinyinToChars,
  compactChineseSentence,
} from '../utils/lessonInsights';
import { fetchHanziWriterCharacter } from '../utils/chineseEngine';
import { Dialog } from './ui/Dialog';
import './worksheet.css';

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

/** The same cumulative outlines and coordinates as the dictionary. */
const StrokeProgression = React.memo(function StrokeProgression({ paths }: { paths: string[] }) {
  return paths.map((path, index) => (
    <li key={index} className="ws-step" aria-label={`Nét ${index + 1}`}>
      <svg viewBox="0 0 1024 1024" aria-hidden="true">
        <path d="M 512 0 V 1024 M 0 512 H 1024" stroke="#F3D5C8" strokeWidth="8" strokeDasharray="30 20" />
        <g transform="translate(0 900) scale(1 -1)">
          {index > 0 && <path d={paths.slice(0, index).join(' ')} fill="#1C1917" />}
          <path d={path} fill="#C2410C" />
        </g>
      </svg>
      <span aria-hidden="true">{index + 1}</span>
    </li>
  ));
});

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
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [withAnswers, setWithAnswers] = useState(false);
  const [withPinyin, setWithPinyin] = useState(true);
  const [pathsByChar, setPathsByChar] = useState<Record<string, string[]>>({});
  const [retry, setRetry] = useState(0);
  const current = scope === 'current' && activeSlide ? activeSlide : slides.length === 1 ? slides[0] : null;
  const fourChars = current?.hanzi.match(/\p{Script=Han}/gu)?.length === 4;
  const targetSlides = useMemo(() => current ? [current] : slides, [current, slides]);

  const charRows = useMemo(() => {
    const seen = new Set<string>();
    return targetSlides.flatMap(slide => {
      const chars = Array.from(slide.hanzi).filter(c => /\p{Script=Han}/u.test(c));
      const readings = alignPinyinToChars(slide.pinyin, chars.length);
      const hanViet = alignHanVietToChars(slide.hanViet, chars.length);
      return chars.flatMap((char, index) => {
        if (seen.has(char)) return [];
        seen.add(char);
        const meta = slide.characters.find(item => item.char === char);
        return [{
          char, word: slide.hanzi, meaning: slide.meaning,
          pinyin: readings?.[index] || meta?.pinyin || '',
          hanViet: hanViet?.[index] || '',
        }];
      });
    });
  }, [targetSlides]);

  // Limit simultaneous lookups for custom decks. Send one React update per batch.
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const load = async () => {
      for (let i = 0; i < charRows.length && !cancelled; i += 8) {
        const batch = await Promise.all(charRows.slice(i, i + 8).map(async ({ char }) => {
          const data = await fetchHanziWriterCharacter(char);
          return [char, data.hanziWriterStrokes ?? []] as const;
        }));
        if (!cancelled) setPathsByChar(prev => ({ ...prev, ...Object.fromEntries(batch) }));
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [isOpen, charRows, retry]);

  const pending = charRows.filter(({ char }) => !pathsByChar[char]).length;
  const missing = charRows.filter(({ char }) => pathsByChar[char]?.length === 0).length;
  const retryMissing = () => {
    setPathsByChar(prev => Object.fromEntries(Object.entries(prev).filter(([, paths]) => paths.length)));
    setRetry(n => n + 1);
  };

  const exercises = useMemo(() => {
    const sourceSlides = current ? [] : targetSlides;
    const withExample = sourceSlides.filter(
      (s) => s.exampleHanzi && compactChineseSentence(s.exampleHanzi).includes(s.hanzi)
    );
    const used = new Set<string>();
    const pick = (items: VocabSlide[], count: number) => {
      const fresh = items.filter(s => !used.has(s.hanzi));
      const selected = [...fresh, ...items.filter(s => used.has(s.hanzi))].slice(0, count);
      for (const slide of selected) used.add(slide.hanzi);
      return selected;
    };
    const fill = pick(withExample, 5).map((s) => ({
      sentence: compactChineseSentence(s.exampleHanzi).replace(s.hanzi, '＿＿＿＿'),
      answer: s.hanzi,
      hint: s.exampleMeaning || s.meaning,
    }));
    const order = pick(sourceSlides.filter((s) => {
      const t = s.exampleHanzi.trim().split(/\s+/);
      return t.length >= 3 && t.length <= 9;
    }), 3).map((s, i) => {
      const tokens = s.exampleHanzi
        .trim()
        .split(/\s+/)
        .map((t) => t.replace(/[。！？，、]+$/, ''))
        .filter(Boolean);
      return { tokens: stableShuffle(tokens, i + 7), answer: compactChineseSentence(s.exampleHanzi) };
    });
    const translate = pick(sourceSlides.filter(s => s.exampleMeaning && s.exampleHanzi), 3)
      .map((s) => ({
        vi: s.exampleMeaning,
        word: s.hanzi,
        answer: compactChineseSentence(s.exampleHanzi),
      }));
    return { fill, order, translate, bank: stableShuffle(fill.map((f) => f.answer), 3) };
  }, [targetSlides, current]);

  const sheetRef = React.useRef<HTMLElement>(null);
  // Ctrl+P and the toolbar share the same paper layout. Wait for afterprint:
  // a fixed timeout can remove longer worksheets while the dialog is still open.
  useEffect(() => {
    if (!isOpen) return;
    let root: HTMLDivElement | undefined;
    const prepare = () => {
      if (root || !sheetRef.current) return;
      root = document.createElement('div');
      root.id = 'worksheet-print-root';
      root.appendChild(sheetRef.current.cloneNode(true));
      document.body.appendChild(root);
      document.documentElement.classList.add('worksheet-printing');
    };
    const done = () => {
      if (!root) return;
      root.remove();
      root = undefined;
      document.documentElement.classList.remove('worksheet-printing');
    };
    window.addEventListener('beforeprint', prepare);
    window.addEventListener('afterprint', done);
    return () => {
      window.removeEventListener('beforeprint', prepare);
      window.removeEventListener('afterprint', done);
      done();
    };
  }, [isOpen]);

  const print = async () => {
    await document.fonts.ready;
    if (sheetRef.current) window.print();
  };

  const today = new Date().toLocaleDateString('vi-VN');

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="worksheet-modal-title"
      maxWidthClass="max-w-5xl"
      testId="worksheet-a4-modal"
    >
      <div className="ws-dialog glass-popover">
        <div className="no-print ws-tools">
          <div className="ws-heading">
            <div>
              <h2 id="worksheet-modal-title">Phiếu viết A4</h2>
              <p>{charRows.length} chữ · {targetSlides.length} từ</p>
            </div>
            <button type="button" data-testid="print-worksheet-confirm-btn" className="ws-print"
              onClick={print} disabled={Boolean(pending)} title="In hoặc lưu PDF A4">
              <Printer size={17} aria-hidden="true" /> In / PDF
            </button>
            <button type="button" data-testid="close-worksheet-modal-btn" onClick={onClose}
              aria-label="Đóng phiếu" data-autofocus="true"><X size={20} aria-hidden="true" /></button>
          </div>
          {activeSlide && slides.length > 1 && (
            <div className="ws-scope" role="group" aria-label="Phạm vi phiếu tập viết">
              <button type="button" data-testid="worksheet-scope-current" aria-pressed={scope === 'current'}
                onClick={() => setScope('current')}>
                Từ đang học <span lang="zh-Hans">{activeSlide.hanzi}</span>
              </button>
              <button type="button" data-testid="worksheet-scope-all" aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}>Cả bộ ({slides.length} từ)</button>
            </div>
          )}
          <div className="ws-options">
            <label>
              <input type="checkbox" checked={withPinyin} onChange={e => setWithPinyin(e.target.checked)} />
              Pinyin
            </label>
            <label>
              <input type="checkbox" data-testid="worksheet-answers-toggle"
                checked={withAnswers} onChange={e => setWithAnswers(e.target.checked)} />
              Kèm đáp án
            </label>
          </div>
          {(pending > 0 || missing > 0) && (
            <div className="ws-loading" role="status">
              {pending > 0 ? 'Đang tải mẫu viết…' : (
                <>Thiếu mẫu nét cho {missing} chữ. Vẫn có thể in ô tập viết.
                  <button type="button" onClick={retryMissing}>Thử lại</button>
                </>
              )}
            </div>
          )}
        </div>
        <div className="ws-preview" tabIndex={0} role="region" aria-label="Xem trước phiếu tập viết"
          key={current ? current.id : 'all'}>
          <article ref={sheetRef} lang="vi"
            className={`print-a4-worksheet ws-sheet${current ? ' ws-single' : ''}${fourChars ? ' ws-long' : ''}`}>
            <div className="ws-header">
              <div>
                <div className="ws-brand">Don Don HSK · <span lang="zh-Hans">米字格</span></div>
                <h1 className="ws-title">Phiếu luyện viết chữ Hán</h1>
              </div>
              <div className="ws-meta">
                <div>Họ tên <span /></div>
                <div>Lớp <span /> Ngày {today}</div>
              </div>
            </div>
            <section data-testid="worksheet-vocab-summary-table">
              <h2 className="ws-h2">I. Từ vựng · {targetSlides.length} từ</h2>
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
                      <td className="ws-index">{idx + 1}</td>
                      <td lang="zh-CN" className="ws-hz">
                        {s.hanzi}
                      </td>
                      {withPinyin && <td className="ws-reading" lang="zh-Latn-pinyin">{s.pinyin}</td>}
                      <td className="ws-upper">{s.hanViet}</td>
                      <td className="ws-meaning">{s.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section data-testid="worksheet-grid-section">
              <h2 className="ws-h2">II. Thứ tự nét và luyện viết</h2>
              <p className="ws-instruction">Theo nét màu cam từ trái sang phải, rồi tô 8 ô từ đậm đến nhạt.</p>
              <div className="ws-rows">
                {charRows.map(row => {
                  const paths = pathsByChar[row.char];
                  return (
                    <div key={row.char} className="ws-row" data-testid={`worksheet-row-${row.char}`}>
                      <div className="ws-row-top">
                        <div className="ws-character">
                          <span lang="zh-Hans" className="ws-glyph">{row.char}</span>
                          <div>
                            <div className="ws-char-label">
                              {withPinyin && <b lang="zh-Latn-pinyin">{row.pinyin}</b>}
                              {row.hanViet && <span>{row.hanViet}</span>}
                              {Boolean(paths?.length) && <span>{paths.length} nét</span>}
                            </div>
                            <p><strong lang="zh-Hans">{row.word}</strong> · {row.meaning}</p>
                          </div>
                        </div>
                        {paths?.length ? (
                          <ol data-testid={`worksheet-stroke-progression-${row.char}`} className="ws-order"
                            aria-label={`Thứ tự từng nét của chữ ${row.char}`}>
                            <StrokeProgression paths={paths} />
                          </ol>
                        ) : <p className="ws-sub no-print">{paths ? 'Chưa có mẫu nét' : 'Đang tải mẫu nét…'}</p>}
                      </div>
                      <div className="ws-boxes" data-testid={`worksheet-mizige-8boxes-${row.char}`}>
                        <GridBox char={row.char} variant="model" stepLabel="Mẫu" />
                        {FADING_MIZIGE_OPACITIES.map((fadeOpacity, idx) => (
                          <GridBox key={idx} char={row.char} variant="fade"
                            fadeOpacity={fadeOpacity} stepLabel={String(idx + 1)} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {current ? (
              <section data-testid="worksheet-practice-exercises-section" className="ws-review">
                <div className="ws-review-head">
                  <div>
                    <h2 className="ws-h2">III. Tự kiểm tra</h2>
                    <p className="ws-instruction">Che phần mẫu và viết lại từ vừa học theo trí nhớ.</p>
                  </div>
                  <div className="ws-boxes">
                    {Array.from({ length: fourChars ? 4 : 9 }, (_, index) => <GridBox key={index} variant="empty" />)}
                  </div>
                </div>
                {current.exampleMeaning && current.exampleHanzi && (
                  <div className="ws-block">
                    <h3 className="ws-h3">Dịch câu sau sang tiếng Trung</h3>
                    <p>{current.exampleMeaning}</p>
                    <div className="ws-line" />
                    {withAnswers && (
                      <p className="ws-answer">Câu mẫu · <span lang="zh-Hans">{compactChineseSentence(current.exampleHanzi)}</span></p>
                    )}
                  </div>
                )}
                <div className="ws-block">
                  <h3 className="ws-h3">Đặt câu với <span lang="zh-Hans">{current.hanzi}</span></h3>
                  <div className="ws-line" />
                </div>
              </section>
            ) : (
              <section data-testid="worksheet-practice-exercises-section" className="ws-break">
                <h2 className="ws-h2">III. Bài tập vận dụng</h2>
                {!exercises.fill.length && !exercises.order.length && !exercises.translate.length && (
                  <div className="ws-block">
                    <h3 className="ws-h3">Đặt câu với mỗi từ sau</h3>
                    <ol className="ws-list">
                      {targetSlides.slice(0, 5).map(s => (
                        <li key={s.id}><span lang="zh-Hans">{s.hanzi}</span><div className="ws-line" /></li>
                      ))}
                    </ol>
                  </div>
                )}
                {exercises.fill.length > 0 && (
                  <div className="ws-block">
                    <h3 className="ws-h3">Chọn từ trong khung điền vào chỗ trống</h3>
                    <div className="ws-bank" lang="zh-CN">
                      {exercises.bank.join('　　')}
                    </div>
                    <ol className="ws-list">
                      {exercises.fill.map((f, i) => (
                        <li key={i}>
                          <span lang="zh-CN" className="ws-hz">
                            {f.sentence}
                          </span>
                          {withAnswers && <span className="ws-answer" lang="zh-Hans"> → {f.answer}</span>}
                          <span className="ws-clue">{f.hint}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {exercises.order.length > 0 && (
                  <div className="ws-block">
                    <h3 className="ws-h3">Sắp xếp thành câu đúng</h3>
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
                    <h3 className="ws-h3">Dịch sang tiếng Trung (dùng từ gợi ý)</h3>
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
            )}
          </article>
        </div>
      </div>
    </Dialog>
  );
};
