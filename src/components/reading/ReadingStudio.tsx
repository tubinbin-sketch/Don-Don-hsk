import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Search, Volume2, X } from 'lucide-react';
import { useReveal } from '../../hooks/useReveal';
import {
  GENRE_LABELS,
  READING_PASSAGES,
  TIER_LABELS,
  type ReadingGenre,
  type ReadingPassage,
  type ReadingTier,
} from '../../data/readingLibrary';
import { lookupSearch } from '../../utils/dictionaryClient';
import type { DictEntry } from '../../utils/dictionarySearch';
import { speakChinese } from '../../utils/speech';

const HANZI_RE = /\p{Script=Han}/u;

interface Props {
  onLookupWord: (hanzi: string) => void;
}

/** Trang Đọc: bài ngắn theo cấp độ và thể loại; chạm chữ Hán để tra nhanh. */
export function ReadingStudio({ onLookupWord }: Props) {
  useReveal();
  const [tier, setTier] = useState<ReadingTier | 'all'>('all');
  const [genre, setGenre] = useState<ReadingGenre | 'all'>('all');
  const [open, setOpen] = useState<ReadingPassage | null>(null);
  const [showPinyin, setShowPinyin] = useState(true);
  const [lookup, setLookup] = useState<{ word: string; entry: DictEntry | null; loading: boolean } | null>(null);

  const genres = useMemo(
    () => Array.from(new Set(READING_PASSAGES.map((p) => p.genre))),
    []
  );
  const list = READING_PASSAGES.filter(
    (p) => (tier === 'all' || p.tier === tier) && (genre === 'all' || p.genre === genre)
  );

  const tapChar = async (line: string, index: number) => {
    setLookup({ word: line[index], entry: null, loading: true });
    for (let len = 4; len >= 1; len--) {
      const word = line.slice(index, index + len);
      if (word.length < len || !Array.from(word).every((c) => HANZI_RE.test(c))) continue;
      try {
        const hits = await lookupSearch(word, { limit: 5 });
        const exact = hits.find((h) => h.entry.hanzi === word);
        if (exact) {
          setLookup({ word, entry: exact.entry, loading: false });
          return;
        }
      } catch {
        break;
      }
    }
    setLookup({ word: line[index], entry: null, loading: false });
  };

  const chip = (active: boolean) =>
    `h-9 px-3.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
      active ? 'bg-primary text-on-primary border-primary' : 'bg-surface text-ink-muted border-border hover:text-ink'
    }`;

  if (open) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" data-testid="reading-passage-view">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => { setOpen(null); setLookup(null); }} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-ink-muted hover:bg-surface-2 cursor-pointer">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Danh sách bài
          </button>
          <label className="inline-flex items-center gap-2 text-xs text-ink-muted">
            <input type="checkbox" checked={showPinyin} onChange={(e) => setShowPinyin(e.target.checked)} />
            Hiện pinyin
          </label>
        </div>
        <header>
          <h2 lang="zh-CN" className="font-hanzi text-2xl font-bold text-ink">{open.title}</h2>
          <p className="text-sm text-ink-muted">{open.titleVi}{open.author ? ` · ${open.author}` : ''}</p>
          <p className="mt-1 text-xs text-ink-subtle">Chạm vào chữ Hán để tra nghĩa.</p>
        </header>
        <ol className="space-y-3">
          {open.lines.map((ln, li) => (
            <li key={li} className="rounded-2xl bg-surface border border-border p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p lang="zh-CN" className="font-hanzi text-xl leading-loose text-ink">
                  {Array.from(ln.hanzi).map((ch, ci) =>
                    HANZI_RE.test(ch) ? (
                      <button key={ci} type="button" onClick={() => tapChar(ln.hanzi, ci)} className="rounded px-px hover:bg-primary-soft focus-visible:bg-primary-soft cursor-pointer">
                        {ch}
                      </button>
                    ) : (
                      <span key={ci}>{ch}</span>
                    )
                  )}
                </p>
                {showPinyin && <p className="text-xs text-primary">{ln.pinyin}</p>}
                <p className="text-sm text-ink-muted">{ln.meaning}</p>
              </div>
              <button type="button" onClick={() => speakChinese(ln.hanzi)} aria-label="Nghe câu" className="w-9 h-9 shrink-0 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center cursor-pointer">
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
        {open.note && <p className="rounded-2xl bg-surface-2/80 p-4 text-sm text-ink-muted">{open.note}</p>}

        {lookup && (
          <div role="dialog" aria-label="Tra nhanh" data-testid="reading-lookup" className="fixed inset-x-4 bottom-20 z-40 mx-auto max-w-md rounded-2xl border border-border bg-surface p-4 shadow-(--ds-shadow-card) lg:bottom-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p lang="zh-CN" className="font-hanzi text-2xl font-bold text-ink">{lookup.word}</p>
                {lookup.loading ? (
                  <p className="text-sm text-ink-muted">Đang tra…</p>
                ) : lookup.entry ? (
                  <>
                    <p className="text-sm text-primary">{lookup.entry.pinyin}{lookup.entry.hanViet ? ` · ${lookup.entry.hanViet}` : ''}</p>
                    <p className="text-sm text-ink-muted line-clamp-3">{lookup.entry.meaning}</p>
                  </>
                ) : (
                  <p className="text-sm text-ink-muted">Không tìm thấy trong từ điển.</p>
                )}
              </div>
              <button type="button" onClick={() => setLookup(null)} aria-label="Đóng" className="w-8 h-8 grid place-items-center rounded-full hover:bg-surface-2 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => speakChinese(lookup.word)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-surface-2 px-3 text-xs font-semibold text-ink cursor-pointer">
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" /> Nghe
              </button>
              <button type="button" onClick={() => onLookupWord(lookup.word)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary cursor-pointer">
                <Search className="w-3.5 h-3.5" aria-hidden="true" /> Xem chi tiết & lưu flashcard
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4" data-testid="reading-studio">
      <header data-skill="read" data-testid="reading-studio-header" className="reveal flex items-center gap-3">
        <span className="skill-chip h-10 w-10 shrink-0" aria-hidden="true">
          <BookOpen className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink">
            Phòng đọc <span lang="zh-CN" className="skill-text font-hanzi text-sm font-medium">阅读</span>
          </h2>
          <p className="text-xs text-ink-muted">Chọn bài theo cấp và chủ đề; chạm vào từ để tra nhanh.</p>
        </div>
      </header>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Cấp độ">
          <button type="button" className={chip(tier === 'all')} onClick={() => setTier('all')}>Mọi cấp độ</button>
          {(Object.keys(TIER_LABELS) as ReadingTier[]).map((t) => (
            <button key={t} type="button" title={TIER_LABELS[t].hint} className={chip(tier === t)} onClick={() => setTier(t)}>
              {TIER_LABELS[t].label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Chủ đề">
          <button type="button" className={chip(genre === 'all')} onClick={() => setGenre('all')}>Mọi chủ đề</button>
          {genres.map((g) => (
            <button key={g} type="button" className={chip(genre === g)} onClick={() => setGenre(g)}>
              {GENRE_LABELS[g]}
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-ink-muted">Chưa có bài phù hợp bộ lọc này.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setOpen(p)} data-testid={`reading-item-${p.id}`} className="h-full w-full text-left rounded-2xl bg-surface border border-border p-4 hover:border-primary transition cursor-pointer">
                <div className="flex items-center gap-2 text-[11px] text-ink-subtle">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  {TIER_LABELS[p.tier].label} · {GENRE_LABELS[p.genre]} · HSK {p.levels.join(', ')}
                </div>
                <p lang="zh-CN" className="mt-1 font-hanzi text-lg font-semibold text-ink">{p.title}</p>
                <p className="text-sm text-ink-muted line-clamp-1">{p.titleVi}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ReadingStudio;
