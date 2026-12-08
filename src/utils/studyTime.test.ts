import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  addStudySeconds,
  IDLE_LIMIT_MS,
  isStudyPath,
  parseStudyTimeLog,
  studyDateKey,
  studyMinutesOn,
  studyMsForTick,
  type StudyTickInput,
} from './studyTime';
import { WelcomeCenter } from '../components/home/WelcomeCenter';

const T0 = 1_000_000;
const tick = (over: Partial<StudyTickInput> = {}): StudyTickInput => ({
  lastTickAt: T0,
  now: T0 + 15_000,
  lastInteractionAt: T0,
  visible: true,
  onStudyPath: true,
  mediaPlaying: false,
  ...over,
});

test('isStudyPath: màn học tính giờ, tra từ / cài đặt / bảng xếp hạng thì không', () => {
  for (const p of ['/hoc', '/flashcard', '/shadowing', '/luyen-tap/ghep-cau', '/bai-tap/abc', '/doc', '/hoc/']) {
    assert.equal(isStudyPath(p), true, p);
  }
  for (const p of ['/', '/tu-dien', '/cai-dat', '/ho-so', '/bang-xep-hang', '/bai-tap/xep-hang', '/hocx', '/giao-vien']) {
    assert.equal(isStudyPath(p), false, p);
  }
});

test('studyMsForTick: đang học và vừa thao tác → tính đủ khoảng', () => {
  assert.equal(studyMsForTick(tick()), 15_000);
});

test('studyMsForTick: rời tab hoặc không ở màn học → 0', () => {
  assert.equal(studyMsForTick(tick({ visible: false })), 0);
  assert.equal(studyMsForTick(tick({ onStudyPath: false })), 0);
  assert.equal(studyMsForTick(tick({ now: T0 })), 0);
});

test('studyMsForTick: ngồi im quá lâu chỉ tính tới mốc hết hạn', () => {
  // Thao tác lần cuối 80 giây trước lần cộng trước → chỉ còn 10 giây hợp lệ.
  assert.equal(studyMsForTick(tick({ lastInteractionAt: T0 - 80_000 })), 10_000);
  // Im lặng lâu hơn giới hạn → 0.
  assert.equal(studyMsForTick(tick({ lastInteractionAt: T0 - IDLE_LIMIT_MS - 1 })), 0);
});

test('studyMsForTick: đang phát video/âm thanh thì không cần chạm màn hình', () => {
  assert.equal(studyMsForTick(tick({ lastInteractionAt: T0 - 10 * 60_000, mediaPlaying: true })), 15_000);
});

test('studyMsForTick: máy ngủ dậy không cộng dồn quá 60 giây một lần', () => {
  assert.equal(studyMsForTick(tick({ now: T0 + 3_600_000, mediaPlaying: true })), 60_000);
});

test('addStudySeconds / studyMinutesOn: cộng theo ngày, làm tròn xuống, giữ 14 ngày', () => {
  let log = addStudySeconds({}, '2026-12-07', 59);
  assert.equal(studyMinutesOn(log, '2026-12-07'), 0);
  log = addStudySeconds(log, '2026-12-07', 61);
  assert.equal(studyMinutesOn(log, '2026-12-07'), 2);
  assert.equal(addStudySeconds(log, '2026-12-07', 0), log);

  let many = {};
  for (let d = 1; d <= 20; d++) many = addStudySeconds(many, `2026-11-${String(d).padStart(2, '0')}`, 60);
  const keys = Object.keys(many).sort();
  assert.equal(keys.length, 14);
  assert.equal(keys[0], '2026-11-07');
});

test('parseStudyTimeLog: dữ liệu hỏng thì bỏ qua', () => {
  assert.deepEqual(parseStudyTimeLog(null), {});
  assert.deepEqual(parseStudyTimeLog('không phải json'), {});
  assert.deepEqual(parseStudyTimeLog('[1,2]'), {});
  assert.deepEqual(parseStudyTimeLog('{"2026-12-07":120,"x":5,"2026-12-08":"9","2026-12-09":-3}'), {
    '2026-12-07': 120,
  });
});

test('studyDateKey: theo giờ máy', () => {
  assert.equal(studyDateKey(new Date(2026, 0, 3, 23, 59)), '2026-01-03');
});

const welcome = (extra: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(WelcomeCenter, {
      greeting: { vi: 'Chào buổi tối', zh: '晚上好', pinyin: 'wǎnshang hǎo' },
      name: 'Bạn',
      currentLevel: 1,
      streakDays: 3,
      freezeCards: 0,
      reviewedToday: 4,
      dailyGoal: 10,
      onSelectGoal: () => {},
      ...extra,
    })
  );

test('WelcomeCenter: hiện phút học thật so với mục tiêu phút', () => {
  const html = welcome({ minutesToday: 12, goalMinutes: 20 });
  assert.match(html, /data-testid="home-welcome-minutes"[^>]*>12\/20 phút/);
});

test('WelcomeCenter: không truyền số phút thì không hiện ô thời gian', () => {
  assert.doesNotMatch(welcome({}), /home-welcome-minutes/);
});

test('WelcomeCenter: thanh tiến độ ghi rõ là mục tiêu từ ôn, khác mục tiêu phút', () => {
  const html = welcome({ minutesToday: 12, goalMinutes: 20 });
  assert.match(html, /Mục tiêu từ ôn hôm nay · 4\/10/);
  assert.match(html, /aria-label="Tiến độ mục tiêu từ ôn hôm nay"/);
  assert.match(welcome({ reviewedToday: 10 }), /Đã đạt mục tiêu từ hôm nay/);
});
