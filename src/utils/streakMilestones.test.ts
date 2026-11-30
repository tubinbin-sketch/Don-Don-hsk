import test from 'node:test';
import assert from 'node:assert/strict';
import { streakMilestoneProgress } from './streakMilestones';

test('no streak points to first milestone', () => {
  const p = streakMilestoneProgress(0);
  assert.equal(p.next?.days, 3);
  assert.equal(p.remaining, 3);
  assert.equal(p.percent, 0);
});

test('between milestones measures from last reached', () => {
  const p = streakMilestoneProgress(5);
  assert.equal(p.reached.length, 1);
  assert.equal(p.next?.days, 7);
  assert.equal(p.percent, 50);
});

test('past last milestone is complete', () => {
  const p = streakMilestoneProgress(150);
  assert.equal(p.next, null);
  assert.equal(p.percent, 100);
});
