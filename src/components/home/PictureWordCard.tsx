import React, { useState } from 'react';
import { ArrowRight, ChevronRight, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { speakChinese } from '../../utils/speech';

const CARDS = [
  { word: '温暖', pinyin: 'wēnnuǎn', meaning: 'ấm áp', image: '/illustrations/warm-sun.webp', alt: 'Cừu nhỏ quàng khăn, ôm tách trà nóng bên cửa sổ đầy nắng.' },
  { word: '融会贯通', pinyin: 'róng huì guàn tōng', meaning: 'hiểu thấu và vận dụng linh hoạt', image: '/illustrations/learning-connections.webp', alt: 'Hai mảnh ghép khớp vào nhau khi cừu nhỏ đọc sách trong thư viện.' },
  { word: '山水', pinyin: 'shānshuǐ', meaning: 'non nước, sơn thủy', image: '/brand/study-landscape.webp', alt: 'Dòng sông uốn quanh chân núi trong tranh sơn thủy.' },
];

export function PictureWordCard({ eager = false }: { eager?: boolean }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const card = CARDS[index];
  return (
    <figure className="picture-word-card" aria-label="Học từ qua tranh">
      <div className="picture-stage">
        <img key={card.image} src={card.image} alt={card.alt} width="860" height="575" loading={eager ? 'eager' : 'lazy'} />
        <span className="picture-count">Từ qua tranh · {index + 1}/{CARDS.length}</span>
      </div>
      <figcaption>
        <div aria-live="polite">
          <p lang="zh-CN" className="font-hanzi text-3xl font-semibold">{card.word}</p>
          <p className="text-sm text-ink-muted">{card.pinyin}</p>
          {revealed && <p className="mt-1 font-semibold">{card.meaning}</p>}
        </div>
        <div className="picture-actions">
          <button type="button" aria-label={`Nghe phát âm ${card.word}`} onClick={() => speakChinese(card.word)}><Volume2 size={17}/></button>
          <button type="button" aria-expanded={revealed} onClick={() => setRevealed(v => !v)}>{revealed ? 'Ẩn nghĩa' : 'Xem nghĩa'}</button>
          <button type="button" aria-label="Xem tranh tiếp theo" onClick={() => { setIndex((index + 1) % CARDS.length); setRevealed(false); }}><ChevronRight size={18}/></button>
        </div>
      </figcaption>
      {revealed && <Link className="picture-dictionary" to={`/tu-dien?q=${encodeURIComponent(card.word)}`}>Tra từ {card.word} <ArrowRight size={15}/></Link>}
    </figure>
  );
}
