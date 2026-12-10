import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ImageOff, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';

const CARDS = [
  { word: '温暖', pinyin: 'wēnnuǎn', meaning: 'ấm áp', image: '/illustrations/warm-sun.webp', alt: 'Cừu trắng quàng khăn đỏ, cầm tách trà trong nắng xuân.' },
  { word: '茶', pinyin: 'chá', meaning: 'trà', image: '/illustrations/food_coffee_tea.webp', alt: 'Bộ ấm trà trắng xanh và hai chén trà bên khung cửa đầy cây xanh.' },
  { word: '学习', pinyin: 'xuéxí', meaning: 'học tập', image: '/illustrations/study-courtyard.webp', alt: 'Hai người bạn cùng học với chú cừu DonDon bên cuốn sách mở trong sân vườn.' },
  { word: '融会贯通', pinyin: 'róng huì guàn tōng', meaning: 'hiểu thấu và vận dụng linh hoạt', image: '/illustrations/learning-connections.webp', alt: 'Một bạn nữ nối các thẻ học với nhau bên cuốn sách đang mở.' },
  { word: '山水', pinyin: 'shānshuǐ', meaning: 'non nước, sơn thủy', image: '/brand/study-landscape.webp', alt: 'Tranh sơn thủy xanh mát với núi lớp lớp và dòng sông uốn quanh.' },
];

export function PictureWordCard({ eager = false }: { eager?: boolean }) {
  const [index, setIndex] = useState(0);
  const [leavingIndex, setLeavingIndex] = useState<number | null>(null);
  const [transitionReady, setTransitionReady] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const cleanupTimer = useRef<number | undefined>(undefined);
  const card = CARDS[index];

  useEffect(() => () => window.clearTimeout(cleanupTimer.current), []);

  useEffect(() => {
    const nextImage = new Image();
    nextImage.src = CARDS[(index + 1) % CARDS.length].image;
  }, [index]);

  const showCard = (direction: number) => {
    if (leavingIndex !== null) return;
    window.clearTimeout(cleanupTimer.current);
    setTransitionReady(false);
    setLeavingIndex(index);
    setIndex((current) => (current + direction + CARDS.length) % CARDS.length);
    setRevealed(false);
  };

  const finishLoading = () => {
    if (leavingIndex === null) return;
    setTransitionReady(true);
    cleanupTimer.current = window.setTimeout(() => setLeavingIndex(null), 420);
  };

  return (
    <figure className="picture-word-card" aria-label="Học từ qua tranh">
      <div className="picture-stage">
        <div className="picture-stage-skeleton" aria-hidden="true" />
        {leavingIndex !== null && (
          <ProgressiveImage
            key={CARDS[leavingIndex].image}
            src={CARDS[leavingIndex].image}
            alt=""
            aria-hidden="true"
            width="800"
            height="500"
            loading="lazy"
            className={`picture-stage-image picture-stage-image--previous${transitionReady ? ' picture-stage-image--leaving' : ''}`}
          />
        )}
        <ProgressiveImage
          key={card.image}
          src={card.image}
          alt={card.alt}
          width="800"
          height="500"
          loading={eager ? 'eager' : 'lazy'}
          className={`picture-stage-image${transitionReady && leavingIndex !== null ? ' picture-stage-image--entering' : ''}`}
          onImageLoaded={finishLoading}
          onImageError={finishLoading}
          fallback={(
            <span className="picture-image-fallback">
              <span lang="zh-CN" className="font-hanzi">{card.word}</span>
              <ImageOff size={18} aria-hidden="true" />
            </span>
          )}
        />
      </div>

      <figcaption>
        <div className="picture-word-copy" aria-live="polite">
          <p lang="zh-CN" className="picture-word-hanzi font-hanzi">{card.word}</p>
          <p className="picture-word-pinyin">{card.pinyin}</p>
          <p className={`picture-word-meaning${revealed ? ' is-revealed' : ''}`} aria-hidden={!revealed}>{card.meaning}</p>
        </div>
        <div className="picture-actions">
          <span className="picture-card-count" aria-label={`Tranh ${index + 1} trên ${CARDS.length}`}>{index + 1} / {CARDS.length}</span>
          <button type="button" aria-label={`Nghe phát âm ${card.word}`} onClick={() => speakChinese(card.word)}><Volume2 size={17} /></button>
          <button type="button" aria-expanded={revealed} onClick={() => setRevealed((value) => !value)}>{revealed ? 'Ẩn nghĩa' : 'Xem nghĩa'}</button>
          <button type="button" aria-label="Xem tranh trước" disabled={leavingIndex !== null} onClick={() => showCard(-1)}><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Xem tranh tiếp theo" disabled={leavingIndex !== null} onClick={() => showCard(1)}><ChevronRight size={18} /></button>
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
