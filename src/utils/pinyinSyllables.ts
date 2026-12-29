export type ToneNumber = 1 | 2 | 3 | 4 | 5;

const TONE_MARKS: Record<string, ToneNumber> = {
  ā: 1, ē: 1, ī: 1, ō: 1, ū: 1, ǖ: 1,
  á: 2, é: 2, í: 2, ó: 2, ú: 2, ǘ: 2,
  ǎ: 3, ě: 3, ǐ: 3, ǒ: 3, ǔ: 3, ǚ: 3,
  à: 4, è: 4, ì: 4, ò: 4, ù: 4, ǜ: 4,
};

/** Tone of one pinyin syllable; unmarked syllables are the neutral tone (5). */
export function getPinyinTone(syllable: string): ToneNumber {
  for (const ch of syllable.normalize('NFC')) {
    const tone = TONE_MARKS[ch.toLowerCase()];
    if (tone) return tone;
  }
  const numbered = syllable.match(/([1-5])$/);
  return numbered ? (Number(numbered[1]) as ToneNumber) : 5;
}

const VOWEL = 'aeiouüvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
const SYLLABLE_RE = new RegExp(
  `(?:zh|ch|sh|[bpmfdtnlgkhjqxzcsrwy])?[${VOWEL}]+(?:ng(?![${VOWEL}])|n(?![${VOWEL}])|r(?![${VOWEL}]))?`,
  'gi'
);

const COMBINING_TONES = ['', '\u0304', '\u0301', '\u030c', '\u0300'];

/** Set one syllable's tone without stripping the diaeresis in ü. */
export function changeSyllableTone(syllable: string, tone: ToneNumber): string {
  const base = syllable.normalize('NFD')
    .replace(/[\u0304\u0301\u030c\u0300]/g, '')
    .replace(/[1-5]$/, '')
    .replace(/v|u:/g, 'ü').replace(/V|U:/g, 'Ü')
    .normalize('NFC');
  if (tone === 5) return base;
  // Mark a or e, the o of ou, or the last vowel (e.g. shuǐ and liú).
  return base.replace(/[ae]|o(?=u)|[iouü](?![aeiouü])/i, '$&' + COMBINING_TONES[tone]).normalize('NFC');
}

/** Split joined or spaced pinyin, retaining attached tone numbers as marks. */
export function splitPinyinSyllables(pinyin: string): string[] {
  const clean = (pinyin || '').replace(/([uU]):(?=[1-5](?!\d))/g, '$1\u0308').normalize('NFC');
  const out: string[] = [];
  // Consume the full digit run so years and counts cannot supply a tone.
  for (const [, token, digits] of clean.matchAll(/(\p{L}+)(\d*)/gu)) {
    const parts = token.match(SYLLABLE_RE);
    if (!parts || parts.join('').length !== token.length) {
      out.push(token);
    } else if (/^[1-5]$/.test(digits) && parts.length === 1 && getPinyinTone(token) === 5) {
      // Keep an explicit neutral tone distinct from a learner omitting the tone.
      const marked = changeSyllableTone(token, Number(digits) as ToneNumber);
      out.push(digits === '5' ? marked + '5' : marked);
    } else {
      out.push(...parts);
    }
  }
  return out;
}

/** Per-character pinyin when the syllable count matches the character count. */
export function alignPinyinToChars(pinyin: string, charCount: number): string[] | null {
  const syllables = splitPinyinSyllables(pinyin);
  return syllables.length === charCount ? syllables : null;
}

/** Repair the display spelling of imported dictionary readings without changing word IDs. */
export function dictionaryPinyin(input: string): string {
  if (!/[:˙]|[a-z][1-5]|a[īíǐìōóǒò]|o[ūúǔù]/i.test(input)) return input;
  return input
    .replace(/˙/g, '').replace(/([nl])u:/gi, '$1ü')
    .replace(/r5(?=$|\s)/g, 'r')
    // Some proper names carry the mark on the second vowel (Oū, Aò).
    .replace(/(^|\s)(a[īíǐìōóǒò]|o[ūúǔù])(?=$|\s)/gi, (_, gap: string, syllable: string) =>
      gap + changeSyllableTone(syllable, getPinyinTone(syllable)))
    // A few units are stored as joined numeric syllables, e.g. qian1wa3.
    .replace(/(^|\s)((?:[a-zü]+[1-5])+)(?=$|\s)/gi, (_, gap: string, token: string) =>
      gap + splitPinyinSyllables(token).map(part => part.replace(/5$/, '')).join(' '));
}

/** One reading across input styles. Keep tone and ü, unlike the broad search key. */
export function pinyinReadingKey(input: string): string {
  const spelling = input.normalize('NFC').toLowerCase().replace(/([nljqxy])(?:v|u:)/g, '$1ü');
  const marked = /[1-5]/.test(spelling) ? splitPinyinSyllables(spelling).join('') : spelling;
  return marked.replace(/[\s'’·˙,，:：-]|5/g, '')
    .replace(/([jqxy])([üǖǘǚǜ])/g, (_, initial: string, vowel: string) =>
      initial + 'uūúǔù'['üǖǘǚǜ'.indexOf(vowel)]);
}
