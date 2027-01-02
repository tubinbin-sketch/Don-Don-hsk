import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import {
  PHASE_LABELS,
  type PomodoroPhase,
  type PomodoroSettings,
  type PomodoroState,
  advancePomodoro,
  formatClock,
  loadPomodoro,
  pausePomodoro,
  phaseDurationMs,
  remainingMs,
  resetPomodoro,
  savePomodoro,
  selectPhase,
  startPomodoro,
  tickPomodoro,
} from '../../utils/pomodoro';

/** Biểu tượng quả cà chua (vẽ tay, không lấy từ bộ icon) cho nút Pomodoro. */
export function TomatoIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M16 7.5c-6.6 0-12 4.7-12 11 0 6 5 10.5 12 10.5s12-4.5 12-10.5c0-6.3-5.4-11-12-11z"
        fill="#E5484D"
      />
      <path
        d="M9.2 12.6c1.3-1.6 3.2-2.6 5.2-2.9"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M16 6.2l1.7 2.6 3.1-.7-1.6 2.6 2.5 1.5-3.2.4L16 11l-2.5 1.6-3.2-.4 2.5-1.5-1.6-2.6 3.1.7z"
        fill="#2F9E44"
      />
      <path d="M16 6.6V3.6c0-.8.5-1.5 1.3-1.8" stroke="#2F9E44" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function playChime(phase: PomodoroPhase) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    // Hết giờ tập trung: ba nốt đi lên. Hết giờ nghỉ: hai nốt đi xuống.
    const notes = phase === 'focus' ? [660, 880, 1046] : [880, 660];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
    window.setTimeout(() => void ctx.close(), notes.length * 220 + 400);
  } catch {
    // Trình duyệt chặn âm thanh: bỏ qua, đồng hồ vẫn chuyển phiên.
  }
}

const FOCUS_OPTIONS = [5, 15, 20, 25, 30, 45, 50];
const SHORT_OPTIONS = [3, 5, 10];
const LONG_OPTIONS = [10, 15, 20, 30];

const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;

function sendPhaseNotification(finished: PomodoroPhase, nextPhase: PomodoroPhase) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (window.Notification.permission !== 'granted') return;
    const title =
      finished === 'focus' ? 'Pomodoro · Hoàn thành phiên tập trung' : 'Pomodoro · Hết giờ nghỉ';
    const body =
      finished === 'focus'
        ? `Đến giờ ${PHASE_LABELS[nextPhase].toLowerCase()}.`
        : 'Sẵn sàng quay lại học tiếng Trung tiếp nhé!';
    new window.Notification(title, { body });
  } catch {
    // Trình duyệt không hỗ trợ hoặc chặn Notification API.
  }
}

const NOTIFY_STORAGE_KEY = 'dondon_pomodoro_notify_v1';

export const FocusSlot = React.createContext<React.RefCallback<HTMLDivElement> | null>(null);

export function PomodoroTimer({ host }: { host?: HTMLDivElement | null }) {
  const [store, setStore] = useState(() => loadPomodoro(Date.now()));
  const { settings, state } = store;
  const storeRef = useRef(store);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [finishedNotice, setFinishedNotice] = useState<string | null>(null);
  const [browserNotifyEnabled, setBrowserNotifyEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NOTIFY_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  const update = useCallback(
    (fn: (s: PomodoroState, cfg: PomodoroSettings, at: number) => PomodoroState, nextSettings?: PomodoroSettings) => {
      const at = Date.now();
      const prev = storeRef.current;
      const cfg = nextSettings ?? prev.settings;
      const next = { settings: cfg, state: fn(prev.state, cfg, at) };
      storeRef.current = next;
      savePomodoro(next.settings, next.state);
      setStore(next);
      setNow(at);
    },
    []
  );

  const syncTick = useCallback(() => {
    const t = Date.now();
    setNow(t);
    const prev = storeRef.current;
    const { state: next, finished } = tickPomodoro(prev.state, prev.settings, t);
    if (!finished) return;
    const updated = { settings: prev.settings, state: next };
    storeRef.current = updated;
    savePomodoro(updated.settings, updated.state);
    setStore(updated);
    if (updated.settings.sound) playChime(finished);
    if (browserNotifyEnabled) sendPhaseNotification(finished, next.phase);
    setFinishedNotice(
      finished === 'focus'
        ? `Xong một phiên tập trung. Đến giờ ${PHASE_LABELS[next.phase].toLowerCase()}.`
        : 'Hết giờ nghỉ. Sẵn sàng học tiếp.'
    );
  }, [browserNotifyEnabled]);

  // Đồng hồ chỉ chạy khi đang đếm; bắt kịp ngay khi tab quay lại nền trước (visibilitychange / focus).
  useEffect(() => {
    if (state.status !== 'running') return;
    const id = window.setInterval(syncTick, 500);
    const onForeground = () => {
      if (document.visibilityState === 'visible') syncTick();
    };
    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('focus', syncTick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onForeground);
      window.removeEventListener('focus', syncTick);
    };
  }, [state.status, syncTick]);

  const handleToggleBrowserNotify = async (checked: boolean) => {
    if (checked && typeof window !== 'undefined' && 'Notification' in window) {
      if (window.Notification.permission === 'default') {
        try {
          const perm = await window.Notification.requestPermission();
          if (perm !== 'granted') {
            setBrowserNotifyEnabled(false);
            try {
              localStorage.setItem(NOTIFY_STORAGE_KEY, '0');
            } catch {
              // ignore
            }
            return;
          }
        } catch {
          setBrowserNotifyEnabled(false);
          return;
        }
      } else if (window.Notification.permission === 'denied') {
        setBrowserNotifyEnabled(false);
        return;
      }
    }
    setBrowserNotifyEnabled(checked);
    try {
      localStorage.setItem(NOTIFY_STORAGE_KEY, checked ? '1' : '0');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const left = remainingMs(state, now);
  const total = phaseDurationMs(state.phase, settings);
  const progress = Math.min(1, Math.max(0, 1 - left / total));
  const active = state.status !== 'idle';
  const clock = formatClock(left);
  const isBreak = state.phase !== 'focus';

  const changeSetting = (patch: Partial<PomodoroSettings>) => {
    const nextSettings = { ...settings, ...patch };
    // Đổi thời lượng khi chưa chạy thì cập nhật luôn đồng hồ của phiên hiện tại.
    update((s, cfg) => (s.status === 'idle' ? resetPomodoro(s, cfg) : s), nextSettings);
  };

  return (
    <>
    {host && createPortal(
      <div className="daily-focus" data-focus-mode={active && !isBreak}>
        {active ? <>
          <strong role="timer">{PHASE_LABELS[state.phase]} · {clock}</strong>
          <button type="button" onClick={() => update((s, _cfg, at) => s.status === 'running'
            ? pausePomodoro(s, at) : startPomodoro(s, at))}>
            {state.status === 'running' ? 'Tạm dừng' : 'Tiếp tục đếm'}
          </button>
          <button type="button" onClick={() => update(resetPomodoro)}>{isBreak ? 'Dừng nghỉ' : 'Thoát tập trung'}</button>
        </> : <>
          <strong>{isBreak ? 'Đến giờ nghỉ · Học tiếp?' : 'Bắt đầu đếm'}</strong>
          {[5, 15, 30].map(minutes => <button type="button" key={minutes}
            aria-label={'Bắt đầu đồng hồ tập trung ' + minutes + ' phút'}
            onClick={() => update((s, cfg, at) => startPomodoro(selectPhase(s, 'focus', cfg), at),
              { ...settings, focusMin: minutes })}>{minutes} phút</button>)}
        </>}
      </div>, host)}
    <div className="relative shrink-0" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="pomodoro-toggle-btn"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={
          active
            ? `Pomodoro: ${PHASE_LABELS[state.phase]}, còn ${clock}${state.status === 'paused' ? ', đang tạm dừng' : ''}`
            : 'Hẹn giờ Pomodoro'
        }
        title="Đồng hồ Pomodoro"
        onClick={() => setOpen((v) => !v)}
        className={`relative inline-flex items-center justify-center gap-1.5 h-10 min-w-10 rounded-xl px-2 border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
          active ? 'border-border bg-surface-2 lg-solid sm:pr-2.5' : 'border-transparent hover:border-border hover:bg-surface-2'
        }`}
      >
        <TomatoIcon className="h-5 w-5" />
        {!active && <span className="hidden xl:inline text-sm font-medium text-ink-muted">Hẹn giờ</span>}
        {active && (
          // Màn hình hẹp: chỉ hiện chấm báo đang chạy để thanh trên không chật.
          <span
            aria-hidden="true"
            className={`sm:hidden absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${
              state.status === 'paused' ? 'bg-ink-subtle' : isBreak ? 'bg-success' : 'bg-[#E5484D]'
            }`}
          />
        )}
        {active && (
          <span
            className={`hidden sm:inline font-semibold tabular-nums text-sm ${
              state.status === 'paused' ? 'text-ink-muted' : isBreak ? 'text-success' : 'text-ink'
            }`}
          >
            {clock}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          data-testid="pomodoro-panel"
          role="dialog"
          aria-label="Đồng hồ Pomodoro"
          className="lg-solid max-sm:fixed max-sm:inset-x-3 max-sm:top-[68px] sm:absolute sm:right-0 sm:mt-2 sm:w-[320px] max-h-[calc(100dvh-80px)] overflow-y-auto rounded-2xl border border-border-strong bg-surface shadow-(--ds-shadow-overlay) z-50 animate-pop-in"
        >
          <div className="flex items-center gap-2 px-4 pt-4">
            <TomatoIcon className="h-6 w-6" />
            <h2 className="text-[15px] font-semibold text-ink">Pomodoro</h2>
            <span className="ml-auto text-xs text-ink-muted">
              Hôm nay: <strong className="text-ink">{state.todayFocusCount}</strong> phiên
            </span>
          </div>

          <div className="px-4 pt-3">
            <div role="radiogroup" aria-label="Chọn phiên" className="grid grid-cols-3 rounded-xl bg-surface-2 lg-solid p-1">
              {(['focus', 'short', 'long'] as PomodoroPhase[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={state.phase === p}
                  data-testid={`pomodoro-phase-${p}`}
                  onClick={() => update((s, cfg) => selectPhase(s, p, cfg))}
                  className={`h-8 rounded-lg text-[13px] font-medium cursor-pointer transition-colors ${
                    state.phase === p ? 'bg-surface lg-solid text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {PHASE_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center px-4 pt-4">
            <div className="relative h-[132px] w-[132px]">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle cx="60" cy="60" r={RING_R} fill="none" stroke="var(--token-surface-2)" strokeWidth="8" />
                <circle
                  cx="60"
                  cy="60"
                  r={RING_R}
                  fill="none"
                  stroke={isBreak ? 'var(--token-success)' : '#E5484D'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - progress)}
                  style={{ transition: 'stroke-dashoffset 400ms linear' }}
                />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="text-[32px] font-bold tabular-nums leading-none text-ink" data-testid="pomodoro-clock">
                    {clock}
                  </div>
                  <div className="mt-1 text-xs text-ink-muted">{PHASE_LABELS[state.phase]}</div>
                </div>
              </div>
            </div>

            <div className="mt-2 flex items-center gap-1.5" aria-label={`Vòng hiện tại: ${state.roundFocusCount}/${settings.roundsBeforeLong} phiên tập trung`}>
              {Array.from({ length: settings.roundsBeforeLong }, (_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${i < state.roundFocusCount ? 'bg-[#E5484D]' : 'bg-border-strong'}`}
                />
              ))}
            </div>

            <p role="status" aria-live="polite" className="mt-2 min-h-[1.25rem] text-center text-xs text-ink-muted">
              {finishedNotice}
            </p>

            <div className="mt-1 flex w-full items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => update((s, cfg) => resetPomodoro(s, cfg))}
                aria-label="Đặt lại phiên này"
                title="Đặt lại"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border-strong text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="pomodoro-start-btn"
                onClick={() => {
                  setFinishedNotice(null);
                  update((s, _cfg, at) => (s.status === 'running' ? pausePomodoro(s, at) : startPomodoro(s, at)));
                }}
                className="inline-flex h-11 min-w-[132px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                {state.status === 'running' ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" /> Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {state.status === 'paused' ? 'Tiếp tục' : 'Bắt đầu'}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFinishedNotice(null);
                  update((s, cfg, at) => advancePomodoro(s, cfg, at, false));
                }}
                aria-label="Bỏ qua, sang phiên tiếp theo"
                title="Bỏ qua"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border-strong text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 border-t border-border px-4 py-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['focusMin', 'Tập trung', FOCUS_OPTIONS],
                  ['shortMin', 'Nghỉ ngắn', SHORT_OPTIONS],
                  ['longMin', 'Nghỉ dài', LONG_OPTIONS],
                ] as const
              ).map(([key, label, options]) => (
                <label key={key} className="block">
                  <span className="block text-[11px] font-medium text-ink-muted mb-1">{label}</span>
                  <select
                    value={settings[key]}
                    onChange={(e) => changeSetting({ [key]: Number(e.target.value) })}
                    className="lg-solid w-full h-9 rounded-lg border border-border-strong bg-surface px-2 text-sm text-ink cursor-pointer"
                  >
                    {Array.from(new Set([...options, settings[key]]))
                      .sort((a, b) => a - b)
                      .map((m) => (
                        <option key={m} value={m}>
                          {m} phút
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 text-sm text-ink cursor-pointer">
              Tự chạy phiên tiếp theo
              <input
                type="checkbox"
                checked={settings.autoStartNext}
                onChange={(e) => changeSetting({ autoStartNext: e.target.checked })}
                className="h-4 w-4 accent-[var(--token-primary)] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm text-ink cursor-pointer">
              Âm báo khi hết giờ
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => changeSetting({ sound: e.target.checked })}
                className="h-4 w-4 accent-[var(--token-primary)] cursor-pointer"
              />
            </label>
            {typeof window !== 'undefined' && 'Notification' in window && (
              <label className="flex items-center justify-between gap-3 text-sm text-ink cursor-pointer">
                Thông báo trình duyệt khi hết giờ
                <input
                  type="checkbox"
                  data-testid="pomodoro-notify-toggle"
                  checked={browserNotifyEnabled}
                  onChange={(e) => void handleToggleBrowserNotify(e.target.checked)}
                  className="h-4 w-4 accent-[var(--token-primary)] cursor-pointer"
                />
              </label>
            )}
          </div>
        </div>
      )}
    </div>
    </>
  );
}
