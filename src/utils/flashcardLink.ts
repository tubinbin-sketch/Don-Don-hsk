import type { VocabSlide } from '../data/chineseData';
import { pinyinReadingKey } from './pinyinSyllables';

export function flashcardPath(hanzi?: string, pinyin?: string) {
  if (!hanzi) return '/flashcard';
  const params = new URLSearchParams({ tu: hanzi });
  if (pinyin) params.set('am', pinyin);
  return '/flashcard?' + params;
}

export function requestedFlashcard(params: URLSearchParams, slides: VocabSlide[]) {
  const word = params.get('tu');
  const reading = pinyinReadingKey(params.get('am') ?? '');
  return word && slides.find(slide => slide.hanzi === word &&
    (!reading || pinyinReadingKey(slide.pinyin) === reading));
}
