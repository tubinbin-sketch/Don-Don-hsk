import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Eye, EyeOff, Volume2 } from 'lucide-react';
import { dailyPictureIndex, PICTURE_WORDS } from '../../data/pictureWords';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';
import { usePictureNavigation } from './usePictureNavigation';

export function PicturePreview() {
  const [selected, setSelected] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const index = selected ?? dailyPictureIndex();
  const total = PICTURE_WORDS.length;
  const card = PICTURE_WORDS[index];
  const path = '/?tranh=' + encodeURIComponent(card.word);
  function move(direction: number) {
    cancelChineseSpeech();
    setSelected(previous => ((previous ?? index) + direction + total) % total);
  }
  const { onKeyDown, swipe } = usePictureNavigation(move);

  return (
    <section className="overview-picture" aria-labelledby="overview-picture-heading" onKeyDown={onKeyDown}>
      <header>
        <h2 id="overview-picture-heading">Học qua tranh</h2>
        <Link to={path} data-testid="home-picture-link">Xem bộ tranh <ArrowRight size={16}/></Link>
      </header>
      <div className="overview-postcard" {...swipe}>
        <Link to={path} aria-label={'Mở thẻ tranh ' + card.word}>
          <ProgressiveImage src={card.image} alt={card.alt} width="800" height="500" />
        </Link>
        <div aria-live="polite" aria-atomic="true">
          <div className="overview-reading">
            <span lang="zh-Hans" className="font-hanzi" data-testid="home-picture-word">{card.word}</span>
            <button type="button" onClick={() => speakChinese(card.word)} aria-label={'Nghe phát âm ' + card.word}>
              <Volume2 size={18}/>
            </button>
          </div>
          <p lang="zh-Latn-pinyin">{card.pinyin}</p>
          <p data-testid="home-picture-meaning">{hidden ? '•••' : card.meaning}</p>
        </div>
      </div>
      <div className="overview-picture-tools">
        <button type="button" onClick={() => setHidden(!hidden)} data-testid="home-picture-toggle">
          {hidden ? <Eye size={17}/> : <EyeOff size={17}/>} {hidden ? 'Hiện nghĩa' : 'Ẩn nghĩa'}
        </button>
        <button type="button" aria-label="Xem tranh trước" onClick={() => move(-1)}><ChevronLeft size={19}/></button>
        <span>{index + 1} / {total}</span>
        <button type="button" aria-label="Xem tranh tiếp theo" onClick={() => move(1)}><ChevronRight size={19}/></button>
      </div>
    </section>
  );
}
