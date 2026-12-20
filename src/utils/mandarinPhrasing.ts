export type SpeechPhrase = {
  text: string;
  /** Web Speech reports UTF-16 offsets. Map them back to the displayed sentence. */
  offsets: number[];
};

// Include spacing often copied from subtitles and PDFs. Do not join lines.
const space = /[\t\p{Zs}\u200b\ufeff]/u;
const han = /\p{Script=Han}/u;
const endOfSentence = /[。？！!?；;]/;
const softPause = /[，、：,:]/;
const closing = /[。？！!?；;”’」』）》]/;

export function isLayoutGap(value: string) {
  return /^[\t\p{Zs}\u200b\ufeff]*$/u.test(value);
}

export function joinHanzi(text: string) {
  return text.replace(/(\p{Script=Han})[\t\p{Zs}\u200b\ufeff]+(?=\p{Script=Han})/gu, '$1');
}

export function isNumberSeparator(before: string, ch: string, after: string) {
  return /[.,:：]/.test(ch) && /[0-9０-９]/.test(before) && /[0-9０-９]/.test(after);
}

let words: Intl.Segmenter | undefined;
// Only used on long runs without punctuation. Keep enough text on both
// sides of the proposed break for the segmenter to recognize a compound.
function wordBreak(text: string, target: number) {
  if (typeof Intl.Segmenter !== 'function') return text.length;
  words ??= new Intl.Segmenter('zh-CN', { granularity: 'word' });
  return words.segment(text).containing?.(target)?.index || text.length;
}

/** Remove layout spaces inside Chinese words but retain Latin spacing, pauses and quotations. */
export function mandarinPhrases(source: string, rate: number, { keepTogether = false } = {}): SpeechPhrase[] {
  const phrases: SpeechPhrase[] = [];
  const limit = Math.max(26, Math.round(48 * Math.min(1, rate)));
  let text = '';
  let offsets: number[] = [];
  let lastPause = 0;
  function flush(end = text.length) {
    const part = text.slice(0, end);
    const start = part.length - part.trimStart().length;
    const value = part.trim();
    if (value) phrases.push({ text: value, offsets: offsets.slice(start, start + value.length) });
    text = text.slice(end);
    offsets = offsets.slice(end);
    lastPause = 0;
  }
  for (let i = 0; i < source.length;) {
    const start = i;
    const ch = String.fromCodePoint(source.codePointAt(i)!);
    i += ch.length;
    if (!keepTogether && (ch === '\r' || ch === '\n')) {
      flush();
      continue;
    }
    if (space.test(ch)) {
      while (i < source.length && space.test(source[i])) i++;
      const next = String.fromCodePoint(source.codePointAt(i) ?? 0);
      if (/\p{Script=Han}$/u.test(text) && (han.test(next) || closing.test(next) || softPause.test(next))) continue;
      // Do not leave the number of a course name (HSK 3.0) on its own.
      if (!/[A-Za-z]$/.test(text) || !/\d/.test(next)) lastPause = text.length + 1;
    }
    text += ch;
    for (let n = 0; n < ch.length; n++) offsets.push(start + n);
    if (keepTogether) continue;
    const period = ch === '.' && han.test(source[start - 1]) && source[i] !== '.';
    if (endOfSentence.test(ch) || period) {
      while (i < source.length && closing.test(source[i])) {
        text += source[i];
        offsets.push(i++);
      }
      flush();
    } else {
      // A colon in 8:30 or a comma in 12,000 is part of a number.
      if (softPause.test(ch) && !isNumberSeparator(source[start - 1], ch, source[i])) lastPause = text.length;
      if (text.length >= limit && !closing.test(source[i] ?? '')) {
        if (lastPause >= limit / 3) flush(lastPause);
        else if (text.length >= 2 * limit) flush(wordBreak(text, limit));
      }
    }
  }
  flush();
  return phrases;
}
