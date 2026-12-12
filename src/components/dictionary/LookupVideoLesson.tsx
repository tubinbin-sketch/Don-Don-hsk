import React, { useState } from 'react';
import type { VocabSlide } from '../../data/chineseData';
import { loadShadowLevel } from '../../utils/shadowing';
import type { PinyinDisplayFilter } from '../../utils/shadowingAdvancedEngine';
import { YouTubeOpenQuizHub } from '../video/YouTubeOpenQuizHub';

export default function LookupVideoLesson({ video, onTranslate, slides, onAddSlides, onLookup, onWrite }: {
  video: string;
  onTranslate: (line: string) => void;
  slides: VocabSlide[];
  onAddSlides: (slides: VocabSlide[]) => void;
  onLookup: (word: string) => void;
  onWrite: (word: string) => void;
}) {
  const [level] = useState(() => loadShadowLevel() || 1);
  const [filter, setFilter] = useState<PinyinDisplayFilter>('all');
  const [meaning, setMeaning] = useState(true);
  return (
    <div className="study-shell shadow-studio">
      <YouTubeOpenQuizHub embeddedLookup initialVideoUrlOrId={video} slides={slides}
        onTranslateCue={onTranslate}
        defaultHskLevel={level} pinyinFilter={filter} onChangePinyinFilter={setFilter}
        underlineMode="all" scriptMode="simplified" fontSizePx={24} showSandhiNotes
        showMeaning={meaning} onToggleMeaning={() => setMeaning(value => !value)}
        onAddSlides={onAddSlides} onPracticeWriting={onWrite} onLookupWordInDictionary={onLookup} />
    </div>
  );
}
