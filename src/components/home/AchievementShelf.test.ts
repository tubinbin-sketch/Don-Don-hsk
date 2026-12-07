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
  type Achievement,
  type AchievementStats,
} from '../../utils/achievements';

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
