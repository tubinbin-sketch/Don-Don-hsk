import type { ExamResult, HskLevel, HskSkill } from './hskExam';
import { learnerKey, progressKeys } from './learnerStorage';

export type DrillMode = 'meaning' | 'character' | 'listen';
export type Recall = { word: string; mode: DrillMode; missed: boolean; at: number };
export type ExamSummary = {
  id: string; level: HskLevel; score: number; max: number; pass: number;
  skills: { skill: HskSkill; correct: number; total: number }[]; at: number;
};
export type TutorProgress = { answers: Recall[]; exams: ExamSummary[] };
export const tutorKey = () => learnerKey(progressKeys.tutor);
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
    ).slice(-100).map(({word, mode, missed, at}: Recall) => ({word, mode, missed, at})) : [];
    const exams = Array.isArray(value.exams) ? value.exams.filter((x: ExamSummary) =>
      x && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 120 &&
      numberIn(x.level, 1, 6) && numberIn(x.max, 1, 1000) && numberIn(x.score, 0, x.max) &&
      numberIn(x.pass, 1, x.max) && time(x.at) && Array.isArray(x.skills) && x.skills.length <= 3 &&
      x.skills.every(s => s && ['listening', 'reading', 'writing'].includes(s.skill) &&
        numberIn(s.total, 1, 500) && numberIn(s.correct, 0, s.total))
    ).slice(-18).map(({id, level, max, score, pass, at, skills}: ExamSummary) => ({
      id, level, max, score, pass, at,
      skills: skills.map(({skill, correct, total}) => ({skill, correct, total})),
    })) : [];
    return { answers, exams };
  } catch { return empty; }
}

export function readTutorProgress(key = tutorKey()): TutorProgress {
  try { return parseTutorProgress(localStorage.getItem(key)); }
  catch { return { answers: [], exams: [] }; }
}

// No sentences, audio, AI replies, or raw exam responses in the local history.
export function rememberPractice(key: string, row: Recall | ExamSummary) {
  if (key !== tutorKey()) return false;
  try {
    const progress = readTutorProgress(key);
    if ('word' in row) progress.answers.push(row);
    else progress.exams.push(row);
    localStorage.setItem(key, JSON.stringify(parseTutorProgress(JSON.stringify(progress))));
    return true;
  } catch { return false; }
}

export function examSnapshot(id: string, level: HskLevel, r: ExamResult, at = Date.now()): ExamSummary {
  return { id, level, score: r.score, max: r.maxScore, pass: r.passScore, at,
    skills: r.bySkill.map(({ skill, correct, total }) => ({ skill, correct, total })) };
}

export function recentExams(exams: ExamSummary[], level: number, now = Date.now()) {
  const seen = new Set<string>();
  const recent = exams.slice().reverse().filter(row => {
    if (row.level !== level || row.at < now - 90 * 86400000 || seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  }).slice(0, 3);
  const skills: HskSkill[] = ['listening', 'reading', 'writing'];
  const totals = skills.flatMap(skill => {
    let total = 0, correct = 0;
    for (const row of recent) for (const s of row.skills) if (s.skill === skill) {
      total += s.total;
      correct += s.correct;
    }
    return total ? [{ skill, total, correct, accuracy: correct / total }] : [];
  });
  const weakest = totals.filter(s => s.correct < s.total).sort((a,b) => a.accuracy - b.accuracy)[0];
  return { recent, weakest, passes: recent.filter(e => e.score >= e.pass).length };
}
