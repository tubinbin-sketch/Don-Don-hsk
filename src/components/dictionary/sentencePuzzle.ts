// Keep the looked-up word intact. Only use short, single-clause examples.
export function sentencePuzzle(text: string, word: string) {
  const answer = text.trim().replace(/[。！？!?]$/u, '');
  if (!word || !/^\p{Script=Han}{2,22}$/u.test(answer)) return null;
  const at = answer.indexOf(word);
  if (at < 0 || at !== answer.lastIndexOf(word)) return null;
  const chunks = [answer.slice(0, at), word, answer.slice(at + word.length)].filter(Boolean);
  if (chunks.length < 2) return null;
  const tiles = [...chunks.slice(1), chunks[0]];
  return tiles.join('') === answer ? null : { answer, tiles };
}
