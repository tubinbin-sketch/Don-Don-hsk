import { contextReading } from './readingContexts';
import { currentSession, mergeRun, type DailyRun } from './dailySessionState';
import type { HskLevel, HskSkill } from './hskExam';

export type DrillMode = 'meaning' | 'character' | 'listen';
export type Recall = { word: string; reading?: string; mode: DrillMode; missed: boolean; at: number };
export type SoundAttempt = { kind: 'tone' | 'pair'; word: string; missed: boolean; at: number };
export type ExamGoal = { level: number; date: string; at: number };
export type ExamSummary = {
  id: string; level: HskLevel; score: number; max: number; pass: number;
  skills: { skill: HskSkill; correct: number; total: number }[]; at: number;
};
export type TutorProgress = {
  answers: Recall[]; exams: ExamSummary[]; clearedAt?: number; selected?: { level: number; at: number };
  sounds?: SoundAttempt[];
  examGoal?: ExamGoal;
  session?: DailyRun;
};

export function validExamDate(text: unknown): text is string {
  if (typeof text !== 'string' || !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text;
}
const numberIn = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;

export function parseTutorProgress(raw: string | null, now = Date.now()): TutorProgress {
  const empty = { answers: [], exams: [] };
  if (!raw || raw.length > 60000) return empty;
  try {
    const value = JSON.parse(raw);
    const time = (v: unknown) => numberIn(v, 1, now + 60000);
    const answers = Array.isArray(value.answers) ? value.answers.filter((a: Recall) =>
      a && typeof a.word === 'string' && /^\p{Script=Han}{1,16}$/u.test(a.word) &&
      ['meaning', 'character', 'listen'].includes(a.mode) && typeof a.missed === 'boolean' && time(a.at)
    ).slice(-100).map(({word, reading, mode, missed, at}: Recall) => {
      const key = contextReading(word, reading);
      return { word, ...(key ? { reading: key } : {}), mode, missed, at };
    }) : [];
    const exams = Array.isArray(value.exams) ? value.exams.filter((x: ExamSummary) =>
      x && typeof x.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(x.id) &&
      numberIn(x.level, 1, 6) && numberIn(x.max, 1, 1000) && numberIn(x.score, 0, x.max) &&
      numberIn(x.pass, 1, x.max) && time(x.at) && Array.isArray(x.skills) && x.skills.length <= 3 &&
      x.skills.every(s => s && ['listening', 'reading', 'writing'].includes(s.skill) &&
        numberIn(s.total, 1, 500) && numberIn(s.correct, 0, s.total))
    ).slice(-18).map(({id, level, max, score, pass, at, skills}: ExamSummary) => ({
      id, level, max, score, pass, at,
      skills: skills.map(({skill, correct, total}) => ({skill, correct, total})),
    })) : [];
    const result: TutorProgress = { answers, exams };
    // Store only the target and the result. Never retain recordings, model
    // prompts, free text, or the contents of a learner's sentence.
    if (Array.isArray(value.sounds)) {
      const sounds = value.sounds.filter((s: SoundAttempt) => s && (s.kind === 'tone' || s.kind === 'pair') &&
        typeof s.word === 'string' && /^\p{Script=Han}{1,2}$/u.test(s.word) && typeof s.missed === 'boolean' && time(s.at)
      ).slice(-96).map(({ kind, word, missed, at }: SoundAttempt) => ({ kind, word, missed, at }));
      if (sounds.length) result.sounds = sounds;
    }
    const goal = value.examGoal;
    // An empty date is an explicit deletion that wins over a stale device.
    if (time(goal?.at) && numberIn(goal.level, 1, 6) && (goal.date === '' || validExamDate(goal.date))) {
      result.examGoal = { level: goal.level, date: goal.date, at: goal.at };
    }
    if (time(value.clearedAt)) result.clearedAt = value.clearedAt;
    const session = currentSession(value.session, now);
    if (session?.updatedAt && session.updatedAt > (result.clearedAt ?? 0)) result.session = session;
    if (time(value.selected?.at) && numberIn(value.selected?.level, 1, 6)) {
      result.selected = { level: value.selected.level, at: value.selected.at };
    }
    return result;
  } catch { return empty; }
}

// Each event is immutable. Canonical field order and a stable tie-break make
// retries, concurrent devices and a lost acknowledgement converge.
function newest<T extends { at: number }>(rows: T[], clearedAt: number, limit: number): T[] {
  const values = new Map<string, T>();
  for (const row of rows) if (row.at > clearedAt) values.set(JSON.stringify(row), row);
  return [...values].sort(([a, x], [b, y]) => x.at - y.at || (a < b ? -1 : a > b ? 1 : 0))
    .slice(-limit).map(([, row]) => row);
}

export function mergeTutorProgress(left: unknown, right: unknown, now = Date.now()): TutorProgress {
  const a = parseTutorProgress(JSON.stringify(left ?? {}), now);
  const b = parseTutorProgress(JSON.stringify(right ?? {}), now);
  const clearedAt = Math.max(a.clearedAt ?? 0, b.clearedAt ?? 0);
  const selected = newest([a.selected, b.selected].filter((v): v is NonNullable<TutorProgress['selected']> => !!v), clearedAt, 1)[0];
  const examGoal = newest([a.examGoal, b.examGoal].filter((v): v is ExamGoal => !!v), clearedAt, 1)[0];
  const sounds = newest([...(a.sounds ?? []), ...(b.sounds ?? [])], clearedAt, 96);
  const active = (s?: DailyRun) => s?.updatedAt && s.updatedAt > clearedAt ? s : undefined;
  const session = mergeRun(active(a.session), active(b.session));
  return {
    ...(session ? { session } : {}),
    ...(sounds.length ? { sounds } : {}),
    ...(examGoal ? { examGoal } : {}),
    answers: newest([...a.answers, ...b.answers], clearedAt, 100),
    exams: newest([...a.exams, ...b.exams], clearedAt, 18),
    ...(clearedAt ? { clearedAt } : {}),
    ...(selected ? { selected } : {}),
  };
}
