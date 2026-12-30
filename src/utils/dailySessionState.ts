import { isKnownSound } from '../components/arena/soundPairs';
import { dialogueScenes } from '../components/home/dialogueScenes';
import type { SoundKey } from './soundReview';

export type DailyResult = 'hit' | 'miss' | 'practice' | 'skip';
export type DailyRun = {
  day: string;
  level: number;
  sounds: SoundKey[];
  ids: string[];
  scene: number;
  /** Advancing the conversation cannot undo a deliberate change of scene. */
  sceneVersion?: number;
  results: DailyResult[];
  /** One outcome per sample dialogue turn. Never store chat text or recordings. */
  turns?: ('hit' | 'miss')[];
  /** Initial exercise indexes corrected after the scored round. */
  fixed?: number[];
  round?: number;
  cards?: string[];
  updatedAt?: number;
  expiresAt?: number;
};
export type Activity =
  | { type: 'sound'; sound: SoundKey }
  | { type: 'word'; id: string }
  | { type: 'write'; id: string }
  | { type: 'speak' };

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

export type ReviewItem = {
  index: number;
  task: Extract<Activity, { type: 'sound' | 'word' }>;
  reverse: boolean;
  resolved: boolean;
};

/** Sound and meaning are different skills even when the same Hanzi appears twice. */
export function sessionReview(run: DailyRun) {
  const missed = new Map<number, ReviewItem>();
  let correct = 0, incorrect = 0, skipped = 0;
  run.results.forEach((outcome, i) => {
    if (outcome === 'skip') { skipped++; return; }
    if (outcome === 'practice') return;
    const step = runActivities({ ...run, results: run.results.slice(0, i) });
    const task = step.task;
    if (!task || (task.type !== 'word' && task.type !== 'sound')) return;
    const index = task.type === 'sound'
      ? run.sounds.findIndex(s => s.kind === task.sound.kind && s.word === task.sound.word)
      : run.sounds.length + run.ids.indexOf(task.id);
    if (outcome === 'hit') {
      correct++;
      const previous = missed.get(index);
      if (previous) previous.resolved = true;
    } else {
      incorrect++;
      missed.set(index, { index, task, reverse: step.index === 4, resolved: !!run.fixed?.includes(index) });
    }
  });
  const items = [...missed.values()];
  const pending = items.filter(item => !item.resolved);
  return { correct, incorrect, skipped, items, pending, total: correct + incorrect };
}

const bounded = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;

export function parseRun(raw: unknown): DailyRun | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = raw as DailyRun;
  if (typeof v.day !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v.day) ||
    !Number.isFinite(Date.parse(v.day)) || new Date(v.day).toISOString().slice(0, 10) !== v.day ||
    !bounded(v.level, 1, 6) || !bounded(v.scene, 0, dialogueScenes.length - 1) ||
    !Array.isArray(v.ids) || !bounded(v.ids.length, 1, 4) || new Set(v.ids).size !== v.ids.length ||
    !v.ids.every(id => typeof id === 'string' && !!id.trim() && id.length <= 160 && !/[\u0000-\u001f]/.test(id)) ||
    !Array.isArray(v.sounds) || v.sounds.length !== 3 || !v.sounds.every(s => s && isKnownSound(s)) ||
    new Set(v.sounds.map(s => s.kind + ':' + s.word)).size !== 3 ||
    !Array.isArray(v.results) || v.results.length > 12) return null;
  const run: DailyRun = {
    day: v.day, level: v.level, sounds: v.sounds.map(({ word, kind }) => ({ word, kind })),
    ids: v.ids.slice(), scene: v.scene, results: [],
  };
  for (const result of v.results) {
    const { task } = runActivities(run);
    if (!task || !['hit', 'miss', 'practice', 'skip'].includes(result)) return null;
    const graded = task.type === 'sound' || task.type === 'word';
    if (result !== 'skip' && (result === 'practice') === graded) return null;
    run.results.push(result);
  }
  if (v.turns !== undefined) {
    if (!Array.isArray(v.turns) || v.turns.length > 2 ||
        !v.turns.every(x => x === 'hit' || x === 'miss') || run.results.length < 3 + run.ids.length + 1) return null;
    if (v.turns.length) run.turns = v.turns.slice();
  }
  if (v.sceneVersion !== undefined) {
    if (!bounded(v.sceneVersion, 1, 99999) || run.results.length < run.sounds.length + run.ids.length + 1) return null;
    run.sceneVersion = v.sceneVersion;
  }
  if (v.fixed !== undefined) {
    if (!Array.isArray(v.fixed) || v.fixed.length > 7 || runActivities(run).task) return null;
    const allowed = sessionReview(run).pending.map(item => item.index);
    if (!v.fixed.every(n => allowed.includes(n))) return null;
    if (v.fixed.length) run.fixed = [...new Set(v.fixed)].sort((a, b) => a - b);
  }
  if (v.round !== undefined) {
    if (!bounded(v.round, 1, 99999)) return null;
    run.round = v.round;
  }
  if (v.cards !== undefined) {
    if (!Array.isArray(v.cards) || v.cards.length !== run.ids.length ||
        !v.cards.every(s => typeof s === 'string' && /^[0-9a-z]{1,7}$/.test(s))) return null;
    run.cards = v.cards.slice();
  }
  if (v.updatedAt !== undefined || v.expiresAt !== undefined) {
    const day = Date.parse(v.day);
    const hour = 3600000;
    // Local midnight can be UTC−12 … UTC+14. Keep a strict one-day window.
    if (!bounded(v.expiresAt, day + 10 * hour, day + 36 * hour) ||
        !bounded(v.updatedAt, v.expiresAt - 25 * hour, v.expiresAt - 1)) return null;
    run.updatedAt = v.updatedAt;
    run.expiresAt = v.expiresAt;
  }
  return run;
}

/** Only the signed-in learner's current dated exercise, never a draft from a guest. */
export function currentSession(input: unknown, now: number): DailyRun | undefined {
  const run = parseRun(input);
  if (!run?.expiresAt || !run.updatedAt || !run.cards || !run.round || run.expiresAt <= now ||
      run.updatedAt > now + 60000 || (run.round === 1 && !run.results.length)) return;
  return run;
}

export function mergeRun(a?: DailyRun, b?: DailyRun): DailyRun | undefined {
  if (!a || !b) return a ?? b;
  // Finishing an old request never undoes a restart or un-answers a question.
  // Never splice answer sequences: the last three questions depend on earlier answers.
  const order = a.day.localeCompare(b.day) || (a.round ?? 1) - (b.round ?? 1) ||
    a.results.length - b.results.length || (a.sceneVersion ?? 0) - (b.sceneVersion ?? 0) ||
    (a.turns?.length ?? 0) - (b.turns?.length ?? 0) || (a.updatedAt ?? 0) - (b.updatedAt ?? 0) ||
    (JSON.stringify(a) > JSON.stringify(b) ? 1 : -1);
  const newer = order > 0 ? a : b;
  if (!a.fixed?.length && !b.fixed?.length) return newer;
  const identity = (run: DailyRun) => JSON.stringify([run.day, run.round, run.level, run.ids, run.cards, run.sounds, run.results]);
  if (identity(a) !== identity(b)) return newer;
  return { ...newer, fixed: [...new Set([...(a.fixed ?? []), ...(b.fixed ?? [])])].sort((x, y) => x - y) };
}
