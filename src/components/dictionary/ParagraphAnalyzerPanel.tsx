import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Sparkles, Volume2 } from 'lucide-react';
import type { DictEntry } from '../../utils/dictionarySearch';
import {
  segmentChineseParagraph,
  type SegmentedParagraphResult,
} from '../../utils/sentenceSegmenter';
import { SentenceGrammar } from './SentenceGrammar';
import { findLessonTranslation } from '../../utils/sentenceTranslation';
import { getContextualPinyin } from '../../utils/polyphonicTts';
import { speakChinese } from '../../utils/speech';

const SAMPLE_PARAGRAPHS = [
  '我每天用电脑学习汉语，希望以后工作一帆风顺。',
  '虽然汉字有点儿难，但是只要每天坚持练习，就能越学越好。',
  '今天天气很暖和，我们一边喝茶一边聊天吧。',
];

export function ParagraphAnalyzerPanel({
  submittedText,
  onSelectWord,
  onQuickAddEntry,
}: {
  submittedText?: string;
  onSelectWord: (hanzi: string) => void;
  onQuickAddEntry?: (entry: DictEntry) => void;
}) {
  const [text, setText] = useState(SAMPLE_PARAGRAPHS[0]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SegmentedParagraphResult | null>(null);

  const [error, setError] = useState(false);
  const [request, setRequest] = useState<{ input: string } | null>(null);
  const input = (submittedText ?? request?.input ?? '').trim();
  const lesson = input && input.length <= 260 ? findLessonTranslation(input, 'zh-vi', []) : null;

  useEffect(() => {
    let active = true;
    setResult(null);
    setError(false);
    setBusy(Boolean(input));
    if (!input) return;
    segmentChineseParagraph(input)
      .then(next => { if (active) setResult(next); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [input, request]);

  return (
    <section
      data-testid="paragraph-analyzer-panel"
      aria-label="Phân tích và tách từ đoạn văn tiếng Trung"
      className="space-y-4"
    >
      {submittedText && busy && <p role="status">Đang tách từ…</p>}
      {error && <p role="alert">Chưa tải được từ điển. Hãy kiểm tra kết nối rồi thử lại.</p>}
      {!submittedText && <div className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3 shadow-(--ds-shadow-card)">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-ink">
              Phân tích đoạn văn
            </h3>
          </div>
          <p className="text-xs text-ink-muted">
            Xem cách đọc, ngữ pháp và nghĩa từng từ.
          </p>
        </div>

        <textarea
          data-testid="paragraph-analyzer-input"
          value={text}
          aria-label="Đoạn văn tiếng Trung"
          onChange={(e) => { setText(e.target.value); setRequest(null); }}
          rows={3}
          lang="zh-CN"
          placeholder="Dán câu hoặc đoạn văn tiếng Trung cần tách từ, phiên âm và tra nghĩa từng từ…"
          className="w-full rounded-2xl bg-surface-2 border border-border p-3.5 font-hanzi text-base text-ink placeholder:font-sans placeholder:text-sm placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-focus"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-ink-muted">Câu mẫu:</span>
            {SAMPLE_PARAGRAPHS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setText(sample);
                  setRequest({ input: sample });
                }}
                className="min-h-11 px-2.5 rounded-lg bg-surface-2 hover:bg-primary-soft hover:text-primary border border-border text-xs font-medium text-ink transition cursor-pointer"
              >
                Mẫu {idx + 1}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {text.trim() && (
              <button
                type="button"
                onClick={() => speakChinese(text.trim())}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 text-xs font-semibold text-ink hover:text-primary cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Nghe cả đoạn
              </button>
            )}
            <button
              type="button"
              data-testid="paragraph-analyzer-submit"
              disabled={busy || !text.trim()}
              onClick={() => setRequest({ input: text })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 px-4 text-xs font-semibold text-on-primary cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Đang tách từ…
                </>
              ) : (
                'Phân tích đoạn văn'
              )}
            </button>
          </div>
        </div>
      </div>}

      {input && <div className="space-y-3">
        {lesson && <p className="whitespace-pre-line font-medium text-ink" data-testid="paragraph-local-translation">{lesson.vietnamese}</p>}
        <SentenceGrammar chinese={input} />
      </div>}
      {result && result.originalText === input && (
        <div
          data-testid="paragraph-analyzer-result"
          className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-4 shadow-(--ds-shadow-card)"
        >
          {/* Thống kê cấp độ & dòng Pinyin hoàn chỉnh */}
          <div className="space-y-2 pb-3 border-b border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Phiên âm toàn đoạn ({result.knownWordCount}/{result.wordCount} từ nhận diện)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {Object.entries(result.hskDistribution).map(([lv, cnt]) => (
                  <span
                    key={lv}
                    className="px-2 py-0.5 rounded-full bg-surface-2 text-[11px] font-semibold text-ink-muted"
                  >
                    {lv}: {cnt}
                  </span>
                ))}
              </div>
            </div>
            <p lang="zh-Latn" className="text-sm sm:text-base font-medium text-primary-text leading-relaxed [overflow-wrap:anywhere]">
              {lesson?.pinyin || getContextualPinyin(input) || result.pinyinLine}
            </p>
          </div>

          {/* Thẻ từng từ bấm tra nhanh hoặc lưu Flashcard */}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="paragraph-tokens-grid">
            {result.tokens
              .filter((tok) => tok.isHanziWord)
              .map((tok, idx) => (
                <div
                  key={`${tok.text}-${idx}`}
                  data-testid={`paragraph-token-${tok.text}`}
                  className="rounded-2xl bg-surface-2/80 border border-border p-3 flex flex-col justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectWord(tok.text)}
                    className="text-left space-y-0.5 cursor-pointer group"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        lang="zh-CN"
                        className="font-hanzi text-xl font-bold text-ink group-hover:text-primary transition"
                      >
                        {tok.text}
                      </span>
                      {tok.levelBadge && (
                        <span className="px-2 py-0.5 rounded-full bg-surface text-[10px] font-semibold text-ink-muted">
                          {tok.levelBadge}
                        </span>
                      )}
                    </div>
                    {tok.pinyin && (
                      <p className="text-xs font-semibold text-primary">
                        {tok.pinyin}
                        {tok.hanViet && (
                          <span className="ml-1.5 uppercase text-ink-subtle">
                            · 【{tok.hanViet}】
                          </span>
                        )}
                      </p>
                    )}
                    <p className="text-xs text-ink-muted line-clamp-2">
                      {tok.meaning || 'Chạm để tra chi tiết'}
                    </p>
                  </button>

                  {tok.entry && onQuickAddEntry && (
                    <div className="pt-1.5 border-t border-border/60 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onQuickAddEntry(tok.entry!)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-primary-soft text-primary hover:bg-primary hover:text-on-primary px-2.5 text-[11px] font-semibold transition cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Lưu Flashcard
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}
