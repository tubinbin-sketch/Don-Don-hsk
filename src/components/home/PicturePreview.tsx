import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Volume2 } from 'lucide-react';
import { dailyPictureIndex, PICTURE_WORDS } from '../../data/pictureWords';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { ProgressiveImage } from '../ProgressiveImage';
import { usePictureNavigation } from './usePictureNavigation';

export function PicturePreview() {
  const preview = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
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

  function togglePreview() {
    setExpanded(!expanded);
    // The summary often sits just above the bottom navigation.
    if (!expanded) requestAnimationFrame(() => preview.current?.scrollIntoView({ block: 'nearest' }));
  }

  return (
    <section ref={preview} className="overview-picture" aria-labelledby="overview-picture-heading" data-expanded={expanded}
      onKeyDown={event => {
        if (event.target instanceof Element && !event.target.closest('.overview-picture-summary')) onKeyDown(event);
      }}>
      <header>
        <h2 id="overview-picture-heading">
          <span>Học qua tranh</span>
          <button type="button" className="overview-picture-summary" data-testid="home-picture-expand"
            aria-expanded={expanded} aria-controls="overview-picture-body overview-picture-tools overview-picture-all"
            onClick={togglePreview}>
            {!expanded && <ProgressiveImage src={card.image} alt="" width="60" height="44" />}
            Học qua tranh
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        </h2>
        <Link id="overview-picture-all" to="/?tranh=thu-vien" data-testid="home-picture-library">Xem {total} tranh <ArrowRight size={16}/></Link>
      </header>
      <div id="overview-picture-body" className="overview-postcard" {...swipe}>
        <Link to={path} data-testid="home-picture-link" aria-label={'Mở thẻ tranh ' + card.word}>
          <ProgressiveImage src={card.image} alt={card.alt} width="800" height="500" />
        </Link>
        <div aria-live="polite" aria-atomic="true">
          <div className="overview-reading">
            <span lang="zh-Hans" className="font-hanzi" data-testid="home-picture-word">{card.word}</span>
            <button type="button" onClick={() => speakChinese(card.word, undefined, card.pinyin)} aria-label={'Nghe phát âm ' + card.word}>
              <Volume2 size={18}/>
            </button>
          </div>
          <p lang="zh-Latn-pinyin">{card.pinyin}</p>
          <p data-testid="home-picture-meaning">{hidden ? '•••' : card.meaning}</p>
        </div>
      </div>
      <div id="overview-picture-tools" className="overview-picture-tools">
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
