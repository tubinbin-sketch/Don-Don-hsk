import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { cancelChineseSpeech, getSpeechGeneration, speakChineseAsync } from '../../utils/speech';
import { sceneWord, sceneWords, type SceneWord } from './sceneWords';
import { Toy } from './Toy';

type LessonProps = {
  file: keyof typeof sceneWords;
  label: string;
  avatar?: number;
  decor?: number;
  souvenir?: number;
};

export function SceneLesson({ file, ...props }: LessonProps) {
  const tour: SceneWord[] = sceneWords[file];
  const [word, setWord] = useState(tour[0]);
  const [wave, setWave] = useState(0);
  const [ready, setReady] = useState(false);
  const [silent, setSilent] = useState(false);
  const generation = useRef<number | null>(null);
  const index = tour.indexOf(word);
  const { hanzi, pinyin, meaning } = sceneWord(word);

  useEffect(() => () => {
    if (generation.current === getSpeechGeneration()) cancelChineseSpeech();
  }, []);

  function listen(key: SceneWord) {
    if (!tour.includes(key)) return;
    setSilent(false);
    setWord(key);
    setWave(n => n + 1);
    void speakChineseAsync(sceneWord(key).hanzi, undefined, { onUnavailable: () => setSilent(true) });
    generation.current = getSpeechGeneration();
  }

  return <div className={'scene-lesson scene-' + file}>
    <Toy {...props} file={file} wave={wave} focusWord={wave ? word : undefined} interactive onReady={setReady} onPick={listen}/>
    <div className="scene-vocab" role="group" aria-label="Học từ trong cảnh">
      <button type="button" aria-label="Từ trước trong cảnh" onClick={() => listen(tour[(index + tour.length - 1) % tour.length])}>
        <ChevronLeft size={19} aria-hidden="true"/>
      </button>
      <button type="button" className="scene-listen" data-testid={'scene-listen-' + file}
        onClick={() => listen(word)}>
        <span className="sr-only">Nghe </span>
        <span className="scene-speaker"><Volume2 size={19} aria-hidden="true"/></span>
        <span className="scene-word-label" aria-live="polite" aria-atomic="true">
          <strong lang="zh-Hans" className="font-hanzi">{hanzi}</strong>
          <span><b lang="zh-Latn">{pinyin}</b>{meaning}</span>
        </span>
      </button>
      <button type="button" aria-label="Từ tiếp theo trong cảnh" onClick={() => listen(tour[(index + 1) % tour.length])}>
        <ChevronRight size={19} aria-hidden="true"/>
      </button>
    </div>
    <p className="scene-hint">{silent ? 'Chưa phát được âm thanh. Nhấn loa để thử lại.' :
      ready ? 'Chạm để nghe từ · Kéo để xoay' : 'Dùng mũi tên chọn từ · Nhấn loa để nghe'}</p>
  </div>;
}
