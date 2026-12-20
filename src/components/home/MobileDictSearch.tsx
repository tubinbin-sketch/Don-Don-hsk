import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Mic, Search, Square, X } from 'lucide-react';
import { lookupSearch } from '../../utils/dictionaryClient';
import { hasHanzi, type DictSearchHit } from '../../utils/dictionarySearch';
import { searchPages } from '../../utils/globalSearch';
import {
  describeSpeechFailure, isSpeechRecognitionSupported, startChineseSpeechRecognition,
} from '../../utils/speech';

type LookupResult = { query: string; hits: DictSearchHit[] | null };

/** Lối tắt có ngay cả khi từ điển chưa tải xong. Enter vẫn mở ô tra từ. */
export function MobileDictSearch({ includeTeacher = false }: { includeTeacher?: boolean }) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(false);
  const [composing, setComposing] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [retry, setRetry] = useState(0);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const q = composing ? '' : query.trim();
  const dictionaryPath = '/tu-dien?q=' + encodeURIComponent(q);
  const pages = useMemo(() => {
    if (q.length < 3 && !/^3d$/i.test(q) && !hasHanzi(q)) return [];
    return searchPages(q, includeTeacher, 2);
  }, [q, includeTeacher]);

  useEffect(() => {
    if (!listening) return;
    let active = true;
    const stop = startChineseSpeechRecognition(({ transcript }) => {
      if (!active) return;
      const text = transcript.replace(/[。，！？\s]/g, '');
      if (text) setQuery(text);
      else setVoiceError('Chưa nghe rõ từ cần tra. Hãy thử lại.');
      setListening(false);
    }, reason => {
      if (!active) return;
      setVoiceError(reason && reason !== 'no-speech' && reason !== 'timeout'
        ? describeSpeechFailure(reason) : 'Chưa nghe rõ từ cần tra. Hãy thử lại.');
      setListening(false);
    });
    return () => {
      active = false;
      stop();
    };
  }, [listening]);

  useEffect(() => {
    if (!q) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const hits = await lookupSearch(q, { limit: 8 }).catch(() => null);
      if (!cancelled) setResult({ query: q, hits });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q, retry]);

  function changeQuery(text: string) {
    setListening(false);
    setVoiceError('');
    setQuery(text);
  }

  const hits = result?.query === q ? result.hits : undefined;
  return (
    <section className="lg:hidden space-y-2" data-testid="home-mobile-dict-search" aria-label="Tìm nhanh"
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setActive(false); }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.keyCode === 229) return;
        changeQuery('');
        input.current?.focus();
        setActive(false);
      }}>
      <div className="flex h-12 items-center gap-1 rounded-2xl border border-border bg-surface pl-4 pr-1 shadow-(--ds-shadow-card) has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-focus">
        <Search className="mr-1 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
        <input
          ref={input}
          type="search"
          enterKeyHint="search"
          value={query}
          onFocus={() => setActive(true)}
          onClick={() => setActive(true)}
          onChange={e => changeQuery(e.target.value)}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === 'Enter' && q) navigate(dictionaryPath);
          }}
          placeholder="Tra từ, tìm tính năng…"
          aria-label="Tra từ, pinyin hoặc tìm tính năng"
          data-testid="home-mobile-dict-input"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink focus-visible:outline-none! focus-visible:shadow-none! placeholder:text-ink-subtle [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" onClick={() => { changeQuery(''); input.current?.focus(); }}
            aria-label="Xóa ô tra" className="grid size-11 place-items-center rounded-full text-ink-muted">
            <X size={17}/>
          </button>
        )}
        {isSpeechRecognitionSupported() && (
          <button
            type="button"
            onClick={() => { setVoiceError(''); setListening(!listening); }}
            aria-label={listening ? 'Dừng nghe' : 'Tra bằng giọng nói'}
            aria-pressed={listening}
            data-testid="home-mobile-dict-mic"
            className={`grid size-11 place-items-center rounded-full cursor-pointer ${
              listening ? 'bg-primary text-on-primary' : 'text-ink-muted hover:bg-surface-2'
            }`}
          >
            {listening ? <Square size={16} fill="currentColor"/> : <Mic size={18}/>}
          </button>
        )}
      </div>
      {active && !query && !listening && !voiceError && (
        <nav className="overview-suggestions" aria-label="Mở nhanh">
          <Link to="/shadowing?city=beijing">Nhập vai 3D</Link>
          <Link to="/doc">Đọc truyện</Link>
          <Link to="/van-hoc">Ngữ pháp</Link>
        </nav>
      )}
      {(listening || voiceError) && (
        <p role="status" className="px-2 text-sm text-ink-muted">
          {listening ? 'Đang nghe… Hãy đọc từ tiếng Trung.' : voiceError}
        </p>
      )}
      {q && (
        <ul
          className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-(--ds-shadow-card)"
          data-testid="home-mobile-dict-results"
          aria-live="polite"
        >
          {pages.map(page => (
            <li key={page.id}>
              <Link to={page.path} data-testid={`home-search-page-${page.id}`}
                className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                <ArrowUpRight size={18} className="shrink-0 text-primary-text" aria-hidden="true" />
                {page.title}
              </Link>
            </li>
          ))}
          {hits === null ? (
            <li className="flex items-center justify-between gap-2 px-4 text-sm text-ink-muted">
              Chưa tải được từ điển.
              <button type="button" className="min-h-11 shrink-0 font-semibold text-primary-text"
                onClick={() => { setResult(null); setRetry(n => n + 1); }}>Thử lại</button>
            </li>
          ) : !hits?.length && !pages.length ? (
            <li className="px-4 py-3 text-sm text-ink-muted">
              {hits ? 'Không tìm thấy từ phù hợp.' : 'Đang tra…'}
            </li>
          ) : (
            hits?.map(({ entry }) => (
              <li key={`${entry.hanzi}-${entry.pinyin}`}>
                <Link to={`/tu-dien?q=${encodeURIComponent(entry.hanzi)}`} className="flex items-center gap-3 px-4 py-3">
                  <span lang="zh-Hans" className="font-hanzi max-w-2/5 wrap-anywhere text-2xl text-ink">{entry.hanzi}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-primary-text wrap-anywhere">{entry.pinyin}</span>
                    <span className="block truncate text-sm text-ink-muted">{entry.meaning}</span>
                  </span>
                  <ChevronRight size={16}/>
                </Link>
              </li>
            ))
          )}
          <li><Link className="flex min-h-11 items-center px-4 text-sm font-semibold text-primary-text"
            to={dictionaryPath}>Mở từ điển</Link></li>
        </ul>
      )}
    </section>
  );
}
