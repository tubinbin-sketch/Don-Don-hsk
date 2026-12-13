import { getStudentSrsStorageKey } from './hskStudyHelpers';
import { studyDay } from './roomQuiz';

export const outfits = [
  { name: 'Khăn đỏ', model: 'classiccoat', price: 0 },
  { name: 'Thủy thủ', model: 'sailor', price: 10 },
  { name: 'Nơ dâu', model: 'berrycoat', price: 20 },
  { name: 'Tốt nghiệp', model: 'scholar', price: 30 },
] as const;

interface Passport {
  coins: number;
  stamps: number[];
  owned: number[];
  outfit: number;
  lastReward: string;
}
const key = () => 'dondon.passport.v1.' + getStudentSrsStorageKey();
export const passportEvent = 'dondon-passport-change';
export function readPassport(): Passport {
  try {
    const p = JSON.parse(localStorage.getItem(key()) || 'null');
    if (p && Number.isSafeInteger(p.coins) && p.coins >= 0 && Array.isArray(p.stamps)
        && Array.isArray(p.owned) && Number.isInteger(p.outfit) && outfits[p.outfit] && p.owned.includes(p.outfit)) return p;
  } catch { /* Guest or storage unavailable */ }
  return { coins: 0, stamps: [], owned: [0], outfit: 0, lastReward: '' };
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
  const after = reward(before, action, studyDay());
  try {
    localStorage.setItem(key(), JSON.stringify(after));
    window.dispatchEvent(new Event(passportEvent));
    return after;
  } catch { return null; }
}
