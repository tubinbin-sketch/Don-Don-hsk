import test from 'node:test';
import assert from 'node:assert/strict';
import type { VocabSlide } from '../../data/chineseData';
import {
  buildLearningPath,
  countActiveDaysLastWeek,
  estimateMinutes,
  findNextUnlearned,
  formatVietnameseDate,
  parseHskLevel,
} from '../dashboardSummary';

const w = (id: string, hskLevel: string, learned: boolean) =>
  ({ id, hskLevel, learned } as unknown as VocabSlide);

test('parseHskLevel accepts common labels and rejects out-of-range', () => {
  assert.equal(parseHskLevel('HSK 3'), 3);
  assert.equal(parseHskLevel('hsk6'), 6);
  assert.equal(parseHskLevel('HSK 7'), null);
  assert.equal(parseHskLevel(''), null);
});

test('new learner: no level is marked done, first level with words is current', () => {
  const p = buildLearningPath([w('a', 'HSK 1', false), w('b', 'HSK 2', false)]);
  assert.equal(p.currentLevel, 1);
  assert.equal(p.learnedWords, 0);
  assert.deepEqual(p.levels.map((l) => l.status), ['current', 'upcoming', 'empty', 'empty', 'empty', 'empty']);
});

test('a level is done only when every word in it is learned', () => {
  const p = buildLearningPath([w('a', 'HSK 1', true), w('b', 'HSK 1', true), w('c', 'HSK 2', true), w('d', 'HSK 2', false)]);
  assert.equal(p.levels[0].status, 'done');
  assert.equal(p.levels[1].status, 'current');
  assert.equal(p.currentLevel, 2);
});

test('empty word set yields no current level and no fake progress', () => {
  const p = buildLearningPath([]);
  assert.equal(p.currentLevel, null);
  assert.equal(p.totalWords, 0);
  assert.ok(p.levels.every((l) => l.status === 'empty'));
});

test('findNextUnlearned skips learned words and wraps around', () => {
  const s = [w('a', 'HSK 1', false), w('b', 'HSK 1', true), w('c', 'HSK 1', true)];
  assert.equal(findNextUnlearned(s, 1)?.index, 0);
  assert.equal(findNextUnlearned([w('a', 'HSK 1', true)], 0), null);
  assert.equal(findNextUnlearned([], 0), null);
});

test('estimateMinutes never goes negative', () => {
  assert.equal(estimateMinutes(-3), 0);
  assert.equal(estimateMinutes(5), 10);
});

test('countActiveDaysLastWeek counts only the trailing 7 days', () => {
  const today = new Date(2026, 10, 26);
  assert.equal(countActiveDaysLastWeek(['2026-11-26', '2026-11-20', '2026-11-19'], today), 2);
  assert.equal(countActiveDaysLastWeek(undefined, today), 0);
});

test('formatVietnameseDate', () => {
  assert.equal(formatVietnameseDate(new Date(2026, 10, 26)), 'Thứ Năm, 26/11/2026');
});

import { buildTodayPlan, lastSevenDays } from '../dashboardSummary';

test('new learner plan: nothing marked done except an empty SRS queue', () => {
  const p = buildTodayPlan({ reviewedToday: 0, dailyGoal: 10, dueCount: 0, completedActivityTypes: [] });
  assert.deepEqual(p.map((x) => x.completed), [false, true, false, false]);
});

test('plan items complete only from recorded activity', () => {
  const p = buildTodayPlan({ reviewedToday: 12, dailyGoal: 10, dueCount: 3, completedActivityTypes: ['writing', 'video'] });
  const by = Object.fromEntries(p.map((x) => [x.id, x.completed]));
  assert.equal(by.vocab, true);
  assert.equal(by.srs, false);
  assert.equal(by.writing, true);
  assert.equal(by.shadowing, false);
});

test('lastSevenDays ends today and flags active days', () => {
  const d = lastSevenDays(['2026-11-27', '2026-11-25'], new Date(2026, 10, 27));
  assert.equal(d.length, 7);
  assert.equal(d[6].isToday, true);
  assert.equal(d[6].active, true);
  assert.equal(d[4].active, true);
  assert.equal(d[5].active, false);
});
