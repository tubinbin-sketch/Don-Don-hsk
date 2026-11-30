import React, { useMemo, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { PersonalNotebookItem } from '../../utils/notebooksAndTopics';

interface Props {
  title: string;
  words: PersonalNotebookItem[];
  onClose: () => void;
}

interface Tile {
  key: string;
  pairId: string;
  label: string;
  isHanzi: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Trò chơi ghép chữ Hán với nghĩa, dùng tối đa 6 từ ngẫu nhiên của một sổ tay. */
export function NotebookMatchGame({ title, words, onClose }: Props) {
  const [round, setRound] = useState(0);
  const tiles = useMemo<Tile[]>(() => {
    const picked = shuffle(words).slice(0, 6);
    return shuffle(
      picked.flatMap((w) => [
        { key: `h-${w.hanzi}`, pairId: w.hanzi, label: w.hanzi, isHanzi: true },
        { key: `m-${w.hanzi}`, pairId: w.hanzi, label: w.meaning || w.pinyin, isHanzi: false },
      ])
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, round]);
  const [selected, setSelected] = useState<Tile | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<string | null>(null);
  const [moves, setMoves] = useState(0);
  const done = tiles.length > 0 && matched.size * 2 === tiles.length;

  const pick = (t: Tile) => {
    if (matched.has(t.pairId)) return;
    if (!selected) return setSelected(t);
    if (selected.key === t.key) return setSelected(null);
    setMoves((m) => m + 1);
    if (selected.pairId === t.pairId && selected.isHanzi !== t.isHanzi) {
      setMatched((prev) => new Set(prev).add(t.pairId));
    } else {
      setWrong(t.key);
      window.setTimeout(() => setWrong(null), 500);
    }
    setSelected(null);
  };

  const restart = () => {
    setRound((r) => r + 1);
    setMatched(new Set());
    setSelected(null);
    setMoves(0);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Ghép từ: ${title}`} data-testid="notebook-match-game" className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-surface p-5 shadow-(--ds-shadow-card) space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Ghép từ · {title}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="w-8 h-8 grid place-items-center rounded-full hover:bg-surface-2 cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {words.length < 2 ? (
          <p className="text-sm text-ink-muted">Cần ít nhất 2 từ trong sổ để chơi.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {tiles.map((t) => {
              const isMatched = matched.has(t.pairId);
              const isSel = selected?.key === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => pick(t)}
                  disabled={isMatched}
                  className={`min-h-16 rounded-xl border p-2 text-center transition cursor-pointer ${
                    isMatched
                      ? 'border-success/40 bg-success/10 text-success opacity-60'
                      : wrong === t.key
                      ? 'border-danger bg-danger/10 text-danger'
                      : isSel
                      ? 'border-primary bg-primary-soft text-ink'
                      : 'border-border bg-surface-2 text-ink hover:border-primary'
                  } ${t.isHanzi ? 'font-hanzi text-xl' : 'text-xs line-clamp-3'}`}
                  lang={t.isHanzi ? 'zh-CN' : undefined}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>{done ? `Hoàn thành sau ${moves} lượt!` : `${matched.size}/${tiles.length / 2} cặp · ${moves} lượt`}</span>
          <button type="button" onClick={restart} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Ván mới
          </button>
        </div>
      </div>
    </div>
  );
}
