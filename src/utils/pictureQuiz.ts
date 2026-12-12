import type { PictureWord } from '../data/pictureWords';

export function shuffle<T>(values: readonly T[]) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Fresh questions per round, with a single correct answer and no repeated prompt. */
export function pictureRound(cards: PictureWord[], retry?: PictureWord[]) {
  return shuffle(retry ?? cards).slice(0, 5).map(answer => ({
    answer,
    choices: shuffle([answer, ...shuffle(cards.filter(c => c !== answer)).slice(0, 3)]),
  }));
}
