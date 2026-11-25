import React from 'react';
import { Search, Layers, PenLine, Mic, BookOpen, ClipboardList, Trophy, ChevronRight } from 'lucide-react';
import { PandaMascot } from '../brand/PandaMascot';

interface MobileHomeQuickProps {
  name: string;
  roleLabel: string;
  dueReviewCount: number;
  onOpenDictionary: () => void;
  onOpenFlashcard: () => void;
  onContinueLesson: () => void;
  onOpenShadowing: () => void;
  onOpenHomework: () => void;
  onOpenLeaderboard: () => void;
}

/** Phone-only home header: profile, search card with quick actions, and a compact tile grid. */
export function MobileHomeQuick({
  name,
  roleLabel,
  dueReviewCount,
  onOpenDictionary,
  onOpenFlashcard,
  onContinueLesson,
  onOpenShadowing,
  onOpenHomework,
  onOpenLeaderboard,
}: MobileHomeQuickProps) {
  const initial = (name.trim()[0] || 'Đ').toUpperCase();
  const quickActions = [
    { label: 'Thẻ ghi nhớ', icon: Layers, onClick: onOpenFlashcard },
    { label: 'Luyện viết', icon: PenLine, onClick: onContinueLesson },
    { label: 'Luyện nói', icon: Mic, onClick: onOpenShadowing },
    { label: 'Bài học', icon: BookOpen, onClick: onContinueLesson },
  ];

  return (
    <section className="sm:hidden -mx-4 -mt-4" data-testid="mobile-home-quick">
      <div className="relative overflow-hidden bg-primary px-4 pt-5 pb-12">
        <div className="pointer-events-none absolute -right-4 -top-2 opacity-25" aria-hidden="true">
          <div className="h-28 w-28"><PandaMascot mood="studying" /></div>
        </div>
        <div className="relative flex items-center gap-3">
          <div
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface text-lg font-semibold text-primary"
            aria-hidden="true"
          >
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-on-primary">{name}</p>
            <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium text-on-primary">
              {roleLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="relative -mt-8 mx-4 rounded-2xl border border-border bg-surface p-3 shadow-(--ds-shadow-card)">
        <button
          type="button"
          onClick={onOpenDictionary}
          data-testid="mobile-home-search"
          className="flex h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-ink-muted cursor-pointer"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
          <span className="text-base">Tra từ điển 汉字, pinyin…</span>
        </button>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {quickActions.map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              onClick={onClick}
              className="grid h-11 place-items-center rounded-xl bg-primary-soft text-primary transition-colors hover:bg-primary hover:text-on-primary cursor-pointer"
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 px-4">
        <h2 className="mb-3 text-lg font-semibold text-ink">Tiện ích</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenFlashcard}
            className="row-span-2 flex flex-col justify-between rounded-2xl bg-primary p-4 text-left text-on-primary cursor-pointer"
          >
            <span className="text-sm font-medium opacity-90">Cần ôn hôm nay</span>
            <span className="text-4xl font-bold tabular-nums">{dueReviewCount}</span>
            <span className="inline-flex items-center gap-1 text-sm font-semibold">
              Ôn ngay <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
          {[
            { label: 'Bài tập', icon: ClipboardList, onClick: onOpenHomework },
            { label: 'Xếp hạng', icon: Trophy, onClick: onOpenLeaderboard },
          ].map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className="flex h-20 items-center justify-between rounded-2xl border border-border bg-surface px-4 text-left cursor-pointer"
            >
              <span className="text-base font-semibold text-ink">{label}</span>
              <Icon className="h-7 w-7 text-primary" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
