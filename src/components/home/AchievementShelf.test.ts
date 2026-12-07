import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AchievementShelf, NextAchievementCard, StreakWarningCard } from './AchievementShelf';
import {
  computeAchievements,
  nextAchievement,
  streakWarning,
  timeLeftLabel,
  msUntilNextStreakCheck,
  normalizeReminderHour,
  freezeCardHint,
  STREAK_REMINDER_HOUR_OPTIONS,
  type Achievement,
  type AchievementStats,
} from '../../utils/achievements';
import {
  DEFAULT_LEARNING_PROFILE,
  normalizeLearningProfile,
} from '../../utils/learningRecommendationEngine';

const NOON = new Date(2026, 11, 7, 12, 0);
const EVENING = new Date(2026, 11, 7, 19, 30);

const EMPTY: AchievementStats = {
  streakDays: 0,
  learnedWords: 0,
  reviewedToday: 0,
  dailyGoal: 20,
  questsDone: 0,
  questsTotal: 3,
};
const SOME: AchievementStats = { ...EMPTY, streakDays: 4, learnedWords: 12, reviewedToday: 5 };

const render = (props: Parameters<typeof AchievementShelf>[0]) =>
  renderToStaticMarkup(createElement(AchievementShelf, props));

/** Tìm phần tử đầu tiên khớp điều kiện trong cây element (không cần DOM). */
function findElement(node: ReactNode, match: (el: ReactElement<any>) => boolean): ReactElement<any> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElement(child, match);
      if (hit) return hit;
    }
    return null;
  }
  if (!isValidElement<any>(node)) return null;
  if (match(node)) return node;
  return findElement((node as ReactElement<any>).props.children, match);
}

test('0 huy hiệu → thẻ huy hiệu gần nhất nổi bật', () => {
  const html = render({ stats: EMPTY, now: NOON, onAction: () => {} });
  assert.match(html, /data-testid="achievement-next" data-prominent="true"/);
  assert.match(html, /Huy hiệu gần nhất/);
});

test('đã có huy hiệu → thẻ gọn', () => {
  const html = render({ stats: SOME, now: NOON, onAction: () => {} });
  assert.match(html, /data-testid="achievement-next" data-prominent="false"/);
  assert.doesNotMatch(html, /Huy hiệu gần nhất/);
});

test('nút trên thẻ gọi onAction với đúng huy hiệu', () => {
  const next = nextAchievement(computeAchievements(SOME)) as Achievement;
  const calls: Achievement[] = [];
  const tree = NextAchievementCard({ next, prominent: false, onAction: (a) => calls.push(a) });
  const button = findElement(tree, (el) => el.props['data-testid'] === 'achievement-next-action');
  assert.ok(button, 'phải có nút hành động');
  button.props.onClick();
  assert.deepEqual(calls, [next]);
});

test('không có onAction thì không hiện nút', () => {
  assert.doesNotMatch(render({ stats: SOME, now: NOON }), /achievement-next-action/);
});

test('sau 18h chưa học → cảnh báo giữ chuỗi thay cho thẻ huy hiệu', () => {
  const html = render({ stats: SOME, studiedToday: false, now: EVENING, onAction: () => {} });
  assert.match(html, /Học hôm nay để giữ chuỗi 4 ngày/);
  assert.doesNotMatch(html, /data-testid="achievement-next"/);
});

test('đã học hôm nay hoặc còn sớm → vẫn là thẻ huy hiệu', () => {
  assert.doesNotMatch(render({ stats: SOME, studiedToday: true, now: EVENING }), /giữ chuỗi/);
  assert.doesNotMatch(render({ stats: SOME, studiedToday: false, now: NOON }), /giữ chuỗi/);
});

test('nút trên thẻ cảnh báo gọi onAction', () => {
  let called = 0;
  const tree = StreakWarningCard({ message: 'x', onAction: () => called++ });
  const button = findElement(tree, (el) => el.type === 'button');
  assert.ok(button);
  button.props.onClick();
  assert.equal(called, 1);
});

test('streakWarning: chỉ cảnh báo khi có chuỗi, chưa học và từ 18h', () => {
  assert.equal(streakWarning(5, false, EVENING), 'Học hôm nay để giữ chuỗi 5 ngày');
  assert.equal(streakWarning(5, false, new Date(2026, 11, 7, 18, 0)), 'Học hôm nay để giữ chuỗi 5 ngày');
  assert.equal(streakWarning(5, false, new Date(2026, 11, 7, 17, 59)), null);
  assert.equal(streakWarning(5, true, EVENING), null);
  assert.equal(streakWarning(0, false, EVENING), null);
});

test('thẻ cảnh báo ghi rõ còn bao nhiêu giờ tới nửa đêm', () => {
  const html = render({ stats: SOME, studiedToday: false, now: EVENING, onAction: () => {} });
  assert.match(html, /Hôm nay còn 4 giờ/);
});

test('timeLeftLabel: làm tròn xuống, dưới 1 giờ nói rõ', () => {
  assert.equal(timeLeftLabel(new Date(2026, 11, 7, 18, 0)), 'còn 6 giờ');
  assert.equal(timeLeftLabel(EVENING), 'còn 4 giờ');
  assert.equal(timeLeftLabel(new Date(2026, 11, 7, 23, 15)), 'còn dưới 1 giờ');
});

test('msUntilNextStreakCheck: trước 18h hẹn đúng 18:00, sau đó hẹn đầu giờ kế', () => {
  assert.equal(msUntilNextStreakCheck(new Date(2026, 11, 7, 17, 50)), 10 * 60_000);
  assert.equal(msUntilNextStreakCheck(NOON), 6 * 3_600_000);
  assert.equal(msUntilNextStreakCheck(EVENING), 30 * 60_000);
  // 23:30 → 00:00 hôm sau, để qua ngày mới thì tính lại.
  assert.equal(msUntilNextStreakCheck(new Date(2026, 11, 7, 23, 30)), 30 * 60_000);
});

test('streakWarning: giờ nhắc tự chọn thay cho 18h', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 7, h, m);
  assert.equal(streakWarning(5, false, at(20, 59), 21), null);
  assert.equal(streakWarning(5, false, at(21), 21), 'Học hôm nay để giữ chuỗi 5 ngày');
  assert.equal(streakWarning(5, false, at(16), 16), 'Học hôm nay để giữ chuỗi 5 ngày');
  // Đã học / chuỗi 0 thì giờ nào cũng không nhắc.
  assert.equal(streakWarning(5, true, at(22), 16), null);
  assert.equal(streakWarning(0, false, at(22), 16), null);
});

test('msUntilNextStreakCheck: hẹn đúng giờ nhắc tự chọn', () => {
  assert.equal(msUntilNextStreakCheck(NOON, 20), 8 * 3_600_000);
  assert.equal(msUntilNextStreakCheck(EVENING, 20), 30 * 60_000);
  // Đã qua giờ nhắc → đầu giờ kế tiếp như trước.
  assert.equal(msUntilNextStreakCheck(new Date(2026, 11, 7, 21, 15), 20), 45 * 60_000);
});

test('normalizeReminderHour: giá trị hỏng quay về 18h', () => {
  assert.equal(normalizeReminderHour(21), 21);
  assert.equal(normalizeReminderHour(0), 0);
  for (const bad of [undefined, null, '20', 24, -1, 19.5, NaN]) {
    assert.equal(normalizeReminderHour(bad), 18, String(bad));
  }
  assert.ok((STREAK_REMINDER_HOUR_OPTIONS as readonly number[]).includes(18));
});

test('hồ sơ học: lưu giờ nhắc, mặc định 18h cho hồ sơ cũ', () => {
  assert.equal(DEFAULT_LEARNING_PROFILE.streakReminderHour, 18);
  assert.equal(normalizeLearningProfile({}).streakReminderHour, 18);
  assert.equal(normalizeLearningProfile({ streakReminderHour: 20 }).streakReminderHour, 20);
  assert.equal(
    normalizeLearningProfile({ streakReminderHour: 99 as number }).streakReminderHour,
    18
  );
});

test('kệ thành tích theo giờ nhắc: 19:30 với giờ nhắc 21h chưa cảnh báo, 20h thì có', () => {
  assert.doesNotMatch(
    render({ stats: SOME, studiedToday: false, now: EVENING, reminderHour: 21 }),
    /giữ chuỗi/
  );
  assert.match(
    render({ stats: SOME, studiedToday: false, now: new Date(2026, 11, 7, 20, 5), reminderHour: 20 }),
    /Học hôm nay để giữ chuỗi 4 ngày/
  );
});

test('freezeCardHint: còn thẻ thì nói rõ, hết thẻ thì im', () => {
  assert.equal(freezeCardHint(1), 'Lỡ hôm nay sẽ tự dùng 1 thẻ đóng băng (còn 1 thẻ)');
  assert.equal(freezeCardHint(2), 'Lỡ hôm nay sẽ tự dùng 1 thẻ đóng băng (còn 2 thẻ)');
  assert.equal(freezeCardHint(0), null);
  assert.equal(freezeCardHint(-1), null);
  assert.equal(freezeCardHint(NaN), null);
});

test('thẻ cảnh báo: còn thẻ đóng băng thì ghi rõ, vẫn nhắc học', () => {
  const html = render({ stats: SOME, studiedToday: false, now: EVENING, freezeCards: 1, onAction: () => {} });
  assert.match(html, /Học hôm nay để giữ chuỗi 4 ngày/);
  assert.match(html, /data-testid="achievement-streak-freeze"/);
  assert.match(html, /còn 1 thẻ/);
  assert.match(html, /achievement-streak-warning-action/);
  assert.doesNotMatch(
    render({ stats: SOME, studiedToday: false, now: EVENING, freezeCards: 0 }),
    /achievement-streak-freeze/
  );
});
