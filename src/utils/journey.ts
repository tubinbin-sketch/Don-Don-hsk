import { computeAchievements } from './achievements';

export const outfits = [
  { name: 'Khăn đỏ', model: 'classiccoat', price: 0 },
  { name: 'Thủy thủ', model: 'sailor', price: 10 },
  { name: 'Nơ dâu', model: 'berrycoat', price: 20 },
  { name: 'Tốt nghiệp', model: 'scholar', price: 30 },
] as const;

export type Plan = { level: number; focus: 'reading' | 'listening' | 'writing'; score: number; at: number };
export type Position = { id: string; hanzi: string; step: number; at: number };
export type Journey = {
  days: string[]; stamps: number[]; medals: string[]; owned: number[]; outfit: number;
  dressedAt: number; legacy: number; position: Position | null; plan: Plan | null;
  petDays: string[]; souvenir: number; decoratedAt: number;
};
const validMedals = computeAchievements({
  streakDays: 0, learnedWords: 0, reviewedToday: 0, dailyGoal: 10, questsDone: 0, questsTotal: 3,
}).map(m => m.id as string);

const integer = (v: unknown, max: number): v is number => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= max;
function union<T>(a: T[], b: T[]) { return [...new Set([...a, ...b])].sort(); }
const array = (v: unknown) => Array.isArray(v) ? v : [];
const dates = (v: unknown, now: number) => array(v).filter(s => typeof s === 'string' &&
  /^20\d\d-\d\d-\d\d$/.test(s) && Date.parse(s) <= now + 86400000 && new Date(s).toISOString().slice(0, 10) === s);
const clean = (v: unknown, n: number) => typeof v === 'string' && v.length <= n && v.trim().length > 0;

// Days and city stamps are unique earn events, never add two device balances.
// A finished word is a timestamped tombstone so a stale device cannot resurrect it.
export function mergeJourney(left: Partial<Journey> | null, input: Partial<Journey> | null, now = Date.now()): Journey {
  const a = left || {}, b = input || {};
  const time = (v: unknown) => integer(v, now + 60000) ? v : 0;
  const days = union(dates(a.days, now), dates(b.days, now)).slice(-3660);
  const stamps = union(array(a.stamps).filter(i => integer(i, 5)), array(b.stamps).filter(i => integer(i, 5)));
  const legacy = Math.max(integer(a.legacy, 3660) ? a.legacy : 0, integer(b.legacy, 3660) ? b.legacy : 0);
  const owned = [0];
  let budget = (days.length + stamps.length + legacy) * 10;
  for (const i of new Set([...array(a.owned), ...array(b.owned)])) {
    if (!integer(i, outfits.length - 1) || i === 0 || outfits[i].price > budget) continue;
    owned.push(i);
    budget -= outfits[i].price;
  }
  const selected = time(b.dressedAt) > time(a.dressedAt) ? b : a;
  const room = time(b.decoratedAt) > time(a.decoratedAt) ? b : a;
  const position = [a.position, b.position].filter((v): v is Position =>
    !!v && !!time(v.at) && integer(v.step, 5) && clean(v.id, 160) && clean(v.hanzi, 80))
    .sort((x, y) => y.at - x.at)[0];
  const plan = [a.plan, b.plan].filter((v): v is Plan => !!v && !!time(v.at) && integer(v.level, 6) && v.level >= 1 &&
    integer(v.score, 12) && ['reading','listening','writing'].includes(v.focus))
    .sort((x, y) => y.at - x.at)[0];
  return {
    days, stamps, owned, legacy,
    medals: union(array(a.medals).filter(m => validMedals.includes(m)), array(b.medals).filter(m => validMedals.includes(m))),
    outfit: selected.outfit != null && owned.includes(selected.outfit) ? selected.outfit : 0,
    dressedAt: time(selected.dressedAt), decoratedAt: time(room.decoratedAt),
    souvenir: room.souvenir != null && stamps.includes(room.souvenir) ? room.souvenir : -1,
    petDays: union(dates(a.petDays, now), dates(b.petDays, now)).filter(s => days.includes(s)),
    position: position ? { id: position.id, hanzi: position.hanzi, step: position.step, at: position.at } : null,
    plan: plan ? { level: plan.level, focus: plan.focus, score: plan.score, at: plan.at } : null,
  };
}

export function balance(p: Journey) {
  return (p.legacy + p.days.length + p.stamps.length) * 10 - p.owned.reduce((sum, i) => sum + outfits[i].price, 0);
}
