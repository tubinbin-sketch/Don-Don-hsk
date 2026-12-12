import React, { useId, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Eye, EyeOff, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PICTURE_WORDS } from '../../data/pictureWords';
import { speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';

export function PictureWordCard({ showcase = false }: { showcase?: boolean }) {
  const [index, setIndex] = useState(0);
  const [readyIndex, setReadyIndex] = useState<number | null>(null);
  const [retainedIndex, setRetainedIndex] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const meaningId = useId();
  const card = PICTURE_WORDS[index];
  const previous = retainedIndex !== null && retainedIndex !== index ? PICTURE_WORDS[retainedIndex] : null;

  function move(step: number) {
    setRetainedIndex(readyIndex);
    setIndex((current) => (current + step + PICTURE_WORDS.length) % PICTURE_WORDS.length);
    setRevealed(false);
  }

  return (
    <section
      className={showcase ? 'picture-reader picture-reader--wide' : 'picture-reader'}
      aria-label="Học từ qua tranh"
      aria-roledescription="bộ thẻ"
      onKeyDown={(event) => {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div className="picture-reader-head">
        <h2>{showcase ? 'Học thử qua tranh' : 'Học qua tranh'}</h2>
        <div className="picture-navigation">
          <span className="picture-card-count" aria-label={`Tranh ${index + 1} trên ${PICTURE_WORDS.length}`}>{index + 1} / {PICTURE_WORDS.length}</span>
          <button type="button" aria-label="Xem tranh trước" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <button type="button" aria-label="Xem tranh tiếp theo" onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
      </div>
      <figure className="picture-word-card">
        <div
          className="picture-stage"
          aria-busy={readyIndex !== index}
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
            onImageLoaded={() => setReadyIndex(index)}
            onImageError={() => setReadyIndex(index)}
            fallback={<span lang="zh-Hans" className="font-hanzi">{card.word}</span>}
          />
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
            <button type="button" aria-expanded={revealed} aria-controls={`${meaningId} ${meaningId}-example`} onClick={() => setRevealed((value) => !value)}>
              {revealed ? <EyeOff size={17} /> : <Eye size={17} />}
              {revealed ? 'Ẩn nghĩa' : 'Xem nghĩa'}
            </button>
            <Link className="picture-dictionary" to={`/tu-dien?q=${encodeURIComponent(card.word)}`}>
              Tra từ điển <ArrowUpRight size={17} />
            </Link>
          </div>
        </figcaption>
      </figure>
    </section>
  );
}
