import { useEffect, useMemo, useState } from 'react';
import type { StrokeData, VocabSlide } from '../data/chineseData';
import { fetchHanziWriterCharacter, getWritingCharacters } from '../utils/chineseEngine';

/** Lesson cards and the writing room must show the same characters and stroke order. */
export function useSlideCharacters(slide?: VocabSlide) {
  const { hanzi = '', characters, pinyin = '' } = slide ?? {};
  const [loaded, setLoaded] = useState<Record<string, StrokeData>>({});
  const source = useMemo(() => getWritingCharacters(hanzi, pinyin, characters),
    [hanzi, pinyin, characters]);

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
  }, [source]);

  return useMemo(() => source.map(character => {
    const data = loaded[character.char] ?? character;
    return character.pinyin && character.pinyin !== data.pinyin
      ? { ...data, pinyin: character.pinyin } : data;
  }), [source, loaded]);
}
