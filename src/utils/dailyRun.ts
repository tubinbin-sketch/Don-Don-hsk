import type { VocabSlide } from '../data/chineseData';
import type { SoundKey } from './soundReview';
import type { SrsWordRecord } from './hskStudyHelpers';
import { learnerKey, progressKeys } from './learnerStorage';
import { getLocalDayKey } from './storageService';
import { readTutorProgress } from './tutorProgress';
import { makeSession } from './tutorSession';
import { soundId, soundReview } from './soundReview';
import { isKnownSound, soundPairs, toneModels } from '../components/arena/soundPairs';
import { shuffle } from './pictureQuiz';

export const dailyStages = [
  { title: 'Luyện âm', minutes: 3 },
  { title: 'Ôn từ', minutes: 4 },
  { title: 'Viết chữ', minutes: 3 },
  { title: 'Hội thoại', minutes: 3 },
  { title: 'Kiểm tra lại', minutes: 2 },
] as const;

export type DailyResult = 'hit' | 'miss' | 'practice' | 'skip';
export type DailyRun = {
  day: string;
  level: number;
  sounds: SoundKey[];
  ids: string[];
  scene: number;
  results: DailyResult[];
};
export type Activity =
  | { type: 'sound'; sound: SoundKey }
  | { type: 'word'; id: string }
  | { type: 'write'; id: string }
  | { type: 'speak' };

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
  return { day, level, sounds, ids, scene: Math.floor(Date.parse(day) / 86400000) % 4, results: [] };
}

export function runActivities(run: DailyRun) {
  const sounds: Activity[] = run.sounds.map(sound => ({ type: 'sound', sound }));
  const words: Activity[] = run.ids.map(id => ({ type: 'word', id }));
  const practice = [...sounds, ...words];
  const missed = practice.filter((_, i) => run.results[i] === 'miss');
  const writingId = run.ids.find((_, i) => run.results[sounds.length + i] === 'miss') ?? run.ids[0];
  const attempted = practice.filter((_, i) => run.results[i] === 'hit');
  // Ask missed items first. Fill from the end of the word round, then one
  // listening item. Never ask a skipped prompt again in this session.
  const retest = [...new Set([...missed, ...attempted.filter(x => x.type === 'word').reverse().slice(0, 1),
    ...attempted.filter(x => x.type === 'sound'), ...attempted])].slice(0, 3);
  const stages: Activity[][] = [sounds, words, [{ type: 'write', id: writingId }], [{ type: 'speak' }], retest];
  let offset = 0;
  for (const [index, tasks] of stages.entries()) {
    const cursor = run.results.length - offset;
    if (cursor < tasks.length) return { index, cursor, count: tasks.length, task: tasks[cursor] };
    offset += tasks.length;
  }
  return { index: stages.length, cursor: 0, count: 0, task: null };
}

export function restoreRun(raw: string | null, slides: VocabSlide[], day: string): DailyRun | null {
  if (!raw || raw.length > 8192) return null;
  try {
    const value = JSON.parse(raw) as DailyRun;
    if (value.day !== day || !Number.isInteger(value.level) || value.level < 1 || value.level > 6 ||
        !Number.isInteger(value.scene) || value.scene < 0 || value.scene > 3 ||
        !Array.isArray(value.ids) || !value.ids.length || value.ids.length > 4 ||
        new Set(value.ids).size !== value.ids.length || !value.ids.every(id => slides.some(s => s.id === id)) ||
        !Array.isArray(value.sounds) || value.sounds.length !== 3 ||
        !value.sounds.every(s => s && isKnownSound(s)) ||
        new Set(value.sounds.map(soundId)).size !== value.sounds.length ||
        !Array.isArray(value.results) || value.results.length > 12 ||
        !value.results.every(r => ['skip','hit','miss','practice'].includes(r))) return null;
    const validated: DailyRun = { day, level: value.level, scene: value.scene, ids: value.ids,
      sounds: value.sounds.map(({ word, kind }) => ({ word, kind })), results: [] };
    for (const answer of value.results) {
      const { task } = runActivities(validated);
      if (!task) return null;
      const graded = task.type === 'word' || task.type === 'sound';
      if (answer !== 'skip' && (answer === 'practice') === graded) return null;
      validated.results.push(answer);
    }
    return validated;
  } catch { return null; }
}

export const dailyRunKey = () => learnerKey(progressKeys.session);
export function readRun(slides: VocabSlide[], day = getLocalDayKey()) {
  try { return restoreRun(localStorage.getItem(dailyRunKey()), slides, day); }
  catch { return null; }
}
export function saveRun(key: string, run: DailyRun) {
  if (key !== dailyRunKey() || run.day !== getLocalDayKey()) return false;
  try { localStorage.setItem(key, JSON.stringify(run)); return true; }
  catch { return false; }
}
