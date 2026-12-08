import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight, ImageOff, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';

const CARDS = [
  { word: '温暖', pinyin: 'wēnnuǎn', meaning: 'ấm áp', image: '/illustrations/warm-sun.webp', alt: 'Cừu trắng quàng khăn đỏ, cầm tách trà trong nắng xuân.' },
  { word: '融会贯通', pinyin: 'róng huì guàn tōng', meaning: 'hiểu thấu và vận dụng linh hoạt', image: '/illustrations/learning-connections.webp', alt: 'Cô giáo cùng học trò mở sách và kết nối kiến thức.' },
  { word: '山水', pinyin: 'shānshuǐ', meaning: 'non nước, sơn thủy', image: '/brand/study-landscape.webp', alt: 'Tranh sơn thủy xanh mát với núi lớp lớp và dòng sông uốn quanh.' },
];

export function PictureWordCard({ eager = false }: { eager?: boolean }) {
  const [index, setIndex] = useState(0);
  const [leavingIndex, setLeavingIndex] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const cleanupTimer = useRef<number | undefined>(undefined);
  const card = CARDS[index];

  useEffect(() => () => window.clearTimeout(cleanupTimer.current), []);

  const showNextCard = () => {
    window.clearTimeout(cleanupTimer.current);
    setLeavingIndex(index);
    setIndex((current) => (current + 1) % CARDS.length);
    setRevealed(false);
    cleanupTimer.current = window.setTimeout(() => setLeavingIndex(null), 420);
  };

  return (
    <figure className="picture-word-card" aria-label="Học từ qua tranh">
      <div className="picture-stage">
        <div className="picture-stage-skeleton" aria-hidden="true" />
        {leavingIndex !== null && (
          <ProgressiveImage
            key={`leaving-${CARDS[leavingIndex].image}`}
            src={CARDS[leavingIndex].image}
            alt=""
            aria-hidden="true"
            width="860"
            height="575"
            loading="lazy"
            className="picture-stage-image picture-stage-image--leaving"
            onAnimationEnd={(event) => {
              if (event.animationName === 'picture-fade-out') setLeavingIndex(null);
            }}
          />
        )}
        <ProgressiveImage
          key={`current-${card.image}`}
          src={card.image}
          alt={card.alt}
          width="860"
          height="575"
          loading={eager ? 'eager' : 'lazy'}
          className={`picture-stage-image${leavingIndex !== null ? ' picture-stage-image--entering' : ''}`}
          fallback={(
            <span className="picture-image-fallback">
              <span lang="zh-CN" className="font-hanzi">{card.word}</span>
              <ImageOff size={18} aria-hidden="true" />
            </span>
          )}
          onAnimationEnd={(event) => {
            if (event.animationName === 'picture-fade-in') setLeavingIndex(null);
          }}
        />
      </div>

      <figcaption>
        <div className="picture-word-copy" aria-live="polite">
          <p lang="zh-CN" className="picture-word-hanzi font-hanzi">{card.word}</p>
          <p className="picture-word-pinyin">{card.pinyin}</p>
          <p className={`picture-word-meaning${revealed ? ' is-revealed' : ''}`} aria-hidden={!revealed}>{card.meaning}</p>
        </div>
        <div className="picture-actions">
          <button type="button" aria-label={`Nghe phát âm ${card.word}`} onClick={() => speakChinese(card.word)}><Volume2 size={17} /></button>
          <button type="button" aria-expanded={revealed} onClick={() => setRevealed((value) => !value)}>{revealed ? 'Ẩn nghĩa' : 'Xem nghĩa'}</button>
          <button type="button" aria-label="Xem tranh tiếp theo" onClick={showNextCard}><ChevronRight size={18} /></button>
        </div>
      </figcaption>
      <div className="picture-dictionary-slot">
        {revealed ? (
          <Link className="picture-dictionary" to={`/tu-dien?q=${encodeURIComponent(card.word)}`}>Tra từ {card.word} <ArrowRight size={15} /></Link>
        ) : <span aria-hidden="true" />}
      </div>
    </figure>
  );
}
