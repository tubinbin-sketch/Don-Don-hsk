import { WordModel } from '../toys/WordModel';
import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, BookmarkPlus, Check, ChevronLeft, ChevronRight, Eye, EyeOff, Volume2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { saveLearningReturnContext } from '../../utils/learningReturnContext';
import { dailyPictureIndex, PICTURE_TOPICS, PICTURE_WORDS } from '../../data/pictureWords';
import { PictureQuiz } from './PictureQuiz';
import type { VocabSlide } from '../../data/chineseData';
import { quickAddWordToPersonalFlashcards } from '../../utils/unifiedVocab';
import { loadStoredSrsRecords } from '../../utils/hskStudyHelpers';
import { speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';

export interface PictureWordCardProps {
  showcase?: boolean;
  wide?: boolean;
  slides?: VocabSlide[];
  onAddSlides?: (slides: VocabSlide[]) => void;
}

const modes = [
  { id: 'read', label: 'Xem thẻ' },
  { id: 'guess', label: 'Đoán từ' },
  { id: 'listen', label: 'Nghe và chọn' },
] as const;

export function PictureWordCard({ showcase = false, wide = false, slides = [], onAddSlides }: PictureWordCardProps) {
  const [mode, setMode] = useState<typeof modes[number]['id']>('read');
  const location = useLocation();
  const navigate = useNavigate();
  const reader = useRef<HTMLElement>(null);
  const params = new URLSearchParams(location.search);
  const topic = PICTURE_TOPICS.find(t => t.name === params.get('chu-de'))?.name || '';
  const cards = PICTURE_TOPICS.find(t => t.name === topic)?.cards ?? PICTURE_WORDS;
  const selectedIndex = cards.findIndex(c => c.word === params.get('tranh'));
  const index = selectedIndex >= 0 ? selectedIndex : showcase || topic ? 0 : dailyPictureIndex();
  const [restorePosition] = useState(showcase && selectedIndex >= 0);
  useEffect(() => {
    if (!restorePosition) return;
    const frame = requestAnimationFrame(() => reader.current?.scrollIntoView({ block: 'start', behavior: 'instant' }));
    return () => cancelAnimationFrame(frame);
  }, [restorePosition]);
  const [saved, setSaved] = useState(() => new Set(Object.values(loadStoredSrsRecords(slides)).map(record => record.hanzi)));
  const [ready, setReady] = useState<typeof cards[number] | null>(null);
  const [retained, setRetained] = useState<typeof cards[number] | null>(null);
  const revealed = params.get('nghia') === '1';
  const touch = useRef<{ x: number; y: number } | null>(null);
  const meaningId = useId();
  const card = cards[index];
  const previous = retained !== card ? retained : null;

  function showCard(name: string, start: number, showMeaning = false) {
    const source = PICTURE_TOPICS.find(t => t.name === name)?.cards ?? PICTURE_WORDS;
    const next = new URLSearchParams(location.search);
    next.set('tranh', source[start].word);
    if (name) next.set('chu-de', name);
    else next.delete('chu-de');
    if (showMeaning) next.set('nghia', '1');
    else next.delete('nghia');
    setRetained(ready);
    navigate({ search: next.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
  }

  function move(step: number) {
    showCard(topic, (index + step + cards.length) % cards.length);
  }

  function rememberCard() {
    params.set('tranh', card.word);
    saveLearningReturnContext({
      path: `${location.pathname}?${params}`, label: 'Học qua tranh', subtitle: card.word,
    });
  }

  function saveCard() {
    if (!onAddSlides || saved.has(card.word)) return;
    const result = quickAddWordToPersonalFlashcards({
      hanzi: card.word, pinyin: card.pinyin, meaning: card.meaning, hskLevel: slides.find(s => s.hanzi === card.word)?.hskLevel || 'Học qua tranh',
      sourceLabel: 'Học qua tranh',
      exampleHanzi: card.example.hanzi, examplePinyin: card.example.pinyin, exampleMeaning: card.example.meaning,
    }, slides, onAddSlides);
    if (result.slide) setSaved(prev => new Set(prev).add(card.word));
  }

  return (
    <section
      className={showcase || wide ? 'picture-reader picture-reader--wide' : 'picture-reader'}
      ref={reader}
      aria-label="Học từ qua tranh"
      aria-roledescription="bộ thẻ"
      onKeyDown={(event) => {
        if (mode !== 'read' || event.target instanceof HTMLSelectElement || event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div className="picture-reader-head">
        <h2>{showcase ? 'Học thử qua tranh' : 'Học qua tranh'}</h2>
        <select aria-label="Chọn chủ đề tranh" value={topic} onChange={e => showCard(e.target.value, 0)}>
          <option value="">Tất cả · {PICTURE_WORDS.length} từ</option>
          {PICTURE_TOPICS.map(t => <option key={t.name} value={t.name}>{t.name} · {t.cards.length}</option>)}
        </select>
      </div>
      <div className="picture-toolbar">
        <div className="picture-modes" role="group" aria-label="Cách học">
          {modes.map(m => <button key={m.id} type="button" aria-pressed={mode === m.id}
            onClick={() => {
              if (mode === m.id) return;
              setMode(m.id);
              setRetained(null);
              setReady(null);
            }}>{m.label}</button>)}
        </div>
        {mode === 'read' && (
        <div className="picture-navigation">
          {!showcase && <button type="button" className="picture-today" onClick={() => showCard('', dailyPictureIndex())}>Từ hôm nay</button>}
          <span className="picture-card-count">{index + 1} / {cards.length}</span>
          <button type="button" aria-label="Xem tranh trước" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <button type="button" aria-label="Xem tranh tiếp theo" onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
        )}
      </div>
      {mode !== 'read' ? (
        <PictureQuiz key={topic + mode} cards={cards} listen={mode === 'listen'} onClose={() => setMode('read')} />
      ) : (
      <figure className="picture-word-card">
        <div
          className="picture-stage"
          aria-busy={ready !== card}
          onTouchStart={({ touches }) => {
            touch.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
          }}
          onTouchCancel={() => { touch.current = null; }}
          onTouchEnd={({ changedTouches }) => {
            if (!touch.current) return;
            const dx = changedTouches[0].clientX - touch.current.x;
            const dy = changedTouches[0].clientY - touch.current.y;
            touch.current = null;
            if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
          }}
        >
          {previous && (
            <ProgressiveImage key={previous.image} src={previous.image} alt="" aria-hidden="true"
              className="picture-stage-image picture-stage-previous" />
          )}
          <ProgressiveImage
            key={card.image}
            src={card.image}
            alt={card.alt}
            width="800"
            height="500"
            className="picture-stage-image"
            onImageLoaded={() => setReady(card)}
            onImageError={() => setReady(card)}
            fallback={<span lang="zh-Hans" className="font-hanzi">{card.word}</span>}
          />
          <WordModel word={card.word} library />
        </div>
        <figcaption>
          <div className="picture-word-copy" aria-live="polite" aria-atomic="true">
            <div className="picture-pronunciation">
              <p lang="zh-Hans" className="picture-word-hanzi font-hanzi">{card.word}</p>
              <button type="button" aria-label={`Nghe phát âm ${card.word}`} onClick={() => speakChinese(card.word)}>
                <Volume2 size={21} />
              </button>
            </div>
            <p className="picture-word-pinyin" lang="zh-Latn-pinyin">{card.pinyin}</p>
            <p key={card.word} id={meaningId} className="picture-word-meaning" aria-hidden={!revealed}>{card.meaning}</p>
            <div className="picture-example">
              <button type="button" aria-label={`Nghe câu ví dụ ${card.example.hanzi}`} onClick={() => speakChinese(card.example.hanzi)}>
                <span lang="zh-Hans" className="font-hanzi">{card.example.hanzi}</span>
                <Volume2 size={17} />
              </button>
              <p lang="zh-Latn-pinyin">{card.example.pinyin}</p>
              <p key={card.word} id={`${meaningId}-example`} className="picture-translation" aria-hidden={!revealed}>{card.example.meaning}</p>
            </div>
          </div>
          <div className="picture-actions">
            <button type="button" aria-expanded={revealed} aria-controls={`${meaningId} ${meaningId}-example`} onClick={() => showCard(topic, index, !revealed)}>
              {revealed ? <EyeOff size={17} /> : <Eye size={17} />}
              {revealed ? 'Ẩn nghĩa' : 'Xem nghĩa'}
            </button>
            {onAddSlides && (saved.has(card.word) ? (
              <Link className="picture-review" onClick={rememberCard} to={`/flashcard?tu=${encodeURIComponent(card.word)}`}>
                <Check size={16}/> Đã lưu · Ôn ngay
              </Link>
            ) : (
              <button type="button" onClick={saveCard}><BookmarkPlus size={16}/> Lưu Flashcard</button>
            ))}
            <Link onClick={rememberCard} className="picture-dictionary" to={`/tu-dien?q=${encodeURIComponent(card.word)}`}>
              Tra từ điển <ArrowUpRight size={17} />
            </Link>
            <Link onClick={rememberCard} className="picture-dictionary" to={`/tu-dien?dich=${encodeURIComponent(card.example.hanzi)}`}>
              Dịch câu <ArrowUpRight size={17} />
            </Link>
          </div>
        </figcaption>
      </figure>
      )}
    </section>
  );
}
