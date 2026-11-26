import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { lookupSearch } from '../../utils/dictionaryClient';
import type { DictSearchHit } from '../../utils/dictionarySearch';

/** Ô tra từ trên trang chủ điện thoại: kết quả hiện ngay bên dưới, không chuyển trang. */
export function MobileDictSearch() {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<DictSearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setHits([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      lookupSearch(q, { limit: 8 })
        .then((res) => {
          if (!cancelled) setHits(res);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const q = query.trim();

  return (
    <section className="lg:hidden space-y-2" data-testid="home-mobile-dict-search" aria-label="Tra từ nhanh">
      <div className="flex h-12 items-center gap-2 rounded-2xl border border-border bg-surface px-4 shadow-(--ds-shadow-card) focus-within:border-primary">
        <Search className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tra chữ Hán, pinyin hoặc nghĩa…"
          aria-label="Tra từ"
          data-testid="home-mobile-dict-input"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Xóa ô tra"
            className="grid h-9 w-9 place-items-center rounded-full text-ink-muted hover:bg-surface-2 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {q && (
        <ul
          className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-(--ds-shadow-card)"
          data-testid="home-mobile-dict-results"
          aria-live="polite"
        >
          {hits.length === 0 ? (
            <li className="px-4 py-3 text-sm text-ink-muted">{loading ? 'Đang tra…' : 'Không tìm thấy từ phù hợp.'}</li>
          ) : (
            hits.map(({ entry }) => (
              <li key={`${entry.hanzi}-${entry.pinyin}`} className="flex items-baseline gap-3 px-4 py-3">
                <span className="font-hanzi text-2xl text-ink">{entry.hanzi}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-primary">{entry.pinyin}</span>
                  <span className="block truncate text-sm text-ink-muted">{entry.meaning}</span>
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </section>
  );
}
