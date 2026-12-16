import { getPinyinSyllableArrayForHanzi } from './polyphonicTts';
import { lessonRecording } from './speech';

/** Keep the original context if an isolated glyph would sound different or has no clip. */
export function tonePlaybackText(phrase: string, glyph: string, reading: string) {
  if (!phrase || phrase === glyph) return glyph;
  if (!lessonRecording(glyph) && lessonRecording(phrase)) return phrase;
  const isolated = getPinyinSyllableArrayForHanzi(glyph)[0];
  return isolated && isolated.toLowerCase() === reading.normalize('NFC').toLowerCase() ? glyph : phrase;
}
