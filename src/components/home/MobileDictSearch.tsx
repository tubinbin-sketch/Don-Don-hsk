import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Mic, Search, X } from 'lucide-react';
import { lookupSearch } from '../../utils/dictionaryClient';
import type { DictSearchHit } from '../../utils/dictionarySearch';

/** Ô tra từ trên trang chủ điện thoại: kết quả hiện ngay bên dưới, không chuyển trang. */
export function MobileDictSearch() {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<DictSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : undefined;

  const startVoice = () => {
    if (!SpeechRecognitionCtor || listening) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRecognitionCtor as any)();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const text = e.results[0]?.[0]?.transcript ?? '';
      if (text) setQuery(text.replace(/[。，！？\s]/g, ''));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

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
          placeholder="Tra từ hoặc pinyin…"
          aria-label="Tra từ"
          data-testid="home-mobile-dict-input"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle"
        />
        {Boolean(SpeechRecognitionCtor) && (
          <button
            type="button"
            onClick={startVoice}
            aria-label={listening ? 'Đang nghe…' : 'Tra bằng giọng nói'}
            aria-pressed={listening}
            data-testid="home-mobile-dict-mic"
            className={`grid h-9 w-9 place-items-center rounded-full cursor-pointer ${
              listening ? 'bg-primary text-on-primary animate-pulse' : 'text-ink-muted hover:bg-surface-2'
            }`}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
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
              <li key={`${entry.hanzi}-${entry.pinyin}`}>
                <Link to={`/tu-dien?q=${encodeURIComponent(entry.hanzi)}`} className="flex items-center gap-3 px-4 py-3">
                  <span lang="zh-Hans" className="font-hanzi text-2xl text-ink">{entry.hanzi}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-primary">{entry.pinyin}</span>
                    <span className="block truncate text-sm text-ink-muted">{entry.meaning}</span>
                  </span>
                  <ChevronRight size={16}/>
                </Link>
              </li>
            ))
          )}
          <li><Link className="flex min-h-11 items-center px-4 text-sm font-semibold text-primary-text"
            to={`/tu-dien?q=${encodeURIComponent(q)}`}>Mở từ điển</Link></li>
        </ul>
      )}
    </section>
  );
}
