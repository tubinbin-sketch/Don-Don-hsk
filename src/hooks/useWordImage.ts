import { useEffect, useState } from 'react';
import { fetchWordImage, peekWordImage, type WordImage } from '../utils/wordImages';

/** Pass an empty word for curated cards. Never show the previous entry's photo. */
export function useWordImage(word: string): WordImage | null {
  const [result, setResult] = useState(() => ({
    word, image: word ? peekWordImage(word) : null,
  }));

  useEffect(() => {
    if (!word) return;
    let active = true;
    void fetchWordImage(word).then(image => {
      if (active) setResult({ word, image });
    });
    return () => { active = false; };
  }, [word]);

  if (!word) return null;
  return result.word === word ? result.image : peekWordImage(word);
}
