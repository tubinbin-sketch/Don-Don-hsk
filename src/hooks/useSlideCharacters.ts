import { useEffect, useMemo, useState } from 'react';
import type { StrokeData, VocabSlide } from '../data/chineseData';
import { fetchHanziWriterCharacter, getWritingCharacters } from '../utils/chineseEngine';

/** Lesson cards, dictionary and writing room share the same stroke data and contextual reading. */
export function useSlideCharacters(slide?: VocabSlide) {
  const { hanzi = '', characters, pinyin = '' } = slide ?? {};
  const [loaded, setLoaded] = useState<Record<string, StrokeData>>({});
  const [attempt, setAttempt] = useState(0);
  const source = useMemo(() => getWritingCharacters(hanzi, pinyin, characters), [hanzi, pinyin, characters]);

  useEffect(() => {
    let cancelled = false;
    source.forEach(({ char, pinyin, radical }) => {
      fetchHanziWriterCharacter(char, pinyin, radical).then(data => {
        if (!cancelled) {
          setLoaded(previous => previous[char] === data ? previous : { ...previous, [char]: data });
        }
      });
    });
    return () => { cancelled = true; };
  }, [source, attempt]);

  const hydrated = useMemo(() => source.map(character => {
    const data = loaded[character.char] ?? character;
    return character.pinyin && character.pinyin !== data.pinyin
      ? { ...data, pinyin: character.pinyin } : data;
  }), [source, loaded]);

  return {
    characters: hydrated,
    strokeRequest: {
      pending: (char: string) => !loaded[char],
      retry: (char: string) => {
        setLoaded(previous => {
          const next = { ...previous };
          delete next[char];
          return next;
        });
        setAttempt(n => n + 1);
      },
    },
  };
}
