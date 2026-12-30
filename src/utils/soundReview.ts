import { getLocalDayKey } from './storageService';
import { markStudyDay } from './hskStudyHelpers';
import { applyTutorProgress, tutorKey } from './tutorProgress';
import type { SoundAttempt } from './tutorHistory';

export type SoundKey = Pick<SoundAttempt, 'kind' | 'word'>;
export const soundId = (item: SoundKey) => item.kind + ':' + item.word;

// A successful immediate retry is useful, but only a correct answer on a
// later calendar day retires the reminder. Repeated errors come first.
export function soundReview(attempts: SoundAttempt[] = [], today = getLocalDayKey()) {
  const pending = new Map<string, { target: SoundKey; count: number; day: string }>();
  for (const attempt of attempts) {
    const day = getLocalDayKey(attempt.at);
    if (day > today) continue;
    const id = soundId(attempt);
    const before = pending.get(id);
    if (attempt.missed) {
      pending.set(id, { day, count: (before?.count ?? 0) + 1, target: { kind: attempt.kind, word: attempt.word } });
    } else if (before && day > before.day) pending.delete(id);
  }
  const all = [...pending.values()].sort((a,b) => b.count - a.count || a.day.localeCompare(b.day));
  return { due: all.filter(row => row.day < today), tomorrow: all.filter(row => row.day === today) };
}

export function rememberSound(scope: string, target: SoundKey, missed: boolean) {
  if (scope !== tutorKey()) return false;
  markStudyDay();
  return applyTutorProgress(scope, { sounds: [{ ...target, missed, at: Date.now() }] });
}
