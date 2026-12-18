import React, { useEffect, useMemo, useState } from 'react';
import { Check, Ear, Eye, RotateCcw, SkipForward, Volume2 } from 'lucide-react';
import { RoomHeader } from '../ui/RoomHeader';
import { useReveal } from '../../hooks/useReveal';
import { READING_PASSAGES, TIER_LABELS, type ReadingTier } from '../../data/readingLibrary';
import { gradeDictation, type DictationGrade } from '../../utils/dictationGrading';
import { cancelChineseSpeech, getSlowSpeechRate, speakChinese } from '../../utils/speech';

/** Chính tả: nghe một câu, gõ lại bằng chữ Hán, chấm từng ký tự. */
export function DictationStudio() {
  useReveal();
  const [tier, setTier] = useState<ReadingTier>('so-cap');
  const sentences = useMemo(
    () =>
      READING_PASSAGES.filter((p) => p.tier === tier).flatMap((p) =>
        p.lines.map((l) => ({ ...l, source: p.title }))
      ),
    [tier]
  );
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [grade, setGrade] = useState<DictationGrade | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const current = sentences[index % Math.max(sentences.length, 1)];

  useEffect(() => () => cancelChineseSpeech(), [index, tier]);

  const next = () => {
    setIndex((i) => (i + 1) % sentences.length);
    setAnswer('');
    setGrade(null);
  };
  const check = () => {
    if (!current) return;
    const g = gradeDictation(current.hanzi, answer);
    setGrade(g);
    setHistory((h) => [...h, g.score]);
  };
  const avg = history.length ? Math.round(history.reduce((a, b) => a + b, 0) / history.length) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4" data-testid="dictation-studio">
      <RoomHeader
        skill="listen"
        icon={Ear}
        title="Chính tả"
        hanzi="听写"
        description="Nghe một câu, gõ lại bằng chữ Hán, chấm từng ký tự."
        testId="dictation-room-header"
      />
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(TIER_LABELS) as ReadingTier[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => { setTier(t); setIndex(0); setAnswer(''); setGrade(null); }}
            className={`h-9 px-3.5 rounded-full text-xs font-semibold border cursor-pointer ${
              tier === t ? 'bg-primary text-on-primary border-primary' : 'bg-surface text-ink-muted border-border'
            }`}
          >
            {TIER_LABELS[t].label}
          </button>
        ))}
        {avg !== null && (
          <span className="ml-auto text-xs text-ink-muted" data-testid="dictation-average">
            Điểm trung bình: <strong className="text-ink">{avg}</strong> ({history.length} câu)
          </span>
        )}
      </div>

      {!current ? (
        <p className="text-sm text-ink-muted">Chưa có câu cho cấp độ này.</p>
      ) : (
        <section className="rounded-2xl bg-surface border border-border p-5 space-y-4 shadow-(--ds-shadow-card)">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-ink-subtle">Câu {index + 1}/{sentences.length} · {current.source}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => speakChinese(current.hanzi)} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary cursor-pointer">
                <Volume2 className="w-4 h-4" aria-hidden="true" /> Nghe
              </button>
              <button type="button" onClick={() => speakChinese(current.hanzi, getSlowSpeechRate())} className="h-10 rounded-xl border border-border px-3 text-xs font-semibold text-ink-muted cursor-pointer">
                Chậm
              </button>
            </div>
          </div>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={2}
            lang="zh-CN"
            placeholder="Gõ lại câu vừa nghe bằng chữ Hán…"
            aria-label="Câu trả lời chính tả"
            data-testid="dictation-input"
            className="w-full rounded-xl border border-border bg-surface-2 p-3 font-hanzi text-lg text-ink outline-none focus:border-primary"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={check} disabled={!answer.trim()} data-testid="dictation-check" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer">
              <Check className="w-4 h-4" aria-hidden="true" /> Chấm
            </button>
            <button type="button" onClick={() => setGrade(gradeDictation(current.hanzi, ''))} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm text-ink-muted cursor-pointer">
              <Eye className="w-4 h-4" aria-hidden="true" /> Xem đáp án
            </button>
            <button type="button" onClick={() => { setAnswer(''); setGrade(null); }} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm text-ink-muted cursor-pointer">
              <RotateCcw className="w-4 h-4" aria-hidden="true" /> Làm lại
            </button>
            <button type="button" onClick={next} className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm text-ink cursor-pointer">
              Câu tiếp <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {grade && (
            <div className="rounded-xl bg-surface-2/80 p-4 space-y-1" data-testid="dictation-result">
              <p className="text-sm text-ink">Điểm: <strong>{grade.score}</strong>/100</p>
              <p lang="zh-CN" className="font-hanzi text-xl">
                {grade.expected.map((c, k) => (
                  <span key={k} className={c.ok ? 'text-success' : 'text-danger underline decoration-wavy'}>{c.char}</span>
                ))}
              </p>
              <p className="text-xs text-primary">{current.pinyin}</p>
              <p className="text-sm text-ink-muted">{current.meaning}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default DictationStudio;
