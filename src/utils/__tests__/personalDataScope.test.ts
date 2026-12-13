import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyKeys, learnerKey } from '../learnerStorage';
import { selectExportKeys, selectResetKeys } from '../personalDataScope';

const keys = [
  'hanu_student_srs_mistake_book_v2_UID_A',
  'hanu_student_srs_mistake_book_v2_UID_B',
  'hanu_student_learned_slides_v2_UID_A',
  'hanu_student_learned_slides_v2_UID_B',
  'hanu_classroom_students_roster_v2',
  'hanu_daily_study_progress_v1',
  'dondon_learning_profile_v1',
  'hanu_theme',
  'other_app_key',
];

test('export only includes the current learner namespaced keys', () => {
  const out = selectExportKeys(keys, 'UID_A');
  assert.ok(out.includes('hanu_student_srs_mistake_book_v2_UID_A'));
  assert.ok(out.includes('hanu_student_learned_slides_v2_UID_A'));
  assert.ok(!out.some((k) => k.endsWith('UID_B')));
  assert.ok(!out.includes('hanu_classroom_students_roster_v2'));
  assert.ok(!out.includes('other_app_key'));
});

test('reset never removes another account data or class rosters', () => {
  const out = selectResetKeys(keys, 'UID_A');
  assert.ok(out.includes('hanu_student_srs_mistake_book_v2_UID_A'));
  assert.ok(!out.some((k) => k.endsWith('UID_B')));
  assert.ok(!out.includes('hanu_classroom_students_roster_v2'));
  assert.ok(!out.includes('hanu_theme'));
});

test('without an owner id no namespaced key is exported or removed', () => {
  assert.ok(!selectExportKeys(keys, '').some((k) => k.includes('UID_')));
  assert.ok(!selectResetKeys(keys, '  ').some((k) => k.includes('UID_')));
});

test('a shared device keeps weekly logs and daily progress separate for guests and accounts', () => {
  const all = dailyKeys.flatMap(base => [base, learnerKey(base, 'A'), learnerKey(base, 'B')]);
  for (const fn of [selectExportKeys, selectResetKeys]) {
    assert.deepEqual(fn(all, 'An', 'A'), dailyKeys.map(base => learnerKey(base, 'A')));
    assert.deepEqual(fn(all, 'An'), dailyKeys);
  }
});
