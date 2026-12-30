import type { VocabSlide } from '../data/chineseData';
import { parseRun, mergeRun, type DailyRun } from './dailySessionState';
export { runActivities, sessionReview } from './dailySessionState';
export type { Activity, DailyResult, DailyRun } from './dailySessionState';
import type { SoundKey } from './soundReview';
import type { SrsWordRecord } from './hskStudyHelpers';
import { learnerKey, progressKeys } from './learnerStorage';
import { getLocalDayKey } from './storageService';
import { applyTutorProgress, readTutorProgress, tutorKey } from './tutorProgress';
import { makeSession } from './tutorSession';
import { soundId, soundReview } from './soundReview';
import { isKnownSound, soundPairs, toneModels } from '../components/arena/soundPairs';
import { shuffle } from './pictureQuiz';
import { dialogueScenes } from '../components/home/dialogueScenes';

export const dailyStages = [
  { title: 'Luyện âm', minutes: 3 },
  { title: 'Ôn từ', minutes: 4 },
  { title: 'Viết chữ', minutes: 3 },
  { title: 'Hội thoại', minutes: 3 },
  { title: 'Kiểm tra lại', minutes: 2 },
] as const;

export function beginDailyRun(slides: VocabSlide[], records: Record<string, SrsWordRecord>, level: number, now = Date.now()): DailyRun {
  const history = readTutorProgress();
  const day = getLocalDayKey(now);
  const { due, tomorrow } = soundReview(history.sounds, day);
  const tones = shuffle(toneModels.filter(t => level > 1 || !t.reading.includes(' ') && [...t.hanzi].length === 1));
  const pairs = shuffle(soundPairs).map(pair => shuffle(pair.models)[0]);
  const ordered: SoundKey[] = [
    ...due.map(row => row.target), ...tomorrow.map(row => row.target),
    { kind: 'tone', word: tones[0].hanzi }, { kind: 'pair', word: pairs[0].hanzi },
    { kind: 'tone', word: tones[1].hanzi },
  ];
  const sounds: SoundKey[] = [];
  for (const key of ordered) {
    if (isKnownSound(key) && !sounds.some(s => soundId(s) === soundId(key))) sounds.push(key);
    if (sounds.length === 3) break;
  }
  const session = makeSession(slides, records, history.answers, level, 'vocabulary', Math.random, now);
  const ids = session.flatMap(row => row.word.id ? [row.word.id] : []).slice(0, 4);
  // A one-word deck still supports recall, handwriting and a self-check.
  if (!ids.length && slides[0]) ids.push(slides[0].id);
  const previous = history.session;
  const round = previous?.day === day ? Math.min(99999, (previous.round ?? 1) + 1) : 1;
  return { day, level, sounds, ids, round, cards: cardStamps(ids, slides), scene: Math.floor(Date.parse(day) / 86400000) % dialogueScenes.length, results: [] };
}

// Teachers may reuse a slide id for a different term. Compare the card locally
// without putting its definition, examples or notes in the sync payload.
function cardStamp(word: VocabSlide) {
  let value = 0;
  const text = [word.hanzi, word.pinyin, word.meaning].join('\n').normalize('NFC');
  for (let i = 0; i < text.length; i++) value = (Math.imul(value, 31) + text.charCodeAt(i)) >>> 0;
  return value.toString(36);
}

function cardStamps(ids: string[], slides: VocabSlide[]) {
  return ids.map(id => {
    const word = slides.find(x => x.id === id);
    return word ? cardStamp(word) : '';
  });
}

export function matchesDeck(run: DailyRun, slides: VocabSlide[], day = run.day) {
  if (run.day !== day || !run.ids.length) return false;
  const cards = cardStamps(run.ids, slides);
  return cards.every((card, index) => !!card && (!run.cards || run.cards[index] === card));
}

export function restoreRun(raw: string | null, slides: VocabSlide[], day: string): DailyRun | null {
  if (!raw || raw.length > 8192) return null;
  try {
    const value = parseRun(JSON.parse(raw));
    return value && matchesDeck(value, slides, day) ? value : null;
  } catch { return null; }
}

export const dailyRunKey = () => learnerKey(progressKeys.session);
export function readRun(slides: VocabSlide[], day = getLocalDayKey()) {
  try {
    const key = dailyRunKey();
    if (key !== progressKeys.session) {
      const { session, clearedAt } = readTutorProgress();
      if (session) return matchesDeck(session, slides, day) ? session : null;
      if (clearedAt) return null;
    }
    // Guests and older versions store only a device checkpoint.
    return restoreRun(localStorage.getItem(key), slides, day);
  } catch { return null; }
}

export function saveRun(key: string, run: DailyRun, slides?: VocabSlide[]) {
  const now = Date.now();
  if (key !== dailyRunKey() || run.day !== getLocalDayKey(now) || (slides && !matchesDeck(run, slides))) return false;
  try {
    const guest = key === progressKeys.session;
    const fromDevice = localStorage.getItem(key);
    const until = new Date(now);
    until.setHours(24, 0, 0, 0);
    const next = parseRun({ ...run, round: run.round ?? 1,
      cards: run.cards ?? (slides && cardStamps(run.ids, slides)),
      updatedAt: now, expiresAt: until.getTime(),
    });
    if (!next) return false;
    if (guest) {
      const current = slides && restoreRun(fromDevice, slides, run.day);
      const chosen = mergeRun(current ?? undefined, next);
      if (chosen !== current) localStorage.setItem(key, JSON.stringify(chosen));
      return JSON.stringify(chosen) === JSON.stringify(next);
    }
    if (!next.cards || (!next.results.length && next.round === 1)) return false;
    // Merge independently corrected items even when another tab just saved one.
    if (!applyTutorProgress(tutorKey(), { session: next })) return false;
    const stored = readTutorProgress().session;
    if (!stored || JSON.stringify(stored) !== JSON.stringify(next)) return false;
    if (fromDevice) localStorage.removeItem(key);
    return true;
  } catch { return false; }
}
