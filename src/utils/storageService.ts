import { INITIAL_VOCAB_SLIDES, VocabSlide } from '../data/chineseData';
import { ClassStudentRecord, repairAndUpgradeSlide } from './chineseEngine';
import { appStore } from '../context/AppStoreContext';
import { normalizeStoredLevelLabel } from './hskLevels';

export interface SystemBackupPayload {
  version: string;
  exportedAt: string;
  platform: string;
  slides: VocabSlide[];
  roster: ClassStudentRecord[];
  srsRecords: Record<string, unknown>;
  assignment?: unknown;
}

export interface ActiveClassroomSession {
  classId: string;
  className: string;
  joinCode: string;
  hskLevel?: string;
  role: 'teacher' | 'student';
  uid: string;
  displayName?: string;
  email?: string;
  studentCode?: string;
  studentName?: string;
  teacherName?: string;
  isDemo?: boolean;
}

export const CURRENT_SCHEMA_VERSION = '4.0.0-firebase';

export const STORAGE_KEYS = {
  SCHEMA_VERSION: 'hanu_schema_version',
  FULL_SLIDES_DECK: 'hanu_full_slides_deck_v3',
  CUSTOM_SLIDES: 'hanu_custom_vocab_slides_v2',
  STUDENTS_ROSTER: 'hanu_classroom_students_roster_v2',
  CLASSROOM_MODE: 'hanu_classroom_data_mode_v1',
  SRS_RECORDS: 'hanu_student_srs_records_v2',
  ASSIGNMENT: 'hanu_active_assignment_package_v2',
  LOCAL_UPDATED_AT: 'hanu_local_state_updated_at_v1',
  ACTIVE_STUDENT_ID: 'hanu_active_student_id_v1',
  STUDENT_LEARNED_PREFIX: 'hanu_student_learned_slides_v2_',
  LEARNED_SLIDES_GLOBAL: 'hanu_learned_slide_ids_v1',
  HSK3_STAGE_FILTER: 'hanu_hsk3_stage_filter_v1',
  HSK3_LEVEL_FILTER: 'hanu_hsk3_level_filter_v1',
  ACTIVE_CLASSROOM_SESSION: 'hanu_active_classroom_session_v1',
} as const;

export interface StoredHsk3FilterState {
  stage: 'all' | 'elementary' | 'intermediate';
  level: 'all' | 'HSK 1' | 'HSK 2' | 'HSK 3' | 'HSK 4' | 'HSK 5' | 'HSK 6';
}

const VALID_HSK_STAGES = new Set(['all', 'elementary', 'intermediate']);

function migrateStoredHskStage(raw: unknown): StoredHsk3FilterState['stage'] {
  if (typeof raw !== 'string') return 'all';
  if (VALID_HSK_STAGES.has(raw)) return raw as StoredHsk3FilterState['stage'];
  // Bậc "advanced" (HSK 7–9) đã bỏ: người dùng cũ được chuyển về Trung cấp (HSK 4–6).
  return raw === 'advanced' ? 'intermediate' : 'all';
}
const VALID_HSK_LEVELS = new Set(['all', 'HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6']);

function migrateStoredHskLevel(raw: unknown): StoredHsk3FilterState['level'] {
  if (typeof raw !== 'string') return 'all';
  if (VALID_HSK_LEVELS.has(raw)) return raw as StoredHsk3FilterState['level'];
  const normalized = normalizeStoredLevelLabel(raw);
  return normalized && VALID_HSK_LEVELS.has(normalized)
    ? (normalized as StoredHsk3FilterState['level'])
    : 'all';
}

export function getStoredHsk3FilterState(): StoredHsk3FilterState {
  if (typeof window === 'undefined') {
    return { stage: 'all', level: 'all' };
  }
  try {
    const rawStage = localStorage.getItem(STORAGE_KEYS.HSK3_STAGE_FILTER) || 'all';
    const rawLevel = localStorage.getItem(STORAGE_KEYS.HSK3_LEVEL_FILTER) || 'all';
    return {
      // Người dùng cũ có thể đang ở bậc "advanced" (HSK 7–9): chuyển về Trung cấp.
      stage: migrateStoredHskStage(rawStage),
      // Người dùng cũ có thể đang lưu "HSK 7-9": hạ về HSK 6 thay vì xoá về
      // "all", để bộ lọc của họ không bị nhảy lung tung sau khi cập nhật.
      level: migrateStoredHskLevel(rawLevel),
    };
  } catch {
    return { stage: 'all', level: 'all' };
  }
}

export function saveStoredHsk3FilterState(
  stage: StoredHsk3FilterState['stage'],
  level: StoredHsk3FilterState['level']
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.HSK3_STAGE_FILTER, stage);
    localStorage.setItem(STORAGE_KEYS.HSK3_LEVEL_FILTER, level);
  } catch {
    // ignore storage errors
  }
}

export type SyncStatus = 'synced' | 'syncing' | 'offline';

let currentSyncStatus: SyncStatus = 'synced';
let firebaseTeacherAuthenticated = false;

export function getCurrentSyncStatus(): SyncStatus {
  return currentSyncStatus;
}

export function emitSyncStatus(status: SyncStatus): void {
  currentSyncStatus = status;
  appStore.setSyncStatus(status);
}

export function isTeacherSessionUnlocked(): boolean {
  return firebaseTeacherAuthenticated;
}

export function setTeacherSessionUnlocked(unlocked: boolean): void {
  firebaseTeacherAuthenticated = unlocked;
}

export function loadActiveClassroomSession(): ActiveClassroomSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_CLASSROOM_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveClassroomSession;
    if (!parsed || !parsed.classId || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveClassroomSession(session: ActiveClassroomSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_CLASSROOM_SESSION);
    } else {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_CLASSROOM_SESSION, JSON.stringify(session));
    }
    appStore.setClassroomSession(session);
  } catch {
    // ignore storage errors
  }
}

// ============================================================================
// PER-STUDENT ISOLATED LEARNED SLIDES & SRS NAMESPACE HELPERS
// ============================================================================
export function normalizeStudentStorageKey(studentIdOrName?: string): string {
  const raw = String(studentIdOrName || '').trim();
  if (!raw) {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_STUDENT_ID);
        if (saved) return saved;
      } catch {
        // ignore
      }
    }
    return 'HV-001';
  }
  return raw.replace(/\s+/g, '_');
}

export function setActiveStudentStorageId(studentIdOrName: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = normalizeStudentStorageKey(studentIdOrName);
    localStorage.setItem(STORAGE_KEYS.ACTIVE_STUDENT_ID, clean);
  } catch {
    // ignore
  }
}

export function getStudentLearnedSlideIds(studentIdOrName?: string): Set<string> {
  const key = `${STORAGE_KEYS.STUDENT_LEARNED_PREFIX}${normalizeStudentStorageKey(studentIdOrName)}`;
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(String));
      }
    }
    const globalRaw = localStorage.getItem(STORAGE_KEYS.LEARNED_SLIDES_GLOBAL);
    if (globalRaw) {
      const parsedGlobal = JSON.parse(globalRaw);
      if (Array.isArray(parsedGlobal)) {
        return new Set(parsedGlobal.map(String));
      }
    }
  } catch {
    // ignore
  }
  return new Set(INITIAL_VOCAB_SLIDES.filter((s) => s.learned).map((s) => s.id));
}

export function saveStudentLearnedSlideIds(
  learnedIds: Iterable<string>,
  studentIdOrName?: string
): void {
  if (typeof window === 'undefined') return;
  const key = `${STORAGE_KEYS.STUDENT_LEARNED_PREFIX}${normalizeStudentStorageKey(studentIdOrName)}`;
  const arr = Array.from(learnedIds);
  try {
    localStorage.setItem(key, JSON.stringify(arr));
    localStorage.setItem(STORAGE_KEYS.LEARNED_SLIDES_GLOBAL, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

export function applyStudentLearnedToSlides(
  slides: VocabSlide[],
  studentIdOrName?: string
): VocabSlide[] {
  const learnedSet = getStudentLearnedSlideIds(studentIdOrName);
  return slides.map((s) => ({
    ...s,
    learned: learnedSet.has(s.id),
  }));
}

export function markLocalStateUpdated(isoTimestamp = new Date().toISOString()): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_UPDATED_AT, isoTimestamp);
  } catch {
    // ignore
  }
}

export function getLocalStateUpdatedAt(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(STORAGE_KEYS.LOCAL_UPDATED_AT);
  } catch {
    return null;
  }
}

/**
 * Older versions opened in a "demo" class with sample students, a sample
 * assignment and a fake teacher session. Remove those once so every visitor
 * starts empty. Real data (mode "new", set on sign-in) is left untouched.
 */
export function purgeLegacyDemoData(): void {
  if (typeof window === 'undefined') return;
  try {
    const mode = localStorage.getItem(STORAGE_KEYS.CLASSROOM_MODE);
    if (mode === 'new') return;
    localStorage.removeItem(STORAGE_KEYS.STUDENTS_ROSTER);
    localStorage.removeItem('hanu_active_assignment_v2');
    const rawSession = localStorage.getItem(STORAGE_KEYS.ACTIVE_CLASSROOM_SESSION);
    if (rawSession) {
      const session = JSON.parse(rawSession) as ActiveClassroomSession | null;
      if (!session || session.isDemo || String(session.classId || '').startsWith('demo-')) {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_CLASSROOM_SESSION);
      }
    }
    localStorage.setItem(STORAGE_KEYS.CLASSROOM_MODE, 'new');
  } catch {
    // storage unavailable: nothing to purge
  }
}

export function safeGetLocalJSON<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

export function safeSetLocalJSON(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Single unified schema migration runner (checks SCHEMA_VERSION and upgrades legacy '既哦' / 'slide-25' slides).
 * Also merges any custom slides from CUSTOM_SLIDES and applies persisted learned flags.
 */
export function runStorageMigrations(
  initialSlides: VocabSlide[] = INITIAL_VOCAB_SLIDES
): VocabSlide[] {
  if (typeof window === 'undefined') return initialSlides;
  try {
    const storedVersion = localStorage.getItem(STORAGE_KEYS.SCHEMA_VERSION);
    const needsVersionUpgrade = storedVersion !== CURRENT_SCHEMA_VERSION;

    let resultDeck: VocabSlide[] | null = null;

    const fullDeckRaw = localStorage.getItem(STORAGE_KEYS.FULL_SLIDES_DECK);
    if (fullDeckRaw) {
      const parsedFull = JSON.parse(fullDeckRaw);
      if (Array.isArray(parsedFull) && parsedFull.length > 0) {
        let hasLegacySlide = needsVersionUpgrade;
        const upgraded = parsedFull
          .filter((s: VocabSlide) => s && s.hanzi)
          .map((s: VocabSlide) => {
            if (
              s.hanzi.trim() === '既哦' ||
              s.hanzi.trim() === '既 哦' ||
              ((s.id === 'slide-25' || s.index === 25) && s.hanzi.trim() !== '既然')
            ) {
              hasLegacySlide = true;
            }
            return repairAndUpgradeSlide(s);
          });
        if (hasLegacySlide) {
          localStorage.setItem(STORAGE_KEYS.FULL_SLIDES_DECK, JSON.stringify(upgraded));
        }
        resultDeck = upgraded;
      }
    }

    const savedCustom = localStorage.getItem(STORAGE_KEYS.CUSTOM_SLIDES);
    if (savedCustom) {
      const parsedCustom = JSON.parse(savedCustom);
      if (Array.isArray(parsedCustom) && parsedCustom.length > 0) {
        const baseDeck = resultDeck || initialSlides;
        const existingHanzis = new Set(baseDeck.map((s) => s.hanzi));
        let hasLegacyCustom = needsVersionUpgrade;
        const extra = parsedCustom
          .filter((s: VocabSlide) => s && s.hanzi && !existingHanzis.has(s.hanzi))
          .map((s: VocabSlide) => {
            if (s.hanzi.trim() === '既哦' || s.hanzi.trim() === '既 哦') {
              hasLegacyCustom = true;
            }
            return repairAndUpgradeSlide(s);
          });
        if (hasLegacyCustom) {
          localStorage.setItem(STORAGE_KEYS.CUSTOM_SLIDES, JSON.stringify(extra));
        }
        resultDeck = [...baseDeck, ...extra];
      }
    }

    localStorage.setItem(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
    const finalDeck = resultDeck || initialSlides;
    return applyStudentLearnedToSlides(finalDeck);
  } catch {
    // ignore storage errors
  }
  return initialSlides;
}

export function shouldApplyRemoteState(
  remoteUpdatedAt?: string | null,
  localUpdatedAt?: string | null
): boolean {
  if (!remoteUpdatedAt) return false;
  const remoteMs = Date.parse(remoteUpdatedAt);
  if (!Number.isFinite(remoteMs) || remoteMs <= 0) return false;
  if (!localUpdatedAt) return true;
  const localMs = Date.parse(localUpdatedAt);
  if (!Number.isFinite(localMs)) return true;
  return remoteMs >= localMs;
}

export function buildFullSystemBackup(
  slides: VocabSlide[],
  roster: ClassStudentRecord[]
): SystemBackupPayload {
  const srsRecords = safeGetLocalJSON<Record<string, unknown>>(STORAGE_KEYS.SRS_RECORDS, {});
  const assignment = safeGetLocalJSON<unknown>(STORAGE_KEYS.ASSIGNMENT, null);
  return {
    version: '4.0.0',
    exportedAt: new Date().toISOString(),
    platform: 'Don Don HSK (咚咚汉语) — Học tiếng Trung vui mỗi ngày, chuẩn HSK 3.0',
    slides,
    roster,
    srsRecords,
    assignment,
  };
}

export function exportFullSystemBackupToFile(
  slides: VocabSlide[],
  roster: ClassStudentRecord[]
): void {
  const payload = buildFullSystemBackup(slides, roster);
  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `DonDonHSK_SaoLuu_${datePart}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function parseSystemBackupPayload(rawJson: string): {
  slides?: VocabSlide[];
  roster?: ClassStudentRecord[];
  srsRecords?: Record<string, unknown>;
  assignment?: unknown;
} | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;

    if (Array.isArray(parsed)) {
      return { slides: parsed as VocabSlide[] };
    }

    const result: {
      slides?: VocabSlide[];
      roster?: ClassStudentRecord[];
      srsRecords?: Record<string, unknown>;
      assignment?: unknown;
    } = {};

    if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
      result.slides = parsed.slides;
    }
    if (Array.isArray(parsed.roster) && parsed.roster.length > 0) {
      result.roster = parsed.roster;
    } else if (Array.isArray(parsed.students) && parsed.students.length > 0) {
      result.roster = parsed.students;
    }
    if (parsed.srsRecords && typeof parsed.srsRecords === 'object') {
      result.srsRecords = parsed.srsRecords;
    }
    if (parsed.assignment && typeof parsed.assignment === 'object') {
      result.assignment = parsed.assignment;
    } else if (parsed.customAssignment && typeof parsed.customAssignment === 'object') {
      result.assignment = parsed.customAssignment;
    }

    if (!result.slides && !result.roster && !result.srsRecords && !result.assignment) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Homework "new" badge & self-study display name
// ---------------------------------------------------------------------------
const SUBMITTED_ASSIGNMENTS_KEY = 'hanu_submitted_assignments_v1';
const SELF_STUDY_NAME_KEY = 'hanu_self_study_name_v1';
export const DEFAULT_SELF_STUDY_NAME = 'Học viên Don Don';

export function isAssignmentSubmitted(assignmentId: string): boolean {
  if (!assignmentId) return false;
  try {
    const list = JSON.parse(localStorage.getItem(SUBMITTED_ASSIGNMENTS_KEY) || '[]');
    return Array.isArray(list) && list.includes(assignmentId);
  } catch {
    return false;
  }
}

export function markAssignmentSubmitted(assignmentId: string): void {
  if (!assignmentId) return;
  try {
    const list = JSON.parse(localStorage.getItem(SUBMITTED_ASSIGNMENTS_KEY) || '[]');
    const next = Array.from(new Set([...(Array.isArray(list) ? list : []), assignmentId])).slice(-50);
    localStorage.setItem(SUBMITTED_ASSIGNMENTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('hanu_assignment_submitted', { detail: assignmentId }));
  } catch {
    // storage unavailable: the badge just stays
  }
}

/** Name shown for a learner who studies alone (not signed in to a class). */
export function loadSelfStudyName(): string {
  try {
    return (localStorage.getItem(SELF_STUDY_NAME_KEY) || '').trim() || DEFAULT_SELF_STUDY_NAME;
  } catch {
    return DEFAULT_SELF_STUDY_NAME;
  }
}

export function saveSelfStudyName(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 40);
  try {
    if (clean) localStorage.setItem(SELF_STUDY_NAME_KEY, clean);
    else localStorage.removeItem(SELF_STUDY_NAME_KEY);
  } catch {
    // ignore
  }
  return clean || DEFAULT_SELF_STUDY_NAME;
}

// ---------------------------------------------------------------------------
// Writing practice progress ("Đã luyện viết")
// ---------------------------------------------------------------------------
export const WRITING_PROGRESS_KEY = 'hanu_writing_progress_v1';
export const WRITING_PROGRESS_EVENT = 'hanu_writing_progress_updated';

export type WritingPracticeMode = 'trace' | 'memory';

export interface WritingCharProgress {
  bestAccuracy: number;
  /** Best mode reached: a memory test counts more than tracing. */
  mode: WritingPracticeMode;
  practicedAt: number;
}

export interface WritingWordProgress {
  chars: Record<string, WritingCharProgress>;
  /** Set once every character of the word has been written at least once. */
  completedAt?: number;
}

export function loadWritingProgress(): Record<string, WritingWordProgress> {
  try {
    const parsed = JSON.parse(localStorage.getItem(WRITING_PROGRESS_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function isWordWritingPracticed(word: string, progress = loadWritingProgress()): boolean {
  return Boolean(progress[word]?.completedAt);
}

/**
 * Save one finished character of `word`. Returns whether the whole word is
 * now practiced and whether this call completed it.
 */
export function recordCharWritingPractice(
  word: string,
  char: string,
  wordChars: string[],
  accuracy: number,
  mode: WritingPracticeMode,
  now = Date.now()
): { wordCompleted: boolean; justCompleted: boolean } {
  if (!word || !char) return { wordCompleted: false, justCompleted: false };
  const all = loadWritingProgress();
  const entry: WritingWordProgress = all[word] || { chars: {} };
  const prev = entry.chars[char];
  entry.chars[char] = {
    bestAccuracy: Math.max(prev?.bestAccuracy || 0, Math.round(accuracy)),
    mode: prev?.mode === 'memory' || mode === 'memory' ? 'memory' : 'trace',
    practicedAt: now,
  };
  const wasCompleted = Boolean(entry.completedAt);
  const unique = Array.from(new Set(wordChars.length ? wordChars : [char]));
  const wordCompleted = unique.every((c) => Boolean(entry.chars[c]));
  if (wordCompleted && !entry.completedAt) entry.completedAt = now;
  all[word] = entry;
  try {
    localStorage.setItem(WRITING_PROGRESS_KEY, JSON.stringify(all));
    window.dispatchEvent(new CustomEvent(WRITING_PROGRESS_EVENT, { detail: { word, char } }));
  } catch {
    // storage unavailable: progress only lives for this view
  }
  return { wordCompleted, justCompleted: wordCompleted && !wasCompleted };
}
