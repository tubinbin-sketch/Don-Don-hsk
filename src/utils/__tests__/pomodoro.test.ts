import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_POMODORO_SETTINGS,
  advancePomodoro,
  createPomodoroState,
  formatClock,
  pausePomodoro,
  remainingMs,
  resetPomodoro,
  sanitizeSettings,
  selectPhase,
  startPomodoro,
  tickPomodoro,
} from '../pomodoro';

const S = DEFAULT_POMODORO_SETTINGS;
const T0 = new Date(2026, 10, 17, 9, 0, 0).getTime();

test('pomodoro: bắt đầu, tạm dừng, chạy tiếp giữ đúng thời gian còn lại', () => {
  let st = createPomodoroState(S, T0);
  assert.equal(remainingMs(st, T0), 25 * 60_000);
  st = startPomodoro(st, T0);
  assert.equal(remainingMs(st, T0 + 60_000), 24 * 60_000);
  st = pausePomodoro(st, T0 + 60_000);
  // Tạm dừng thì thời gian đứng yên.
  assert.equal(remainingMs(st, T0 + 10 * 60_000), 24 * 60_000);
  st = startPomodoro(st, T0 + 10 * 60_000);
  assert.equal(remainingMs(st, T0 + 11 * 60_000), 23 * 60_000);
});

test('pomodoro: hết giờ tập trung thì sang nghỉ ngắn và đếm phiên', () => {
  let st = startPomodoro(createPomodoroState(S, T0), T0);
  const before = tickPomodoro(st, S, T0 + 24 * 60_000);
  assert.equal(before.finished, null);
  const done = tickPomodoro(st, S, T0 + 25 * 60_000);
  assert.equal(done.finished, 'focus');
  st = done.state;
  assert.equal(st.phase, 'short');
  assert.equal(st.status, 'idle');
  assert.equal(st.todayFocusCount, 1);
  assert.equal(remainingMs(st, T0 + 25 * 60_000), 5 * 60_000);
});

test('pomodoro: sau 4 phiên tập trung thì nghỉ dài, xong nghỉ dài thì đếm lại vòng', () => {
  let st = createPomodoroState(S, T0);
  const phases: string[] = [];
  for (let i = 0; i < 8; i++) {
    st = advancePomodoro(st, S, T0, true);
    phases.push(st.phase);
  }
  assert.deepEqual(phases, ['short', 'focus', 'short', 'focus', 'short', 'focus', 'long', 'focus']);
  assert.equal(st.roundFocusCount, 0);
  assert.equal(st.todayFocusCount, 4);
});

test('pomodoro: bỏ qua phiên tập trung thì không tính vào số phiên đã học', () => {
  const st = advancePomodoro(createPomodoroState(S, T0), S, T0, false);
  assert.equal(st.phase, 'short');
  assert.equal(st.todayFocusCount, 0);
});

test('pomodoro: tự chạy phiên tiếp khi bật', () => {
  const settings = { ...S, autoStartNext: true };
  const st = advancePomodoro(createPomodoroState(settings, T0), settings, T0, true);
  assert.equal(st.status, 'running');
  assert.equal(remainingMs(st, T0 + 60_000), 4 * 60_000);
});

test('pomodoro: sang ngày mới thì đếm lại số phiên hôm nay', () => {
  let st = advancePomodoro(createPomodoroState(S, T0), S, T0, true);
  assert.equal(st.todayFocusCount, 1);
  st = selectPhase(st, 'focus', S);
  st = advancePomodoro(st, S, T0 + 24 * 3_600_000, true);
  assert.equal(st.todayFocusCount, 1);
  assert.notEqual(st.dayKey, createPomodoroState(S, T0).dayKey);
});

test('pomodoro: đặt lại, định dạng giờ và làm sạch cài đặt', () => {
  const st = resetPomodoro(pausePomodoro(startPomodoro(createPomodoroState(S, T0), T0), T0 + 5_000), S);
  assert.equal(st.status, 'idle');
  assert.equal(st.remainingMs, 25 * 60_000);
  assert.equal(formatClock(25 * 60_000), '25:00');
  assert.equal(formatClock(61_500), '01:02');
  assert.deepEqual(sanitizeSettings({ focusMin: 0, shortMin: '10', longMin: 999, sound: false }), {
    ...S,
    shortMin: 10,
    sound: false,
  });
});
