import { progressKeys, learnerKey } from './learnerStorage';
/**
 * Đo thời gian học thật — không ước lượng từ số thao tác.
 *
 * Chỉ cộng thời gian khi đồng thời: đang ở một màn học, tab đang hiển thị, và
 * người học vừa thao tác trong `IDLE_LIMIT_MS` gần nhất (hoặc đang phát
 * video/âm thanh, như khi nghe shadowing). Rời tab hay ngồi im quá lâu thì dừng.
 * Lưu theo ngày (giờ máy) trong localStorage, giữ 14 ngày gần nhất.
 */

export const STUDY_TIME_KEY = progressKeys.time;
export const STUDY_TIME_EVENT = 'dondon_study_time_updated';

/** Ngồi im quá chừng này thì coi như đã rời bàn học. */
export const IDLE_LIMIT_MS = 90_000;
/** Chu kỳ cộng dồn. */
export const STUDY_TICK_MS = 15_000;
/** Một lần cộng không vượt quá chừng này (máy ngủ dậy, setInterval trễ…). */
const MAX_TICK_MS = 60_000;
const KEEP_DAYS = 14;

/** Các màn học tính giờ. Tra từ, cài đặt, hồ sơ, bảng xếp hạng thì không. */
const STUDY_PATH_PREFIXES = [
  '/hoc',
  '/flashcard',
  '/shadowing',
  '/luyen-tap',
  '/luyen-viet',
  '/viet-chu',
  '/chinh-ta',
  '/doc',
  '/van-hoc',
  '/bai-tap',
  '/phong-hoc',
] as const;

const NOT_STUDY_PATHS = ['/bai-tap/leaderboard', '/bai-tap/xep-hang'];

export type Activity = 'words' | 'listening' | 'practice';
export type ActivityTimes = Record<Activity, number>;

export function studyActivity(pathname: string, search = ''): Activity | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') {
    const params = new URLSearchParams(search);
    if (!params.has('tranh') && params.get('muc') === 'hoi-thoai') return 'listening';
    if (!params.has('tranh') && params.get('muc') === 'buoi-hoc') return 'practice';
    if (!params.has('tranh') && params.get('muc') === 'gia-su' && params.get('on') === 'nghe') return 'listening';
    return params.has('tranh') || params.get('muc') === 'gia-su' ? 'words' : null;
  }
  if (NOT_STUDY_PATHS.includes(path) || !STUDY_PATH_PREFIXES.some(p => path === p || path.startsWith(p + '/'))) return null;
  if (path === '/flashcard') return 'words';
  if (['/shadowing', '/chinh-ta', '/luyen-tap/phan-xa-thanh', '/luyen-tap/luyen-thi-hskk'].includes(path)) return 'listening';
  return 'practice';
}

export function isStudyPath(pathname: string, search = '') {
  return studyActivity(pathname, search) !== null;
}

export interface StudyTickInput {
  /** Lần cộng trước (ms). */
  lastTickAt: number;
  now: number;
  /** Lần thao tác gần nhất (ms). */
  lastInteractionAt: number;
  visible: boolean;
  onStudyPath: boolean;
  /** Đang phát video/âm thanh — nghe cũng là học dù không chạm màn hình. */
  mediaPlaying: boolean;
}

/**
 * Số mili-giây học thật trong khoảng (lastTickAt, now]. Khi không thao tác, chỉ
 * tính tới mốc `lastInteractionAt + IDLE_LIMIT_MS`.
 */
export function studyMsForTick(input: StudyTickInput): number {
  const { lastTickAt, now, lastInteractionAt, visible, onStudyPath, mediaPlaying } = input;
  if (!visible || !onStudyPath || now <= lastTickAt) return 0;
  const activeUntil = mediaPlaying ? now : Math.min(now, lastInteractionAt + IDLE_LIMIT_MS);
  const ms = activeUntil - lastTickAt;
  return Math.max(0, Math.min(ms, MAX_TICK_MS));
}

/** Khoá ngày theo giờ máy. */
export function studyDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Số giây đã học theo từng ngày. */
export type StudyTimeLog = Record<string, number>;

export function parseStudyTimeLog(raw: string | null): StudyTimeLog {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: StudyTimeLog = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && typeof value === 'number' && Number.isFinite(value) && value > 0) {
        out[key] = Math.min(value, 24 * 3600);
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Cộng thêm giây vào một ngày, bỏ các ngày cũ hơn 14 ngày gần nhất. */
export function addStudySeconds(log: StudyTimeLog, dateKey: string, seconds: number): StudyTimeLog {
  if (!(seconds > 0)) return log;
  const next: StudyTimeLog = { ...log, [dateKey]: Math.min(24 * 3600, (log[dateKey] ?? 0) + seconds) };
  const keys = Object.keys(next).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete next[old];
  return next;
}

/** Số phút trọn đã học trong ngày (làm tròn xuống — không cộng khống). */
export function studyMinutesOn(log: StudyTimeLog, dateKey: string): number {
  return Math.floor((log[dateKey] ?? 0) / 60);
}

/* ───────────────────────── Phần chạm vào trình duyệt ───────────────────────── */

export function loadStudyTimeLog(): StudyTimeLog {
  try {
    return parseStudyTimeLog(localStorage.getItem(learnerKey(STUDY_TIME_KEY)));
  } catch {
    return {};
  }
}

// Only today's aggregate seconds. Do not persist URLs, search or exercise content.
export function loadActivityTimes(day = studyDateKey(new Date())): ActivityTimes {
  const times = { words: 0, listening: 0, practice: 0 };
  try {
    const data = JSON.parse(localStorage.getItem(learnerKey(progressKeys.timeByActivity)) || 'null');
    if (data?.day === day) {
      for (const key of Object.keys(times) as Activity[]) {
        if (Number.isFinite(data[key]) && data[key] > 0) times[key] = Math.min(86400, data[key]);
      }
    }
  } catch { /* Storage may be unavailable. */ }
  return times;
}

export function splitStudyTick(ms: number, end: Date) {
  const midnight = new Date(end);
  midnight.setHours(0, 0, 0, 0);
  const today = Math.min(ms, end.getTime() - midnight.getTime());
  const result = [];
  if (today < ms) result.push({ day: studyDateKey(new Date(midnight.getTime() - 1)), seconds: (ms - today) / 1000 });
  if (today > 0) result.push({ day: studyDateKey(end), seconds: today / 1000 });
  return result;
}

export function recordStudyMs(ms: number, now: Date = new Date(), activity?: Activity): StudyTimeLog {
  let log = loadStudyTimeLog();
  if (!Number.isFinite(ms) || ms <= 0) return log;
  const ticks = splitStudyTick(ms, now);
  for (const tick of ticks) log = addStudySeconds(log, tick.day, tick.seconds);
  try {
    localStorage.setItem(learnerKey(STUDY_TIME_KEY), JSON.stringify(log));
    const current = ticks.find(t => t.day === studyDateKey(now));
    if (activity && current) {
      const times = loadActivityTimes(current.day);
      times[activity] += current.seconds;
      localStorage.setItem(learnerKey(progressKeys.timeByActivity), JSON.stringify({ ...times, day: current.day }));
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(STUDY_TIME_EVENT));
  } catch { /* Keep learning if storage is full or disabled. */ }
  return log;
}

export function studyMinutesToday(now: Date = new Date()): number {
  return studyMinutesOn(loadStudyTimeLog(), studyDateKey(now));
}
