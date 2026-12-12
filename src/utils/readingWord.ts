import type { DictEntry } from './dictionarySearch';

const segments = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

/** Use the word containing the tapped character, even when it is the last one.
 * Indexes in the reader are code points, whereas Intl.Segmenter uses UTF-16. */
export function readingSpan(line: string, index: number) {
  const chars = Array.from(line);
  const offset = chars.slice(0, index).join('').length;
  const part = segments?.segment(line).containing(offset);
  if (part?.isWordLike && /^\p{Script=Han}+$/u.test(part.segment)) {
    return { word: part.segment, start: Array.from(line.slice(0, part.index)).length };
  }
  return { word: chars[index], start: index };
}

export function readingMeaning(entry: Pick<DictEntry, 'meaning'>) {
  // Classifier markup belongs in the full dictionary, not on the flashcard.
  return entry.meaning.split(/(?:[;；]\s*|\(\s*)LT:/i)[0].trim() || entry.meaning;
}
