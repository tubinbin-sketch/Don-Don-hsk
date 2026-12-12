import React from 'react';
import { BookOpen, Check } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { RoomHeader } from '../ui/RoomHeader';
import { useReveal } from '../../hooks/useReveal';
import { GENRE_LABELS, READING_PASSAGES, TIER_LABELS, type ReadingPassage, type ReadingTier } from '../../data/readingLibrary';
import { getDailyStudyProgress } from '../../utils/hskStudyHelpers';
import { ReadingPassageView, type ReadingDeckProps } from './ReadingPassageView';

const genres = Array.from(new Set(READING_PASSAGES.map(p => p.genre)));
const tiers = Object.keys(TIER_LABELS) as ReadingTier[];

export function ReadingStudio(props: ReadingDeckProps) {
  useReveal();
  const [params, setParams] = useSearchParams();
  const tier = tiers.find(t => t === params.get('cap')) || 'all';
  const genre = genres.find(g => g === params.get('loai')) || 'all';
  const list = READING_PASSAGES.filter(
    p => (tier === 'all' || p.tier === tier) && (genre === 'all' || p.genre === genre)
  );
  const index = list.findIndex(p => p.id === params.get('bai'));
  const open = list[index];

  function onOpen(passage?: ReadingPassage) {
    const next = new URLSearchParams(params);
    next.delete('cau');
    if (passage) next.set('bai', passage.id);
    else next.delete('bai');
    setParams(next, { replace: !!open });
    if (!passage) window.scrollTo({ top: 0, behavior: 'instant' });
  }

  if (open) return <ReadingPassageView key={open.id} {...props} passage={open}
    next={list[index + 1]} onOpen={onOpen} />;

  function filter(key: string, value?: string) {
    const next = new URLSearchParams(params);
    next.delete('bai');
    next.delete('cau');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const completed = new Set(getDailyStudyProgress(props.slides).completedActivitiesToday?.map(a => a.id));
  const chip = (active: boolean) =>
    `min-h-11 px-3.5 rounded-full text-sm font-medium border cursor-pointer ${
      active ? 'bg-primary text-on-primary border-primary' : 'bg-surface text-ink-muted border-border hover:text-ink'
    }`;

  return (
    <div className="mx-auto max-w-5xl space-y-4" data-testid="reading-studio">
      <RoomHeader skill="read" icon={BookOpen} title="Phòng đọc" hanzi="阅读" description="Chọn bài theo cấp độ và chủ đề. Chạm vào một chữ trong bài để tra từ." testId="reading-studio-header" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Cấp độ">
          <button type="button" aria-pressed={tier === 'all'} className={chip(tier === 'all')} onClick={() => filter('cap')}>Mọi cấp độ</button>
          {tiers.map((t) => (
            <button key={t} type="button" title={TIER_LABELS[t].hint} aria-pressed={tier === t} className={chip(tier === t)} onClick={() => filter('cap', t)}>
              {TIER_LABELS[t].label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Chủ đề">
          <button type="button" aria-pressed={genre === 'all'} className={chip(genre === 'all')} onClick={() => filter('loai')}>Mọi chủ đề</button>
          {genres.map((g) => (
            <button key={g} type="button" aria-pressed={genre === g} className={chip(genre === g)} onClick={() => filter('loai', g)}>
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
              <button type="button" onClick={() => onOpen(p)} data-testid={`reading-item-${p.id}`} className="h-full w-full text-left rounded-2xl bg-surface border border-border p-4 hover:border-primary transition cursor-pointer">
                <div className="flex items-center gap-2 text-[11px] text-ink-subtle">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  {TIER_LABELS[p.tier].label} · {GENRE_LABELS[p.genre]} · HSK {p.levels.join('–')}
                </div>
                {completed.has('read-' + p.id) && <span className="inline-flex mt-2 items-center gap-1 text-xs font-semibold text-primary-text"><Check size={14}/> Đã trả lời đúng hôm nay</span>}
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
