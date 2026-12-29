import type { VocabSlide } from '../../data/chineseData';
import {
  explicitPinyinReading, hasHanzi, normalizePinyinQuery, pinyinReadingKey, stripDiacritics, type DictEntry, type DictSearchHit,
} from '../../utils/dictionarySearch';
import { getCanonicalHanzi } from '../../utils/unifiedVocab';

const plain = (value: string) => stripDiacritics(value).trim().replace(/\s+/g, ' ');
const pinyin = (value: string) => normalizePinyinQuery(value).replace(/\s+/g, '');

// Index the current deck once, only when a word is requested. Never persist
// course content or retain another learner's index after replacing the deck.
export function lessonLookup(slides: VocabSlide[]) {
  type Match = { slide: VocabSlide; matchedOn: DictSearchHit['matchedOn'] };
  const keys = new Map<string, Match[]>();
  function add(key: string, slide: VocabSlide, matchedOn: Match['matchedOn']) {
    if (!key) return;
    const list = keys.get(key);
    if (list) list.push({ slide, matchedOn });
    else keys.set(key, [{ slide, matchedOn }]);
  }
  function build() {
    for (const slide of slides) {
      const word = getCanonicalHanzi(slide.hanzi);
      if (!word) continue;
      add(word, slide, 'hanzi');
      add(pinyin(slide.pinyin), slide, 'pinyin');
      add(plain(slide.hanViet), slide, 'hanViet');
      const meaning = plain(slide.meaning);
      for (const sense of new Set([meaning, ...meaning.split(/[;,/；]/).map(s => s.trim())])) {
        add(sense, slide, 'meaning');
      }
    }
  }

  return (term: string): DictSearchHit[] => {
    const han = hasHanzi(term);
    const text = plain(term);
    const reading = explicitPinyinReading(term);
    if (!text || (!han && text.length < 2)) return [];
    if (!keys.size) build();
    const matches = han ? (keys.get(getCanonicalHanzi(term)) ?? []).filter(m => m.matchedOn === 'hanzi')
      : [...(keys.get(pinyin(term)) ?? []).filter(m => m.matchedOn === 'pinyin'),
         ...(keys.get(text) ?? []).filter(m => m.matchedOn === 'hanViet' || m.matchedOn === 'meaning')];
    const seen = new Set<string>();
    const hits: DictSearchHit[] = [];
    for (const { slide, matchedOn } of matches) {
      // A preview stays first after the dictionary loads. Don't pin the wrong tone.
      if (reading && pinyinReadingKey(slide.pinyin || '') !== reading &&
          (matchedOn === 'pinyin' || pinyin(slide.pinyin || '') === pinyin(term))) continue;
      const hanzi = getCanonicalHanzi(slide.hanzi);
      if (seen.has(hanzi)) continue;
      seen.add(hanzi);
      hits.push({
        matchedOn, score: { hanzi: 15000, pinyin: 13000, hanViet: 12500, meaning: 12000 }[matchedOn],
        entry: { hanzi, source: 'lesson', pinyin: slide.pinyin || '', meaning: slide.meaning || '',
          hanViet: slide.hanViet || '', level: Number(slide.hskLevel?.match(/\d/)?.[0] ?? 0),
          pos: slide.partOfSpeech ? [slide.partOfSpeech] : [], radical: '', frequency: 0, traditional: '' },
      });
      if (hits.length === 40) break;
    }
    return hits;
  };
}

export function sameReading(a: DictEntry, b: DictEntry) {
  return a.hanzi === b.hanzi && pinyinReadingKey(a.pinyin) === pinyinReadingKey(b.pinyin);
}

// Keep the visible choices in place. Supplement a lesson with richer metadata
// only for the same reading, never from a different sense of a polyphone.
export function mergePreview(preview: DictSearchHit[], found: DictSearchHit[]) {
  if (!preview.length) return found;
  const rest = found.slice();
  const first = preview.map(hit => {
    const index = rest.findIndex(row => sameReading(row.entry, hit.entry));
    if (index < 0) return hit;
    const [full] = rest.splice(index, 1);
    if (hit.entry.source !== 'lesson') return full;
    const e = hit.entry;
    return { ...hit, entry: { ...full.entry, source: e.source, pinyin: e.pinyin,
      level: e.level || full.entry.level, hanViet: e.hanViet || full.entry.hanViet,
      meaning: e.meaning || full.entry.meaning,
      meaningsVi: e.meaning ? [e.meaning, ...(full.entry.meaningsVi ?? []).filter(s => s !== e.meaning)] : full.entry.meaningsVi } };
  });
  return [...first, ...rest];
}
