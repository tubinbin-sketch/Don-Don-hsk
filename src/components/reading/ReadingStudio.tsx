import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, Search, X } from 'lucide-react';
import { useLibraryParams } from '../../hooks/useLibraryParams';
import { RoomHeader } from '../ui/RoomHeader';
import { ProgressiveImage } from '../ProgressiveImage';
import { GENRE_LABELS, TIER_LABELS, type ReadingPassage } from '../../data/readingLibrary';
import { getDailyStudyProgress } from '../../utils/hskStudyHelpers';
import { ReadingPassageView, type ReadingDeckProps } from './ReadingPassageView';
import { genres, readingCover, readingShelf, tiers } from './readingShelf';
import './readingShelf.css';

const BATCH = 12;

export function ReadingStudio(props: ReadingDeckProps) {
  const [params, updateParams] = useLibraryParams();
  const { tier, genre, query, list } = useMemo(() => readingShelf(params), [params]);
  const index = list.findIndex(p => p.id === params.get('bai'));
  const open = list[index];
  const [limit, setLimit] = useState(BATCH);
  const input = useRef<HTMLInputElement>(null);
  const shelf = useRef<HTMLUListElement>(null);
  const previous = useRef<string | null>(null);

  // A deep link can open a reading well beyond the first batch. Going back should
  // land on that exact cover, including when using the browser Back button.
  useEffect(() => {
    if (open) {
      previous.current = open.id;
      setLimit(n => Math.max(n, Math.ceil((index + 1) / BATCH) * BATCH));
    } else if (previous.current) {
      const position = list.findIndex(p => p.id === previous.current);
      previous.current = null;
      const card = shelf.current?.children[position]?.querySelector('button');
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [open, index, list]);

  function onOpen(passage?: ReadingPassage) {
    updateParams({ bai: passage?.id ?? null, cau: null }, !!open);
  }

  if (open) return <ReadingPassageView key={open.id} {...props} passage={open}
    next={list[index + 1]} onOpen={onOpen} />;

  function filter(key?: 'tim' | 'cap' | 'loai', value?: string) {
    if (!key) input.current?.focus();
    setLimit(BATCH);
    updateParams({
      bai: null, cau: null,
      ...(key ? { [key]: value ?? null } : { tim: null, cap: null, loai: null }),
    });
  }

  const completed = new Set(getDailyStudyProgress(props.slides).completedActivitiesToday?.map(a => a.id));
  return (
    <div className="reading-shelf" data-testid="reading-studio">
      <RoomHeader skill="read" icon={BookOpen} title="Phòng đọc" hanzi="阅读"
        description="Chạm vào chữ Hán trong bài để tra từ và nghe phát âm." testId="reading-studio-header" />
      <div className="reading-filters" role="search" aria-label="Tìm bài đọc">
        <div className="reading-search">
          <Search size={18} aria-hidden="true"/>
          <input type="search" ref={input} aria-label="Tìm bài theo tên, tác giả hoặc cấp HSK" value={query}
            placeholder="Tên bài, tác giả, HSK…" maxLength={100}
            onChange={event => filter('tim', event.target.value)} />
          {query && <button type="button" aria-label="Xóa từ tìm" onClick={() => {
            filter('tim');
            input.current?.focus();
          }}><X size={17}/></button>}
        </div>
        <select aria-label="Cấp độ" value={tier} onChange={event => filter('cap', event.target.value)}>
          <option value="">Mọi cấp độ</option>
          {tiers.map(t => <option key={t} value={t} title={TIER_LABELS[t].hint}>{t === 'cao-cap' ? 'Cao cấp' : TIER_LABELS[t].label}</option>)}
        </select>
        <select aria-label="Chủ đề" value={genre} onChange={event => filter('loai', event.target.value)}>
          <option value="">Mọi chủ đề</option>
          {genres.map(g => <option key={g} value={g}>{GENRE_LABELS[g]}</option>)}
        </select>
      </div>
      <div className="reading-results">
        <p role="status">{list.length} bài đọc</p>
        {(tier || genre || query) && <button type="button" onClick={() => filter()}>Xóa bộ lọc</button>}
      </div>
      {list.length === 0 ? (
        <p className="reading-empty">Chưa có bài phù hợp. Thử tên bài ngắn hơn hoặc đổi bộ lọc.</p>
      ) : (
        <ul ref={shelf} className="reading-books">
          {list.slice(0, limit).map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => onOpen(p)} data-testid={`reading-item-${p.id}`}>
                <ProgressiveImage src={readingCover(p)} alt="" width={96} height={112} fetchPriority="low"/>
                <span className="reading-caption">
                  <span className="reading-meta"><b>HSK {p.levels.join('–')}</b>{GENRE_LABELS[p.genre]}</span>
                  <span lang="zh-Hans" className="font-hanzi">{p.title}</span>
                  <span>{p.titleVi}</span>
                  {completed.has('read-' + p.id)
                    ? <small className="reading-done"><Check size={14}/> Đã trả lời đúng hôm nay</small>
                    : <small>{p.lines.length} dòng</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && (
        <button type="button" className="reading-more" onClick={() => {
          setLimit(limit + BATCH);
          requestAnimationFrame(() => shelf.current?.children[limit]?.querySelector('button')?.focus());
        }}>Xem thêm {Math.min(BATCH, list.length - limit)} bài <ChevronDown size={17}/></button>
      )}
    </div>
  );
}

export default ReadingStudio;
