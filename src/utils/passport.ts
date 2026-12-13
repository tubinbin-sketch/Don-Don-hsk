import { studyDay } from './roomQuiz';
import { outfits, balance } from './journey';
import { readJourney, writeJourney } from './journeyStore';
export { outfits } from './journey';
export { journeyEvent as passportEvent } from './journeyStore';

interface Passport {
  coins: number;
  stamps: number[];
  owned: number[];
  outfit: number;
  lastReward: string;
}
export function readPassport() {
  const p = readJourney();
  return { ...p, coins: balance(p), lastReward: p.days.at(-1) || '' };
}
type Action = { kind: 'stamp' | 'dress'; index: number } | { kind: 'lesson' };

export function reward(p: Passport, action: Action, day: string): Passport {
  if (action.kind === 'lesson') {
    return p.lastReward === day ? p : { ...p, lastReward: day, coins: p.coins + 10 };
  }
  const i = action.index;
  if (!Number.isInteger(i) || i < 0) return p;
  if (action.kind === 'stamp') {
    return p.stamps.includes(i) || i >= 6 ? p : { ...p, stamps: [...p.stamps, i], coins: p.coins + 10 };
  }
  if (!outfits[i]) return p;
  if (p.owned.includes(i)) return { ...p, outfit: i };
  if (p.coins < outfits[i].price) return p;
  return { ...p, outfit: i, coins: p.coins - outfits[i].price, owned: [...p.owned, i] };
}
export function updatePassport(action: Action) {
  const before = readPassport();
  const today = studyDay();
  const after = reward(before, action, today);
  if (before === after) return before;
  const ok = writeJourney(action.kind === 'lesson' ? { days: [today] }
    : action.kind === 'stamp' ? { stamps: after.stamps }
    : { owned: after.owned, outfit: after.outfit, dressedAt: Date.now() });
  return ok ? readPassport() : null;
}
