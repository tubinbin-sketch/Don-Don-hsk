export type SpeechPhrase = {
  text: string;
  /** Web Speech reports UTF-16 offsets. Map them back to the displayed sentence. */
  offsets: number[];
};

const han = /\p{Script=Han}/u;
const endOfSentence = /[。？！!?；;\n]/;
const softPause = /[，、：,:]/;
const closing = /[。？！!?；;”’」』）》]/;

/** Remove layout spaces inside Chinese words but retain Latin spacing, pauses and quotations. */
export function mandarinPhrases(source: string, rate: number): SpeechPhrase[] {
  const phrases: SpeechPhrase[] = [];
  // Keep long passages below the typical browser utterance limit. Prefer
  // complete sentences, then a clause break. Avoid splitting ordinary words.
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
    if (ch === '\r' || ch === '\n') {
      flush();
      continue;
    }
    if (/[ \t\u3000]/.test(ch)) {
      while (i < source.length && /[ \t\u3000]/.test(source[i])) i++;
      if (han.test(text.at(-1) ?? '') && han.test(source[i] ?? '')) continue;
      lastPause = text.length + 1;
    }
    text += ch;
    for (let n = 0; n < ch.length; n++) offsets.push(start + n);
    if (endOfSentence.test(ch)) {
      while (i < source.length && closing.test(source[i])) {
        text += source[i];
        offsets.push(i++);
      }
      flush();
    } else {
      if (softPause.test(ch)) lastPause = text.length;
      if (text.length >= limit && !closing.test(source[i] ?? '')) {
        if (lastPause >= limit / 3) flush(lastPause);
        else if (text.length >= 2 * limit) flush();
      }
    }
  }
  flush();
  return phrases;
}
