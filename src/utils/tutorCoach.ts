import { contextReading, practiceKey } from './readingContexts';
import { recentExams, type DrillMode, type Recall, type TutorProgress } from './tutorProgress';

const day = 86400000;
const intervals = [1, 3, 7, 14, 30];

export function wordMemory(answers: Recall[], now = Date.now()) {
  type Memory = { streak: number; errors: number; last: Recall; next: number };
  const memory = new Map<string, Memory>();
  for (const answer of answers) {
    const key = practiceKey(answer.word, answer.reading);
    const previous = memory.get(key);
    const errors = (previous?.errors ?? 0) + Number(answer.missed);
    // A quick repeat after a mistake is useful, but drilling a word many
    // times on the same day should not push the next review a month away.
    const spaced = previous && answer.at >= previous.next;
    const streak = answer.missed ? 0 : !previous || !previous.streak ? 1
      : Math.min(intervals.length, previous.streak + Number(spaced));
    const next = !streak ? answer.at : spaced || !previous?.streak
      ? answer.at + day * intervals[streak - 1] : previous.next;
    memory.set(key, { streak, errors, last: answer, next });
  }
  return { memory, due: [...memory.values()].filter(v => v.next <= now) };
}

const modes: DrillMode[] = ['listen', 'character', 'meaning'];
export const skills = { listen: 'listening', character: 'reading', meaning: 'vocabulary' } as const;

// Schedule each skill independently, then pick just one prompt per word.
// Correctly reading a revealed word never repairs an earlier listening error.
export function skillReviews(answers: Recall[], now = Date.now()) {
  const rows = modes.flatMap(mode =>
    [...wordMemory(answers.filter(row => row.mode === mode), now).memory.values()]);
  const next = new Map<string, typeof rows[number]>();
  for (const row of rows.sort((a, b) => Number(b.last.missed) - Number(a.last.missed)
    || (a.last.missed ? b.errors - a.errors : 0) || a.next - b.next)) {
    const key = practiceKey(row.last.word, row.last.reading);
    if (!next.has(key)) next.set(key, row);
  }
  return next;
}

// Older records have no reading. Attach each to just the first matching
// card, preserving the order used by the old tutor without duplicating errors.
export function deckHistory(answers: Recall[], words: { hanzi: string; pinyin: string }[]) {
  const first = new Map<string, string | undefined>();
  const active = new Set<string>();
  for (const word of words) {
    if (!first.has(word.hanzi)) first.set(word.hanzi, contextReading(word.hanzi, word.pinyin));
    active.add(practiceKey(word.hanzi, word.pinyin));
  }
  return answers.flatMap(answer => {
    const reading = answer.reading ?? first.get(answer.word);
    if (!active.has(practiceKey(answer.word, reading))) return [];
    return [reading && !answer.reading ? { ...answer, reading } : answer];
  });
}

export function tutorPlan(progress: TutorProgress, level: number, focus: string, now = Date.now()) {
  const exams = recentExams(progress.exams, level, now);
  const recent = progress.answers.filter(a => a.at > now - 14 * day).slice(-30);
  const stats = modes.map(mode => {
    const answers = recent.filter(a => a.mode === mode);
    const missed = answers.filter(a => a.missed).length;
    return { mode, total: answers.length, missed, rate: missed / (answers.length || 1) };
  });
  const practice = stats.filter(x => x.total >= 3 && x.missed >= 2)
    .sort((a, b) => b.rate - a.rate || b.missed - a.missed)[0];
  // New practice can supersede an old test once there is enough evidence.
  const useDrill = practice && (!exams.weakest ||
    recent.filter(a => a.at > exams.recent[0].at && a.mode === practice.mode && a.missed).length >= 2);
  return {
    ...exams, practice: useDrill ? practice : undefined,
    skill: useDrill ? skills[practice.mode] : exams.weakest?.skill ?? focus,
    total: recent.length, correct: recent.filter(a => !a.missed).length,
  };
}
