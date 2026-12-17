// Only store menu identifiers. These are preferences, never access grants.
export const MAX_SHORTCUTS = 4;
export type ShortcutRole = 'student' | 'teacher';
export type ShortcutSnapshot = { ids: string[]; revision: number };

const common = [
  'home', 'lesson', 'drills', 'dictionary', 'flashcard', 'hskk', 'shadowing', 'tones',
  'dictation', 'reading', 'literature', 'studyroom', 'homework', 'leaderboard', 'profile', 'settings',
];
const allowed = {
  student: new Set([...common, 'practice']),
  teacher: new Set([...common, 'builder', 'classroom', 'teacher-exams', 'admin']),
};

export function isShortcutRole(value: unknown): value is ShortcutRole {
  return value === 'student' || value === 'teacher';
}

export function isShortcutList(value: unknown, role: ShortcutRole): value is string[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= MAX_SHORTCUTS
    && new Set(value).size === value.length && value.every(id => allowed[role].has(id));
}

export function isShortcutSnapshot(value: unknown, role: ShortcutRole): value is ShortcutSnapshot {
  if (!value || typeof value !== 'object') return false;
  const { ids, revision } = value as ShortcutSnapshot;
  return Number.isSafeInteger(revision) && revision >= 0 && (revision === 0
    ? Array.isArray(ids) && !ids.length
    : isShortcutList(ids, role));
}

export function sameShortcuts(a: string[], b: string[]) {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function cleanLegacyShortcuts(ids: unknown, role: ShortcutRole): string[] {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids)].filter(id => allowed[role].has(id)).slice(0, MAX_SHORTCUTS);
}
