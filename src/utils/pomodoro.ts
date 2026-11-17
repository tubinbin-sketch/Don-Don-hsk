/**
 * Đồng hồ Pomodoro: tập trung, nghỉ ngắn, cứ vài phiên tập trung thì nghỉ dài.
 *
 * Thời gian còn lại tính từ mốc kết thúc (endsAt) chứ không trừ dần theo từng
 * giây, nên đồng hồ vẫn đúng khi tab bị trình duyệt làm chậm hoặc khi tải lại trang.
 */
export type PomodoroPhase = 'focus' | 'short' | 'long';
export type PomodoroStatus = 'idle' | 'running' | 'paused';

export interface PomodoroSettings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  /** Số phiên tập trung trước một lần nghỉ dài. */
  roundsBeforeLong: number;
  /** Hết phiên thì tự chạy phiên tiếp theo. */
  autoStartNext: boolean;
  sound: boolean;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  /** Mốc kết thúc (ms) khi đang chạy. */
  endsAt: number | null;
  /** Thời gian còn lại (ms) khi tạm dừng hoặc chưa chạy. */
  remainingMs: number;
  /** Số phiên tập trung đã xong trong vòng hiện tại (để biết khi nào nghỉ dài). */
  roundFocusCount: number;
  /** Ngày (YYYY-MM-DD) của bộ đếm todayFocusCount. */
  dayKey: string;
  todayFocusCount: number;
}

export const POMODORO_STORAGE_KEY = 'dondon_pomodoro_v1';

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  roundsBeforeLong: 4,
  autoStartNext: false,
  sound: true,
};

export const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Tập trung',
  short: 'Nghỉ ngắn',
  long: 'Nghỉ dài',
};

export function localDayKey(now: number): string {
  const d = new Date(now);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function phaseDurationMs(phase: PomodoroPhase, settings: PomodoroSettings): number {
  const min =
    phase === 'focus' ? settings.focusMin : phase === 'short' ? settings.shortMin : settings.longMin;
  return Math.max(1, min) * 60_000;
}

export function createPomodoroState(settings: PomodoroSettings, now: number): PomodoroState {
  return {
    phase: 'focus',
    status: 'idle',
    endsAt: null,
    remainingMs: phaseDurationMs('focus', settings),
    roundFocusCount: 0,
    dayKey: localDayKey(now),
    todayFocusCount: 0,
  };
}

export function remainingMs(state: PomodoroState, now: number): number {
  if (state.status === 'running' && state.endsAt !== null) return Math.max(0, state.endsAt - now);
  return state.remainingMs;
}

export function startPomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status === 'running') return state;
  return { ...state, status: 'running', endsAt: now + state.remainingMs };
}

export function pausePomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== 'running') return state;
  return { ...state, status: 'paused', endsAt: null, remainingMs: remainingMs(state, now) };
}

/** Về đầu phiên hiện tại, dừng đồng hồ. */
export function resetPomodoro(state: PomodoroState, settings: PomodoroSettings): PomodoroState {
  return { ...state, status: 'idle', endsAt: null, remainingMs: phaseDurationMs(state.phase, settings) };
}

/** Chọn phiên khác bằng tay: dừng đồng hồ và đặt thời gian của phiên đó. */
export function selectPhase(
  state: PomodoroState,
  phase: PomodoroPhase,
  settings: PomodoroSettings
): PomodoroState {
  return { ...state, phase, status: 'idle', endsAt: null, remainingMs: phaseDurationMs(phase, settings) };
}

function withToday(state: PomodoroState, now: number): PomodoroState {
  const key = localDayKey(now);
  return key === state.dayKey ? state : { ...state, dayKey: key, todayFocusCount: 0 };
}

/**
 * Chuyển sang phiên tiếp theo. `countFocus` = true khi phiên tập trung chạy hết giờ
 * (bỏ qua bằng tay thì không tính vào số phiên đã học).
 */
export function advancePomodoro(
  state: PomodoroState,
  settings: PomodoroSettings,
  now: number,
  countFocus: boolean
): PomodoroState {
  let next = withToday(state, now);
  let phase: PomodoroPhase;
  if (next.phase === 'focus') {
    const roundFocusCount = countFocus ? next.roundFocusCount + 1 : next.roundFocusCount;
    next = {
      ...next,
      roundFocusCount,
      todayFocusCount: countFocus ? next.todayFocusCount + 1 : next.todayFocusCount,
    };
    phase = roundFocusCount >= settings.roundsBeforeLong ? 'long' : 'short';
  } else {
    phase = 'focus';
    if (next.phase === 'long') next = { ...next, roundFocusCount: 0 };
  }
  const duration = phaseDurationMs(phase, settings);
  if (settings.autoStartNext) {
    return { ...next, phase, status: 'running', endsAt: now + duration, remainingMs: duration };
  }
  return { ...next, phase, status: 'idle', endsAt: null, remainingMs: duration };
}

/** Gọi định kỳ khi đang chạy. Trả về phiên vừa xong (nếu có) để phát âm báo. */
export function tickPomodoro(
  state: PomodoroState,
  settings: PomodoroSettings,
  now: number
): { state: PomodoroState; finished: PomodoroPhase | null } {
  if (state.status !== 'running' || remainingMs(state, now) > 0) {
    return { state, finished: null };
  }
  return { state: advancePomodoro(state, settings, now, true), finished: state.phase };
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function clampMinutes(value: unknown, fallback: number, max: number): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= 1 && n <= max ? n : fallback;
}

export function sanitizeSettings(raw: unknown): PomodoroSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PomodoroSettings>;
  const d = DEFAULT_POMODORO_SETTINGS;
  return {
    focusMin: clampMinutes(r.focusMin, d.focusMin, 120),
    shortMin: clampMinutes(r.shortMin, d.shortMin, 60),
    longMin: clampMinutes(r.longMin, d.longMin, 60),
    roundsBeforeLong: clampMinutes(r.roundsBeforeLong, d.roundsBeforeLong, 12),
    autoStartNext: typeof r.autoStartNext === 'boolean' ? r.autoStartNext : d.autoStartNext,
    sound: typeof r.sound === 'boolean' ? r.sound : d.sound,
  };
}

export function loadPomodoro(now: number): { settings: PomodoroSettings; state: PomodoroState } {
  try {
    const raw = JSON.parse(localStorage.getItem(POMODORO_STORAGE_KEY) || 'null');
    const settings = sanitizeSettings(raw?.settings);
    const s = raw?.state as Partial<PomodoroState> | undefined;
    if (
      s &&
      (s.phase === 'focus' || s.phase === 'short' || s.phase === 'long') &&
      (s.status === 'idle' || s.status === 'running' || s.status === 'paused') &&
      typeof s.remainingMs === 'number'
    ) {
      const state: PomodoroState = {
        phase: s.phase,
        status: s.status,
        endsAt: s.status === 'running' && typeof s.endsAt === 'number' ? s.endsAt : null,
        remainingMs: Math.max(0, s.remainingMs),
        roundFocusCount: Math.max(0, Number(s.roundFocusCount) || 0),
        dayKey: typeof s.dayKey === 'string' ? s.dayKey : localDayKey(now),
        todayFocusCount: Math.max(0, Number(s.todayFocusCount) || 0),
      };
      if (state.status === 'running' && state.endsAt === null) state.status = 'paused';
      return { settings, state: withToday(state, now) };
    }
    return { settings, state: createPomodoroState(settings, now) };
  } catch {
    return {
      settings: DEFAULT_POMODORO_SETTINGS,
      state: createPomodoroState(DEFAULT_POMODORO_SETTINGS, now),
    };
  }
}

export function savePomodoro(settings: PomodoroSettings, state: PomodoroState): void {
  try {
    localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify({ settings, state }));
  } catch {
    // Bộ nhớ đầy hoặc chế độ riêng tư: đồng hồ vẫn chạy, chỉ không giữ qua lần tải lại.
  }
}
