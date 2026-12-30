/**
 * Decides which localStorage keys belong to the signed-in learner, so
 * "Xuất dữ liệu" and "Đặt lại tiến độ" never read or delete another
 * account's data on a shared browser.
 */
import { ownsDailyRecord } from './learnerStorage';
import { DEFAULT_SELF_STUDY_NAME, loadActiveClassroomSession, STORAGE_KEYS } from './storageService';
import { currentFirebaseUid } from '../firebaseClient';
import type { UserProfile } from '../components/AuthModal';
import { STORAGE_KEY_SRS_MISTAKE_BOOK } from './hskStudyHelpers';

/** Prefixes whose suffix is a learner id: `<prefix>_<id>` or `<prefix><id>`. */
export const PER_LEARNER_PREFIXES = [
  `${STORAGE_KEY_SRS_MISTAKE_BOOK}_`,
  STORAGE_KEYS.STUDENT_LEARNED_PREFIX,
] as const;

function learnerSuffix(key: string): string | null {
  for (const p of PER_LEARNER_PREFIXES) if (key.startsWith(p)) return key.slice(p.length);
  return null;
}

export function normalizeOwnerId(id: string | undefined | null): string {
  return String(id ?? '').trim().replace(/\s+/g, '_');
}

// Only known progress keys. App prefixes also cover rosters, submitted work,
// session state, video drafts and shared settings with no verifiable owner.
export function selectExportKeys(keys: string[], ownerId: string, uid: string | null = null): string[] {
  const owner = normalizeOwnerId(ownerId);
  return keys.filter(key => {
    const daily = ownsDailyRecord(key, uid);
    if (daily !== undefined) return daily;
    return !!owner && learnerSuffix(key) === owner;
  });
}

export const selectResetKeys = selectExportKeys;

/** Recheck the live identity at click time. Names are editable, not account IDs. */
export function progressOwner(profile: UserProfile, uid: string | null, classroom: ReturnType<typeof loadActiveClassroomSession>) {
  if ((profile.uid || null) !== uid || (classroom && !classroom.isDemo && classroom.uid !== uid)) return null;
  if (profile.studentCode && (!uid || !classroom || classroom.uid !== uid ||
      classroom.classId !== profile.classId || classroom.studentCode !== profile.studentCode)) return null;
  const guest = profile.name === DEFAULT_SELF_STUDY_NAME ? DEFAULT_SELF_STUDY_NAME : '';
  return { uid, ownerId: uid ? profile.studentCode || uid : guest };
}

function progressKeysFor(profile: UserProfile) {
  const owner = progressOwner(profile, currentFirebaseUid(), loadActiveClassroomSession());
  if (!owner) throw new Error('Learner changed');
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) keys.push(key);
  }
  return selectExportKeys(keys, owner.ownerId, owner.uid);
}

// The raw keys can include a Firebase UID or the learner's private class code.
// Store just the kind of record in a download for one learner.
export function progressRecordName(key: string) {
  if (key.startsWith('dondon.progress.')) return JSON.parse(key.slice('dondon.progress.'.length))[1] as string;
  return PER_LEARNER_PREFIXES.find(prefix => key.startsWith(prefix))?.slice(0, -1) ?? key;
}

export function readPersonalRecords(profile: UserProfile) {
  const records: Record<string, unknown> = {};
  for (const key of progressKeysFor(profile)) {
    const raw = localStorage.getItem(key);
    const name = progressRecordName(key);
    try { records[name] = raw ? JSON.parse(raw) : raw; }
    catch { records[name] = raw; }
  }
  return records;
}

export function resetPersonalRecords(profile: UserProfile) {
  const keys = progressKeysFor(profile);
  for (const key of keys) localStorage.removeItem(key);
  return keys.length;
}
