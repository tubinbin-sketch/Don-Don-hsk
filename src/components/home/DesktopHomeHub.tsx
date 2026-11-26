import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Flame, Lightbulb, Search, Trophy, X } from 'lucide-react';

const HISTORY_KEY = 'dondon_home_search_history_v1';
const HISTORY_LIMIT = 8;

const HOT_KEYWORDS = ['学习', '朋友', '喜欢', '认识', '工作', '老师', '漂亮', '旅游', '时间', '中国'];

const SEARCH_TABS = [
  { id: 'vocab', label: 'Từ vựng', zh: '词汇', placeholder: 'Nhập chữ Hán, pinyin hoặc nghĩa tiếng Việt…' },
  { id: 'hanzi', label: 'Hán tự', zh: '汉字', placeholder: 'Nhập một chữ Hán, ví dụ: 学' },
  { id: 'example', label: 'Ví dụ', zh: '例句', placeholder: 'Nhập từ để tìm câu ví dụ…' },
] as const;

const RADICAL_TIPS = [
  { radical: '疒', name: 'Bộ Nạch', note: 'Thường liên quan tới bệnh tật.', examples: '病 · 疼 · 疗' },
  { radical: '氵', name: 'Bộ Thủy', note: 'Liên quan tới nước, chất lỏng.', examples: '河 · 海 · 洗' },
  { radical: '讠', name: 'Bộ Ngôn', note: 'Liên quan tới lời nói, ngôn ngữ.', examples: '说 · 话 · 语' },
  { radical: '扌', name: 'Bộ Thủ', note: 'Liên quan tới động tác của tay.', examples: '打 · 拿 · 找' },
  { radical: '忄', name: 'Bộ Tâm', note: 'Liên quan tới cảm xúc, tâm trạng.', examples: '情 · 快 · 忙' },
];

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function readHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function writeHistory(list: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: history stays in memory only */
  }
}

interface DesktopHomeHubProps {
  streakDays: number;
  onSearch: (query: string) => void;
  onOpenLeaderboard: () => void;
}

function Panel({ title, icon, children, action, className = '' }: {
  className?: string;
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className={`cn-panel rounded-2xl bg-surface p-5 ${className}`}>
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
          <span className="text-cinnabar" aria-hidden="true">{icon}</span>
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Desktop-only home hub: big dictionary search with tabs and a 3-column grid of quick panels. */
export function DesktopHomeHub({ streakDays, onSearch, onOpenLeaderboard }: DesktopHomeHubProps) {
  const [tab, setTab] = useState<(typeof SEARCH_TABS)[number]['id']>('vocab');
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<string[]>(readHistory);
  const [tipIdx, setTipIdx] = useState(0);

  const activeTab = SEARCH_TABS.find((t) => t.id === tab) ?? SEARCH_TABS[0];
  const tip = RADICAL_TIPS[tipIdx];

  const runSearch = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const next = [q, ...history.filter((h) => h !== q)].slice(0, HISTORY_LIMIT);
    setHistory(next);
    writeHistory(next);
    onSearch(q);
  };

  const clearHistory = () => {
    setHistory([]);
    writeHistory([]);
  };

  // Mon = 0 … Sun = 6; days within the current streak (ending today) are lit.
  const todayIdx = (new Date().getDay() + 6) % 7;
  const litDays = useMemo(() => {
    const lit = new Set<number>();
    for (let i = 0; i < Math.min(streakDays, 7); i++) {
      const d = todayIdx - i;
      if (d >= 0) lit.add(d);
    }
    return lit;
  }, [streakDays, todayIdx]);

  return (
    <section className="hidden lg:block space-y-6" data-testid="desktop-home-hub" aria-label="Tra cứu nhanh">
      {/* Search hero */}
      <div className="cn-hero relative overflow-hidden rounded-[28px] px-10 py-7">
        <div className="relative mx-auto max-w-3xl">
          <p className="mb-4 text-center text-sm font-medium tracking-[0.3em] text-gold-line">查 词 典 · TRA TỪ ĐIỂN</p>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query);
            }}
            className="flex h-14 items-center gap-3 rounded-full border-2 border-gold-line/60 bg-surface pl-6 pr-2 shadow-(--ds-shadow-card) focus-within:border-cinnabar"
          >
            <Search className="h-6 w-6 shrink-0 text-ink-muted" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={activeTab.placeholder}
              aria-label={`Tra ${activeTab.label.toLowerCase()}`}
              data-testid="desktop-home-search-input"
              className="h-full min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-ink-subtle"
            />
            <button
              type="submit"
              className="h-12 rounded-full bg-cinnabar px-7 text-base font-semibold text-white transition-colors hover:bg-cinnabar-hover cursor-pointer"
            >
              Tra cứu
            </button>
          </form>
          <div role="tablist" aria-label="Loại tra cứu" className="mt-4 flex justify-center gap-2">
            {SEARCH_TABS.map((t) => {
              const selected = t.id === tab;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setTab(t.id)}
                  className={`h-10 rounded-full px-5 text-sm font-semibold transition-colors cursor-pointer ${
                    selected ? 'bg-cinnabar text-white' : 'text-ink hover:bg-cinnabar-soft'
                  }`}
                >
                  {t.label} <span className="ml-1 opacity-70">{t.zh}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3-column grid */}
      <div className="grid grid-cols-3 gap-6 items-stretch">
        <div className="flex flex-col gap-6">
          <Panel title="Từ khóa hot" icon={<Flame className="h-5 w-5" />} className="flex-1">
            <div className="flex flex-wrap gap-2">
              {HOT_KEYWORDS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => runSearch(w)}
                  className="h-10 rounded-full bg-cinnabar-soft px-4 font-hanzi text-lg text-ink transition-colors hover:bg-cinnabar hover:text-white cursor-pointer"
                >
                  {w}
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel
            title={`Mẹo bộ thủ (${tipIdx + 1}/${RADICAL_TIPS.length})`}
            icon={<Lightbulb className="h-5 w-5" />}
            action={
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Mẹo trước"
                  onClick={() => setTipIdx((i) => (i - 1 + RADICAL_TIPS.length) % RADICAL_TIPS.length)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border hover:bg-surface-2 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Mẹo tiếp theo"
                  onClick={() => setTipIdx((i) => (i + 1) % RADICAL_TIPS.length)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border hover:bg-surface-2 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            }
          >
            <div className="flex items-center gap-5">
              <span className="cn-seal grid h-24 w-24 shrink-0 place-items-center rounded-xl font-hanzi text-5xl text-white">
                {tip.radical}
              </span>
              <div className="min-w-0">
                <p className="text-lg font-semibold text-ink">{tip.name}</p>
                <p className="mt-1 text-sm text-ink-muted">{tip.note}</p>
                <p className="mt-3 font-hanzi text-xl text-cinnabar">{tip.examples}</p>
              </div>
            </div>
          </Panel>
          <Panel
            title="Lịch sử"
            className="flex-1"
            icon={<Clock className="h-5 w-5" />}
            action={
              history.length > 0 ? (
                <button
                  type="button"
                  onClick={clearHistory}
                  className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm text-ink-muted hover:bg-surface-2 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" /> Xóa
                </button>
              ) : null
            }
          >
            {history.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">Chưa có lượt tra nào. Thử gõ một từ ở ô phía trên.</p>
            ) : (
              <ul className="divide-y divide-border">
                {history.map((h) => (
                  <li key={h}>
                    <button
                      type="button"
                      onClick={() => runSearch(h)}
                      className="flex h-11 w-full items-center justify-between text-left text-ink hover:text-cinnabar cursor-pointer"
                    >
                      <span className="font-hanzi text-lg">{h}</span>
                      <ChevronRight className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Mỗi ngày một bước" icon={<Flame className="h-5 w-5" />}>
            <p className="mb-4 text-sm text-ink-muted">
              {streakDays > 0 ? `Chuỗi ${streakDays} ngày học liên tiếp` : 'Học hôm nay để bắt đầu chuỗi ngày'}
            </p>
            <ol className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((d, i) => (
                <li key={d} className="flex flex-col items-center gap-1.5">
                  <span
                    className={`grid h-9 w-9 place-items-center rounded-full ${
                      litDays.has(i) ? 'bg-cinnabar text-white' : 'bg-surface-2 text-ink-subtle'
                    }`}
                    aria-label={litDays.has(i) ? `${d}: đã học` : `${d}: chưa học`}
                  >
                    <Flame className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className={`text-xs ${i === todayIdx ? 'font-bold text-ink' : 'text-ink-muted'}`}>{d}</span>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="Bảng xếp hạng" icon={<Trophy className="h-5 w-5" />} className="flex-1">
            <p className="mb-4 text-sm text-ink-muted">Xem bạn đang đứng thứ mấy trong lớp tuần này.</p>
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-gold-line/60 font-semibold text-ink hover:bg-cinnabar-soft cursor-pointer"
            >
              Mở bảng xếp hạng <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </Panel>
        </div>
      </div>
    </section>
  );
}
