import type { ExamResult, HskLevel, HskSkill } from './hskExam';
import { learnerKey, progressKeys } from './learnerStorage';

import { mergeTutorProgress, parseTutorProgress, type ExamSummary, type Recall, type TutorProgress } from './tutorHistory';
export { parseTutorProgress } from './tutorHistory';
export type { DrillMode, ExamSummary, Recall, TutorProgress } from './tutorHistory';
export const tutorKey = () => learnerKey(progressKeys.tutor);
export const tutorUpdated = 'dondon-tutor-updated';
export const tutorReceived = 'dondon-tutor-received';
export const tutorPending = 'dondon-tutor-pending';

export function readTutorProgress(key = tutorKey()): TutorProgress {
  try { return parseTutorProgress(localStorage.getItem(key)); }
  catch { return { answers: [], exams: [] }; }
}

// Only the current account can receive remote results, including when a
// previous request finishes after sign-out. Never re-queue a remote merge.
export function applyTutorProgress(key: string, update: unknown, remote = false) {
  if (key !== tutorKey()) return false;
  try {
    const stored = localStorage.getItem(key);
    const next = JSON.stringify(mergeTutorProgress(parseTutorProgress(stored), update));
    if (next === stored || (!stored && next === '{"answers":[],"exams":[]}')) return true;
    localStorage.setItem(key, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(tutorUpdated));
      window.dispatchEvent(new Event(remote ? tutorReceived : tutorPending));
    }
    return true;
  } catch { return false; }
}

export function rememberPractice(key: string, row: Recall | ExamSummary) {
  return applyTutorProgress(key, 'word' in row ? { answers: [row] } : { exams: [row] });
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
  return { recent, weakest, totals, passes: recent.filter(e => e.score >= e.pass).length };
}
