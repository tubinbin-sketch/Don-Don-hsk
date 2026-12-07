import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localDateKey,
  maybeSendStreakReminder,
  shouldSendStreakReminder,
  streakReminderContent,
  type StreakReminderContent,
  type StreakReminderInput,
} from './streakReminder';
import { normalizeLearningProfile } from './learningRecommendationEngine';

const EVENING = new Date(2026, 11, 7, 19, 30);
const BASE: StreakReminderInput = {
  enabled: true,
  permission: 'granted',
  streakDays: 5,
  studiedToday: false,
  now: EVENING,
  reminderHour: 18,
  lastSentDateKey: null,
};

test('localDateKey: theo giờ máy, đủ hai chữ số', () => {
  assert.equal(localDateKey(new Date(2026, 0, 3, 23, 59)), '2026-01-03');
  assert.equal(localDateKey(EVENING), '2026-12-07');
});

test('shouldSendStreakReminder: gửi khi đủ điều kiện', () => {
  assert.equal(shouldSendStreakReminder(BASE), true);
});

test('shouldSendStreakReminder: không gửi khi đã học hôm nay hoặc chuỗi = 0', () => {
  assert.equal(shouldSendStreakReminder({ ...BASE, studiedToday: true }), false);
  assert.equal(shouldSendStreakReminder({ ...BASE, streakDays: 0 }), false);
});

test('shouldSendStreakReminder: chưa bật, chưa cho phép, chưa tới giờ → không gửi', () => {
  assert.equal(shouldSendStreakReminder({ ...BASE, enabled: false }), false);
  assert.equal(shouldSendStreakReminder({ ...BASE, permission: 'default' }), false);
  assert.equal(shouldSendStreakReminder({ ...BASE, permission: 'denied' }), false);
  assert.equal(shouldSendStreakReminder({ ...BASE, permission: 'unsupported' }), false);
  assert.equal(shouldSendStreakReminder({ ...BASE, reminderHour: 20 }), false);
});

test('shouldSendStreakReminder: mỗi ngày một lần, sang ngày mới nhắc lại', () => {
  assert.equal(shouldSendStreakReminder({ ...BASE, lastSentDateKey: '2026-12-07' }), false);
  assert.equal(shouldSendStreakReminder({ ...BASE, lastSentDateKey: '2026-12-06' }), true);
});

test('streakReminderContent: nói rõ chuỗi và thời gian còn lại', () => {
  assert.deepEqual(streakReminderContent(5, EVENING), {
    title: 'Giữ chuỗi 5 ngày học',
    body: 'Học hôm nay để giữ chuỗi 5 ngày — hôm nay còn 4 giờ.',
  });
});

function fakeDeps(initial: string | null, result: boolean | Error) {
  let stored = initial;
  const sent: StreakReminderContent[] = [];
  return {
    sent,
    get stored() {
      return stored;
    },
    deps: {
      readLastSent: () => stored,
      writeLastSent: (k: string) => {
        stored = k || null;
      },
      notify: async (c: StreakReminderContent) => {
        sent.push(c);
        if (result instanceof Error) throw result;
        return result;
      },
    },
  };
}

const { lastSentDateKey: _omit, ...INPUT } = BASE;

test('maybeSendStreakReminder: gửi một lần rồi ghi ngày đã gửi', async () => {
  const f = fakeDeps(null, true);
  assert.equal(await maybeSendStreakReminder(INPUT, f.deps), true);
  assert.equal(f.stored, '2026-12-07');
  assert.equal(await maybeSendStreakReminder(INPUT, f.deps), false);
  assert.equal(f.sent.length, 1);
});

test('maybeSendStreakReminder: đã học / chuỗi 0 thì không gọi notify', async () => {
  const f = fakeDeps(null, true);
  await maybeSendStreakReminder({ ...INPUT, studiedToday: true }, f.deps);
  await maybeSendStreakReminder({ ...INPUT, streakDays: 0 }, f.deps);
  assert.equal(f.sent.length, 0);
  assert.equal(f.stored, null);
});

test('maybeSendStreakReminder: gửi hỏng thì trả lại dấu cũ để thử lại', async () => {
  const f = fakeDeps('2026-12-06', new Error('boom'));
  assert.equal(await maybeSendStreakReminder(INPUT, f.deps), false);
  assert.equal(f.stored, '2026-12-06');
  const g = fakeDeps(null, false);
  assert.equal(await maybeSendStreakReminder(INPUT, g.deps), false);
  assert.equal(g.stored, null);
});

test('hồ sơ học: nhắc bằng thông báo mặc định tắt, chỉ bật khi đúng true', () => {
  assert.equal(normalizeLearningProfile({}).streakReminderNotify, false);
  assert.equal(normalizeLearningProfile({ streakReminderNotify: true }).streakReminderNotify, true);
  assert.equal(
    normalizeLearningProfile({ streakReminderNotify: 'yes' as unknown as boolean }).streakReminderNotify,
    false
  );
});

test('streakReminderContent: còn thẻ đóng băng thì thêm câu nói rõ', () => {
  assert.equal(
    streakReminderContent(5, EVENING, 2).body,
    'Học hôm nay để giữ chuỗi 5 ngày — hôm nay còn 4 giờ. Lỡ hôm nay sẽ tự dùng 1 thẻ đóng băng (còn 2 thẻ).'
  );
  assert.equal(streakReminderContent(5, EVENING, 0).body, streakReminderContent(5, EVENING).body);
});

test('maybeSendStreakReminder: còn thẻ đóng băng vẫn gửi nhắc, kèm thông tin thẻ', async () => {
  const f = fakeDeps(null, true);
  assert.equal(await maybeSendStreakReminder({ ...INPUT, freezeCards: 1 }, f.deps), true);
  assert.match(f.sent[0].body, /còn 1 thẻ/);
});
