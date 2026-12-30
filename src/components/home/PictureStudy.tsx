import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, ChevronDown, LayoutGrid, Search, Volume2, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { dailyPictureIndex, PICTURE_TOPICS, PICTURE_WORDS } from '../../data/pictureWords';
import { searchPictures, type PictureMatch } from '../../utils/pictureSearch';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';
import { PictureWordCard, type PictureWordCardProps } from './PictureWordCard';
import './pictureStudy.css';

const batch = 12;
const libraryPath = '/?tranh=thu-vien';
const empty = { query: '', topic: '', limit: batch };

function PictureTile({ match, topic, onChoose }: {
  match: PictureMatch; topic: string; onChoose: () => void;
}) {
  const { card } = match;
  const params = new URLSearchParams({ tranh: card.word });
  if (topic) params.set('chu-de', topic);
  return <li>
    <Link to={'/?' + params} state={{ fromPictures: 'library' }} onClick={onChoose} data-picture={card.word}>
      <ProgressiveImage src={card.image} alt="" width="320" height="200"/>
      <div className="picture-tile-caption">
        <strong className="font-hanzi" lang="zh-Hans">{card.word}</strong>
        <span lang="zh-Latn-pinyin">{card.pinyin}</span>
        <p>{card.meaning}</p>
      </div>
    </Link>
    <button type="button" aria-label={'Nghe ' + card.word + ' · ' + card.pinyin}
      onClick={() => speakChinese(card.word, undefined, card.pinyin)}><Volume2 size={18} aria-hidden="true"/></button>
  </li>;
}

/** The search stays in this visit only. Card links can still be shared or bookmarked. */
export default function PictureStudy({ back, ...props }: PictureWordCardProps & { back: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const library = params.get('tranh') === 'thu-vien';
  const source = location.state?.fromPictures;
  const input = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const lastSelection = useRef('');
  const previous = useRef(library);
  const [filter, setFilter] = useState(empty);
  const { query, topic, limit } = filter;
  const matches = useMemo(() => library ? searchPictures(query, topic) : [], [library, query, topic]);
  const nextBatch = Math.min(batch, matches.length - limit);

  function focusTile(index: number) {
    const link = grid.current?.children[index]?.querySelector('a');
    if (!link) return;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  useEffect(() => {
    if (previous.current === library) return;
    previous.current = library;
    cancelChineseSpeech();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (library && lastSelection.current) {
      const index = matches.findIndex(m => m.card.word === lastSelection.current);
      lastSelection.current = '';
      if (index >= 0 && index < limit) {
        focusTile(index);
        return;
      }
    }
    document.querySelector<HTMLElement>('#home-pictures h1')?.focus({ preventScroll: true });
  }, [library, matches, limit]);

  function reset() {
    setFilter(empty);
    input.current?.focus();
  }

  function openLibrary() {
    if (source === 'library') {
      navigate(-1);
      return;
    }
    const current = PICTURE_TOPICS.find(t => t.name === params.get('chu-de'));
    setFilter({ ...empty, topic: current?.name ?? '' });
    navigate(libraryPath, { state: { fromPictures: 'card' } });
  }

  function closeLibrary() {
    if (source === 'card') navigate(-1);
    else navigate('/?tranh=' + encodeURIComponent(PICTURE_WORDS[dailyPictureIndex()].word), { state: { fromPictures: 'library' } });
  }

  return <div id="home-pictures" onKeyDown={e => {
    if (!library || e.key !== 'Escape') return;
    e.preventDefault();
    if (query) {
      setFilter({ ...filter, query: '', limit: batch });
      input.current?.focus();
    } else closeLibrary();
  }}>
    <div className="picture-view-nav">
      {back}
      {library
        ? <button type="button" onClick={closeLibrary}><BookOpen size={17}/>{source === 'card' ? 'Về thẻ' : 'Từ hôm nay'}</button>
        : <button type="button" onClick={openLibrary} data-testid="picture-library-open"><LayoutGrid size={17}/>Thư viện tranh</button>}
    </div>
    {!library ? <PictureWordCard {...props} wide/> :
      <section className="picture-library" aria-labelledby="picture-library-title" data-testid="picture-library">
        <header>
          <h1 id="picture-library-title" tabIndex={-1}>Thư viện tranh</h1>
          <p role="status">{matches.length} từ{!query.trim() && !topic && ' · ' + PICTURE_TOPICS.length + ' chủ đề'}</p>
        </header>
        <div className="picture-filters" role="search" aria-label="Tìm trong thư viện tranh">
          <div>
            <Search size={19} aria-hidden="true"/>
            <input ref={input} type="search" autoComplete="off" maxLength={72} spellCheck={false}
              aria-label="Tìm tranh theo chữ Hán, pinyin hoặc nghĩa tiếng Việt" placeholder="Chữ Hán, pinyin hoặc tiếng Việt"
              value={query} onChange={e => setFilter({ ...filter, query: e.target.value, limit: batch })}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing || !matches.length) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  focusTile(0);
                } else if (e.key === 'Enter' && matches.length === 1) {
                  e.preventDefault();
                  grid.current?.querySelector('a')?.click();
                }
              }}/>
            {query && <button type="button" aria-label="Xóa từ tìm kiếm"
              onClick={() => { setFilter({ ...filter, query: '', limit: batch }); input.current?.focus(); }}>
              <X size={18}/>
            </button>}
          </div>
          <select aria-label="Lọc tranh theo chủ đề" value={topic} onChange={e => setFilter({ ...filter, topic: e.target.value, limit: batch })}>
            <option value="">Tất cả chủ đề</option>
            {PICTURE_TOPICS.map(t => <option key={t.name} value={t.name}>{t.name} · {t.cards.length}</option>)}
          </select>
        </div>
        {!matches.length ? <div className="picture-no-match">
          <Search size={26} aria-hidden="true"/>
          <h2>Chưa tìm thấy tranh phù hợp</h2>
          <p>{topic ? 'Thử tìm trong tất cả chủ đề.' : 'Thử một từ ngắn hơn hoặc gõ pinyin không dấu.'}</p>
          {topic && query.trim()
            ? <button type="button" onClick={() => { setFilter({ ...empty, query }); input.current?.focus(); }}>
              Tìm trong tất cả chủ đề <ArrowRight size={17}/></button>
            : <button type="button" onClick={reset}>Xem tất cả tranh <ArrowRight size={17}/></button>}
        </div> : <ul ref={grid} className="picture-tiles" aria-label="Chọn tranh để học">
          {matches.slice(0, limit).map(match => <PictureTile key={match.card.word} match={match} topic={topic}
            onChoose={() => { lastSelection.current = match.card.word; }}/>)}
        </ul>}
        {nextBatch > 0 && <button type="button" className="picture-load" onClick={() => {
          setFilter({ ...filter, limit: limit + batch });
          requestAnimationFrame(() => focusTile(limit));
        }}>Xem thêm {nextBatch} tranh <ChevronDown size={17}/></button>}
      </section>}
  </div>;
}
