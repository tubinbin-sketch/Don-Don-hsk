/**
 * A tiny pinyin keyboard: type "wennuan" or "wen nuan" and get 温暖. Words come
 * from the learner's deck and the built-in dictionary, single characters from
 * the pinyin index. Good enough for homework answers without an OS IME.
 */
import type { VocabSlide } from '../data/chineseData';
import { SMART_HANZI_DICTIONARY } from './chineseEngine';
import { getPinyinIndex, toneless } from './pronunciationScoring';

export interface PinyinCandidate {
  hanzi: string;
  pinyin: string;
}

const key = (pinyin: string) =>
  toneless(pinyin.replace(/[\s'’-]+/g, ''))
    .replace(/[^a-zv]/g, '');

export function suggestHanziFromPinyin(input: string, slides: VocabSlide[], limit = 8): PinyinCandidate[] {
  const q = key(input.toLowerCase().replace(/ü/g, 'v'));
  if (!q) return [];
  const out: (PinyinCandidate & { rank: number })[] = [];
  const seen = new Set<string>();
  const push = (hanzi: string, pinyin: string, rank: number) => {
    if (!hanzi || seen.has(hanzi)) return;
    seen.add(hanzi);
    out.push({ hanzi, pinyin, rank });
  };
  const words: PinyinCandidate[] = [
    ...slides.map((s) => ({ hanzi: s.hanzi, pinyin: s.pinyin })),
    ...Object.entries(SMART_HANZI_DICTIONARY).map(([hanzi, e]) => ({ hanzi, pinyin: e.pinyin })),
  ];
  for (const w of words) {
    const k = key(w.pinyin);
    if (k === q) push(w.hanzi, w.pinyin, 0);
    else if (k.startsWith(q) && q.length >= 2) push(w.hanzi, w.pinyin, 2);
  }
  for (const [char, readings] of getPinyinIndex()) {
    for (const r of readings) {
      const k = key(r);
      if (k === q) push(char, r, 1);
      else if (q.length >= 2 && k.startsWith(q)) push(char, r, 3);
    }
  }
  return out
    .sort((a, b) => a.rank - b.rank || a.hanzi.length - b.hanzi.length)
    .slice(0, limit)
    .map(({ hanzi, pinyin }) => ({ hanzi, pinyin }));
}
