import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, BookOpen, Copy, Loader2, Volume2 } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { speakChinese } from '../../utils/speech';
import { segmentChineseParagraph, type SegmentedParagraphResult } from '../../utils/sentenceSegmenter';
import { SentenceGrammar } from './SentenceGrammar';
import { getContextualPinyin } from '../../utils/polyphonicTts';
import { translateSentence, type Translation, type TranslationDirection } from '../../utils/sentenceTranslation';

const EXAMPLES = [
  ['我想喝茶。', 'Tôi muốn uống trà.'],
  ['你喝茶还是咖啡？', 'Bạn uống trà hay cà phê?'],
  ['茶或者咖啡都可以。', 'Trà hoặc cà phê đều được.'],
  ['明天见！', 'Hẹn mai gặp!'],
];

export function SentenceTranslator({ text, direction, auto, onAuto, submission, composing, slides, onSelectWord, onTranslate }: {
  text: string;
  direction: TranslationDirection;
  auto: boolean;
  onAuto: (auto: boolean) => void;
  submission: number;
  composing: boolean;
  slides: VocabSlide[];
  onSelectWord: (word: string) => void;
  onTranslate: (text: string, direction: TranslationDirection) => void;
}) {
  const [result, setResult] = useState<Translation | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [segments, setSegments] = useState<SegmentedParagraphResult | null>(null);
  const [segmentStatus, setSegmentStatus] = useState('');
  const [copyFeedback, setCopyFeedback] = useState('');
  const revision = useRef(0);
  const fromChinese = direction === 'zh-vi';
  const chineseText = result?.chinese || (fromChinese && message ? text : '');
  const sourceLabel = fromChinese ? 'Tiếng Trung' : 'Tiếng Việt';
  const targetLabel = fromChinese ? 'Tiếng Việt' : 'Tiếng Trung';

  useEffect(() => {
    if (result) return;
    const request = new AbortController();
    revision.current++;

    setCopyFeedback('');
    setSegments(null);
    setSegmentStatus('');
    setMessage('');
    setBusy(false);
    if (composing || !text.trim() || (!auto && !submission)) return;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const next = await translateSentence(text.trim(), direction, slides, request.signal);
        if (!request.signal.aborted) {
          setResult(next);
        }
      } catch (error) {
        if (!request.signal.aborted) setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message : 'Chưa kết nối được dịch vụ dịch. Hãy thử lại.');
      } finally {
        if (!request.signal.aborted) setBusy(false);
      }
    }, submission ? 0 : 750);
    return () => { request.abort(); window.clearTimeout(timer); };
  }, [text, direction, auto, submission, slides, composing, result]);

  async function copyTranslation() {
    if (!result) return;
    const current = revision.current;
    try {
      await navigator.clipboard.writeText(fromChinese ? result.vietnamese : result.chinese);
      if (current === revision.current) setCopyFeedback('Đã sao chép bản dịch.');
    } catch {
      if (current === revision.current) setCopyFeedback('Hãy chọn phần bản dịch rồi nhấn Sao chép.');
    }
  }

  async function showWords() {
    const chinese = result?.chinese || (fromChinese ? text.trim() : '');
    if (!chinese) return;
    const current = revision.current;
    setSegmentStatus('Đang tra nghĩa…');
    try {
      const parts = await segmentChineseParagraph(chinese);
      if (current === revision.current) {
        setSegments(parts);
        setSegmentStatus(parts.knownWordCount ? '' : 'Chưa tìm thấy nghĩa từ trong kho.');
      }
    } catch {
      if (current === revision.current) setSegmentStatus('Chưa tải được từ điển. Hãy thử lại.');
    }
  }

  return (
    <section data-testid="dict-translator-panel" aria-label="Dịch Trung – Việt" className="translation-desk">
      <header className="translation-heading">
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span>{sourceLabel}</span>
          <button type="button" className="translation-link px-2" aria-label="Đảo chiều dịch" title="Đảo chiều dịch"
            onClick={() => onTranslate(result ? (fromChinese ? result.vietnamese : result.chinese) : text,
              fromChinese ? 'vi-zh' : 'zh-vi')}>
            <ArrowLeftRight size={17} aria-hidden="true" />
          </button>
          <span>{targetLabel}</span>
        </div>
        <label className="dictionary-action gap-2 text-sm text-ink-muted">
          <input type="checkbox" checked={auto} onChange={e => onAuto(e.target.checked)} /> Tự động dịch
        </label>
      </header>
      <div className="translation-pane translation-output" aria-live="polite" aria-busy={busy}>
        <h3 className="sr-only">Bản dịch {targetLabel}</h3>
        {result ? <div data-testid="dict-translator-result" className="space-y-2">
          <p className="select-text whitespace-pre-line text-xl font-semibold leading-relaxed" lang={fromChinese ? 'vi' : 'zh-CN'}>{fromChinese ? result.vietnamese : result.chinese}</p>
          {result.pinyin && <p className="whitespace-pre-line text-sm text-ink-muted" lang="zh-Latn">{result.pinyin}</p>}
          {result.structure && <details className="text-sm text-ink-muted">
            <summary className="w-fit cursor-pointer py-2 font-semibold">{result.chinese.includes('\n') ? 'Nghĩa từng câu' : 'Nghĩa theo cụm'}</summary>
            <p className="whitespace-pre-line leading-relaxed">{result.structure}</p>
          </details>}
          {result.note && <p className="text-sm text-ink-muted">{result.note}</p>}
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" className="translation-link" onClick={copyTranslation}><Copy size={16} aria-hidden="true" /> Sao chép</button>
            <button type="button" className="translation-link" onClick={() => speakChinese(result.chinese)}><Volume2 size={16} aria-hidden="true" /> Nghe tiếng Trung</button>
            <button type="button" className="translation-link" disabled={Boolean(segments) || segmentStatus === 'Đang tra nghĩa…'} onClick={showWords}><BookOpen size={16} aria-hidden="true" /> Tra từng từ</button>
            <span className="text-xs text-ink-muted">Nguồn · {result.source}</span>
          </div>
          {copyFeedback && <p className="text-sm text-ink-muted">{copyFeedback}</p>}
        </div> : <p className="flex items-center gap-2 text-sm text-ink-muted">{busy ? <><Loader2 className="animate-spin" size={16}/> Đang dịch…</> : message || (auto ? 'Bản dịch sẽ xuất hiện ở đây.' : 'Bấm Dịch câu hoặc Enter để dịch.')}</p>}
        {!result && chineseText && <div className="mt-2 space-y-1">
          <p className="text-sm text-ink-muted">Phiên âm gợi ý · <span lang="zh-Latn">{getContextualPinyin(chineseText)}</span></p>
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" className="translation-link" onClick={() => speakChinese(chineseText)}><Volume2 size={16} aria-hidden="true" /> Nghe tiếng Trung</button>
            <button type="button" className="translation-link" disabled={Boolean(segments) || segmentStatus === 'Đang tra nghĩa…'} onClick={showWords}><BookOpen size={16} aria-hidden="true" /> Tra từng từ</button>
          </div>
        </div>}
      </div>
      {chineseText && <SentenceGrammar chinese={chineseText} />}
      <div className="translation-examples">
        <span>Câu mẫu</span>
        {EXAMPLES.map(pair => <button type="button" key={pair[0]} lang={fromChinese ? 'zh-CN' : 'vi'} onClick={() => {
          onTranslate(pair[fromChinese ? 0 : 1], direction);
        }}>{pair[fromChinese ? 0 : 1]}</button>)}
      </div>
      {segmentStatus && <p role="status" className="text-sm text-ink-muted">{segmentStatus}</p>}
      {segments && segments.knownWordCount > 0 && <div className="grid gap-2 sm:grid-cols-3">
        {segments.tokens.filter(t => t.entry).map((t, i) => <button key={i} type="button" onClick={() => onSelectWord(t.text)}
          className="rounded-xl border border-border bg-surface p-3 text-left">
          <strong lang="zh-CN">{t.text}</strong> <span className="text-sm text-primary-text">{t.pinyin}</span>
          <span className="block text-sm text-ink-muted">{t.meaning}</span>
        </button>)}
      </div>}
    </section>
  );
}
