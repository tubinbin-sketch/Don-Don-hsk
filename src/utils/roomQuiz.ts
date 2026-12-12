import { STARTER_DECK } from './starterDeck';

export function studyDay(timestamp = Date.now()) {
  return new Date(timestamp + 7 * 3600_000).toISOString().slice(0, 10);
}

// Each person in the same room gets the same six questions for that day.
export function buildRoomQuiz(seed: string) {
  let state = 17;
  for (const c of seed) state = Math.imul(state, 31) + c.charCodeAt(0);
  function shuffle<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const j = Math.floor((state / 2 ** 32) * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const deck = shuffle([...new Map(STARTER_DECK.map(word => [word.hanzi, word])).values()]);
  const meanings = [...new Set(deck.map(word => word.meaning))];
  return deck.slice(0, 6).map(word => ({
    word,
    choices: shuffle([word.meaning, ...shuffle(meanings.filter(m => m !== word.meaning)).slice(0, 3)]),
  }));
}

export type RoomResult = { uid: string; name: string; quizDay?: string; score?: number };

export function leaderboard(messages: RoomResult[], day: string) {
  const best = new Map<string, { name: string; uid: string; score: number }>();
  for (const { quizDay, uid, name, score } of messages) {
    if (quizDay !== day || typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 6) continue;
    if ((best.get(uid)?.score ?? -1) < score) best.set(uid, { name, uid, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}
