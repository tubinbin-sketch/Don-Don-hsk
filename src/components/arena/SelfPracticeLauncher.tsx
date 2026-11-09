import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Layers, Mic, Sparkles } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import type { SrsWordRecord } from '../../utils/hskStudyHelpers';
import {
  buildSelfPracticeTest,
  SELF_PRACTICE_KINDS,
  selectPracticePool,
  SelfPracticeKind,
  SelfPracticeSource,
} from '../../utils/selfPracticeTest';
import type { UploadedAssignmentPackage } from '../../utils/assignmentParser';
import { GlassIcon } from '../ui/GlassIcon';

const SOURCES: { id: SelfPracticeSource; label: string }[] = [
  { id: 'all', label: 'Tất cả từ' },
  { id: 'learning', label: 'Từ đang học' },
  { id: 'mistakes', label: 'Từ hay quên' },
];

/** Shown when the teacher has not assigned homework: build a 5–10 question test. */
export function SelfPracticeLauncher({
  slides,
  records,
  onStart,
  onOpenShadowing,
  onOpenFlashcard,
}: {
  slides: VocabSlide[];
  records: Record<string, SrsWordRecord>;
  onStart: (pkg: UploadedAssignmentPackage) => void;
  onOpenShadowing: () => void;
  onOpenFlashcard: () => void;
}) {
  const [count, setCount] = useState(10);
  const [source, setSource] = useState<SelfPracticeSource>('all');
  const [kinds, setKinds] = useState<SelfPracticeKind[]>(SELF_PRACTICE_KINDS.map((k) => k.id));

  const sourceCounts = useMemo(
    () => ({
      all: slides.length,
      learning: slides.filter((s) => !s.learned).length,
      mistakes: slides.filter((s) => records[s.id]?.inMistakeBook || ['forgot', 'again', 'hard'].includes(records[s.id]?.rating || '')).length,
    }),
    [slides, records]
  );
  const poolSize = selectPracticePool(slides, source, records).length;

  const toggleKind = (id: SelfPracticeKind) =>
    setKinds((cur) => (cur.includes(id) ? (cur.length > 1 ? cur.filter((k) => k !== id) : cur) : [...cur, id]));

  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
      active ? 'bg-primary font-semibold text-on-primary' : 'liquid-glass-bar font-medium text-ink hover:text-primary'
    }`;

  return (
    <div className="space-y-4" data-testid="empty-state-zero-assignments">
      <section className="rounded-3xl liquid-glass-card p-5 sm:p-7 space-y-6" data-testid="self-practice-launcher" aria-labelledby="self-practice-title">
        <div className="flex items-start gap-4">
          <GlassIcon icon={ClipboardCheck} size="lg" />
          <div className="min-w-0 space-y-1">
            <h2 id="self-practice-title" className="text-lg sm:text-xl font-semibold text-ink">
              Phòng luyện đề tự chọn HSK
            </h2>
            <p className="text-sm text-ink-muted">
              Chưa có bài tập từ giáo viên. Tự tạo nhanh một bài kiểm tra từ chính bộ từ bạn đang học — chấm điểm ngay khi nộp.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-ink-muted">Số câu</div>
          <div role="radiogroup" aria-label="Số câu" className="flex flex-wrap gap-1.5">
            {[5, 10].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={count === n} data-testid={`self-practice-count-${n}`} onClick={() => setCount(n)} className={chip(count === n)}>
                {n} câu
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-ink-muted">Lấy từ</div>
          <div role="radiogroup" aria-label="Nguồn từ vựng" className="flex flex-wrap gap-1.5">
            {SOURCES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={source === s.id}
                disabled={sourceCounts[s.id] === 0}
                onClick={() => setSource(s.id)}
                className={`${chip(source === s.id)} disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                {s.label}
                <span className="text-xs tabular-nums opacity-75">{sourceCounts[s.id]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-ink-muted">Dạng câu hỏi</div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Dạng câu hỏi">
            {SELF_PRACTICE_KINDS.map((k) => {
              const on = kinds.includes(k.id);
              return (
                <button
                  key={k.id}
                  type="button"
                  aria-pressed={on}
                  data-testid={`self-practice-kind-${k.id}`}
                  onClick={() => toggleKind(k.id)}
                  className={`flex min-h-12 flex-col items-start justify-center rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                    on ? 'bg-primary-soft ring-1 ring-primary/40' : 'liquid-glass-bar opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className={`text-sm font-semibold ${on ? 'text-primary' : 'text-ink'}`}>{k.label}</span>
                  <span className="text-xs text-ink-muted">{k.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-testid="self-practice-start-btn"
          disabled={poolSize === 0}
          onClick={() => onStart(buildSelfPracticeTest(slides, { count, kinds, source, records }))}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-base font-semibold text-on-primary shadow-[0_12px_28px_-14px_var(--token-primary)] hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          Tạo đề {count} câu & bắt đầu
        </button>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={onOpenShadowing} className="flex items-center gap-3 rounded-2xl liquid-glass-bar p-4 text-left cursor-pointer hover:-translate-y-px transition-transform">
          <GlassIcon icon={Mic} tone="accent" size="sm" />
          <span>
            <span className="block text-sm font-semibold text-ink">Luyện Shadowing</span>
            <span className="block text-xs text-ink-muted">Nghe và nói theo câu, chấm từng âm tiết</span>
          </span>
        </button>
        <button type="button" onClick={onOpenFlashcard} className="flex items-center gap-3 rounded-2xl liquid-glass-bar p-4 text-left cursor-pointer hover:-translate-y-px transition-transform">
          <GlassIcon icon={Layers} tone="gold" size="sm" />
          <span>
            <span className="block text-sm font-semibold text-ink">Ôn Flashcard</span>
            <span className="block text-xs text-ink-muted">Ôn từ đến hạn theo lặp lại ngắt quãng</span>
          </span>
        </button>
      </div>
      <p className="text-center text-xs text-ink-subtle">Khi giáo viên giao bài cho lớp, bài sẽ hiện ở đây thay cho phòng luyện đề.</p>
    </div>
  );
}
