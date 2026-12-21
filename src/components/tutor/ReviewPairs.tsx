import { useEffect, useState } from 'react';
import { Headphones, Square, Volume2 } from 'lucide-react';
import type { ReviewItem } from '../../utils/roundReview';
import { shortMeaning, type TutorWord } from '../../utils/tutorSession';
import { createPairPlayer, type Playback } from '../../utils/pairPlayer';
import './reviewPairs.css';

export function ReviewPairs({ items }: { items: ReviewItem[] }) {
  const [playing, setPlaying] = useState<Playback | null>(null);
  const [player] = useState(() => createPairPlayer(setPlaying));
  function stop() {
    player.stop();
    setPlaying(null);
  }
  useEffect(() => {
    const leave = () => { player.stop(); setPlaying(null); };
    const hide = () => { if (document.hidden) leave(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      player.stop();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, [player]);

  return <section className="review-pairs" aria-label="Nghe lại sau bài ôn">
    {items.map(({question: { word }, wrong, viaReading}, id) => {
      const current = playing?.id === id ? playing : null;
      const active = current && current.stage !== 'error' ? current : null;
      function tile(entry: TutorWord, label: string) {
        const spoken = active?.text === entry.hanzi && active.stage !== 'pause';
        const alone = spoken && !active.pair;
        return <button type="button" className="review-word" data-playing={spoken}
          aria-label={(alone ? 'Dừng' : 'Nghe') + ' ' + entry.hanzi + ' · ' + entry.pinyin + ' · ' + shortMeaning(entry) + ' · ' + label}
          onClick={() => alone ? stop() : void player.play(id, entry.hanzi)}>
          <span>{label}{alone ? <Square size={16}/> : <Volume2 size={16}/>}</span>
          <b lang="zh-Hans" className="font-hanzi">{entry.hanzi}</b>
          <span>{entry.pinyin}</span>
          <strong>{shortMeaning(entry)}</strong>
        </button>;
      }
      return <article key={word.hanzi}>
        {viaReading && <p className="tutor-note">Đã xem chữ · Chưa kiểm tra nghe</p>}
        <div className="review-words">
          {tile(word, wrong ? 'Đáp án' : 'Đọc đúng')}
          {wrong && tile(wrong, 'Bạn chọn')}
        </div>
        {wrong && <button type="button" className="review-compare"
          onClick={() => active?.pair ? stop() : void player.play(id, word.hanzi, wrong.hanzi)}>
          {active?.pair ? <><Square size={16}/> Dừng phát</> : <><Headphones size={17}/> Nghe lần lượt</>}
        </button>}
        {current?.stage === 'error' && <p role="alert">Chưa phát được “{current.text}”. Nhấn vào từ để thử lại.</p>}
      </article>;
    })}
  </section>;
}
