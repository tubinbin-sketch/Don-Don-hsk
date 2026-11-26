import React, { useState } from 'react';
import { Search } from 'lucide-react';

const SEARCH_TABS = [
  { id: 'vocab', label: 'Từ vựng', zh: '词汇', placeholder: 'Nhập chữ Hán, pinyin hoặc nghĩa tiếng Việt…' },
  { id: 'hanzi', label: 'Hán tự', zh: '汉字', placeholder: 'Nhập một chữ Hán, ví dụ: 学' },
  { id: 'example', label: 'Ví dụ', zh: '例句', placeholder: 'Nhập từ để tìm câu ví dụ…' },
] as const;

interface DesktopHomeHubProps {
  onSearch: (query: string) => void;
}

/** Desktop-only home hub: one big dictionary search with tabs. */
export function DesktopHomeHub({ onSearch }: DesktopHomeHubProps) {
  const [tab, setTab] = useState<(typeof SEARCH_TABS)[number]['id']>('vocab');
  const [query, setQuery] = useState('');
  const activeTab = SEARCH_TABS.find((t) => t.id === tab) ?? SEARCH_TABS[0];

  const runSearch = (raw: string) => {
    const q = raw.trim();
    if (q) onSearch(q);
  };

  return (
    <section className="hidden lg:block" data-testid="desktop-home-hub" aria-label="Tra cứu nhanh">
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
    </section>
  );
}
