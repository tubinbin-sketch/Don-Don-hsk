/**
 * Decides which localStorage keys belong to the signed-in learner, so
 * "Xuất dữ liệu" and "Đặt lại tiến độ" never read or delete another
 * account's data on a shared browser.
 */
import { ownsDailyRecord } from './learnerStorage';
import { STORAGE_KEYS } from './storageService';
import { STORAGE_KEY_SRS_MISTAKE_BOOK } from './hskStudyHelpers';

/** Prefixes whose suffix is a learner id: `<prefix>_<id>` or `<prefix><id>`. */
export const PER_LEARNER_PREFIXES = [
  `${STORAGE_KEY_SRS_MISTAKE_BOOK}_`,
  STORAGE_KEYS.STUDENT_LEARNED_PREFIX,
] as const;

/** Keys holding other people's data (class rosters) — never exported or wiped from a learner's settings. */
export const OTHER_PEOPLE_KEYS: readonly string[] = [STORAGE_KEYS.STUDENTS_ROSTER];

/** Device-wide progress keys (not namespaced yet) that a progress reset may clear. */
const DEVICE_PROGRESS_PREFIXES = ['hanu_daily', 'hanu_learned', 'dondon_learning_profile'];

function learnerSuffix(key: string): string | null {
  for (const p of PER_LEARNER_PREFIXES) if (key.startsWith(p)) return key.slice(p.length);
  return null;
}

export function normalizeOwnerId(id: string | undefined | null): string {
  return String(id ?? '').trim().replace(/\s+/g, '_');
}

function isAppKey(key: string): boolean {
  return key.startsWith('hanu_') || key.startsWith('dondon_');
}

/** Keys safe to include in the current learner's export. */
export function selectExportKeys(keys: string[], ownerId: string, uid: string | null = null): string[] {
  const owner = normalizeOwnerId(ownerId);
  return keys.filter((k) => {
    const daily = ownsDailyRecord(k, uid);
    if (daily !== undefined) return daily;
    if (!isAppKey(k) || OTHER_PEOPLE_KEYS.includes(k)) return false;
    const suffix = learnerSuffix(k);
    return suffix === null || (owner !== '' && suffix === owner);
  });
}

/** Keys a "reset my progress" may remove: own namespaced keys + device-wide progress keys. */
export function selectResetKeys(keys: string[], ownerId: string, uid: string | null = null): string[] {
  const owner = normalizeOwnerId(ownerId);
  return keys.filter((k) => {
    const daily = ownsDailyRecord(k, uid);
    if (daily !== undefined) return daily;
    if (OTHER_PEOPLE_KEYS.includes(k)) return false;
    const suffix = learnerSuffix(k);
    if (suffix !== null) return owner !== '' && suffix === owner;
    return DEVICE_PROGRESS_PREFIXES.some((p) => k.startsWith(p));
  });
}
