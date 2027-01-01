import PitchComparison from './PitchComparison';
import { useMemo, useState } from 'react';
import { getPronunciationTips, REASON_LABELS, scoreSentence } from '../utils/pronunciationScoring';
import { speakChinese, type PronunciationEvaluationResult } from '../utils/speech';

export default function SyllableReview({ result }: { result: PronunciationEvaluationResult }) {
  const rows = useMemo(() => scoreSentence(result.targetText, result.targetPinyin ?? '', result.transcript).syllables, [result]);
  const [selection, setSelection] = useState<{ result: PronunciationEvaluationResult; index: number } | null>(null);
  const selected = selection?.result === result ? selection.index : undefined;
  const rawIndex = selected ?? Math.max(0, rows.findIndex(row => row.status !== 'good'));
  const index = Math.min(rawIndex, Math.max(0, rows.length - 1));
  const row = rows[index];
  if (!row) return null;
  const hint = getPronunciationTips(row, rows[index + 1]?.pinyin)[0];
  return <section data-testid="syllable-review" className="grid min-w-0 gap-2 text-sm text-ink">
    <strong>Độ khớp từng âm tiết</strong>
    <p className="text-xs text-ink-muted">Ước tính từ lời máy nhận ra, không đo trực tiếp thanh điệu. Chọn từng âm để nghe mẫu.</p>
    <div className="flex flex-wrap gap-2">
      {rows.map((item, i) => <button type="button" key={i} aria-pressed={index === i}
        className={'grid min-w-14 justify-items-center rounded-xl border px-2 py-1 ' +
          (index === i ? 'border-primary bg-primary/10' : 'border-border bg-surface')}
        onClick={() => { setSelection({ result, index: i }); speakChinese(item.char, undefined, item.pinyin); }}>
        <span lang="zh-Hans" className="text-xl">{item.char}</span>
        <span>{item.pinyin}</span>
        <b>{item.reason === 'missing' ? '—' : item.score + '%'}</b>
      </button>)}
    </div>
    <div aria-live="polite" className="rounded-xl bg-surface-2 p-3">
      <strong>Âm {index + 1} · {row.reason === 'exact' ? 'Khớp lời mẫu' :
        row.reason === 'tone' ? 'Nên kiểm tra thanh điệu' : REASON_LABELS[row.reason]}</strong>
      {row.heard && row.reason !== 'exact' && <p>Máy nghe được {row.heard} {row.heardPinyin}</p>}
      {hint && <p>{hint.tip}</p>}
      {rows.length > 1 && row.pinyin && <PitchComparison key={`${result.targetText}-${result.transcript}-${index}`} text={row.char} reading={row.pinyin}/>}
    </div>
  </section>;
}
