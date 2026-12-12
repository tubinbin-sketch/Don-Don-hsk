import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRowsForLevel, expandRows, gradeSheet, sanitizeAnalysis } from './personalExam';
import { sanitizeSharedExamInput } from './sharedExam';

test('HSK 3.0 manual sheets follow the CTI written samples for levels 1–3', () => {
  const one = expandRows(defaultRowsForLevel(1, '3.0'));
  const two = expandRows(defaultRowsForLevel(2, '3.0'));
  const three = expandRows(defaultRowsForLevel(3, '3.0'));
  assert.deepEqual([one.length, two.length, three.length], [40, 60, 70]);
  assert.deepEqual(one[0].letters, ['A', 'B', 'C']);
  assert.equal(one[10].letters.at(-1), 'F');
  assert.equal(two[54].letters.at(-1), 'F');
  assert.deepEqual(two.slice(55).map((q) => [q.n, q.type]), [56, 57, 58, 59, 60].map((n) => [n, 'text']));
  assert.equal(three[59].letters.at(-1), 'C');
  assert.deepEqual(three.slice(60).map((q) => q.type), Array(10).fill('text'));
  assert.deepEqual(three.filter((q) => q.reviewOnly).map((q) => q.n), [66, 67, 68, 69, 70]);
  assert.equal(expandRows(defaultRowsForLevel(2, '2.0'))[0].type, 'judge');
  assert.equal(expandRows(defaultRowsForLevel(4, '3.0')).length, 40);
});

test('AI output with no rows gets the level template; provided ranges and questions are preserved', () => {
  const [fallback, parsed] = sanitizeAnalysis({
    tests: [
      { level: 2, version: '3.0', startPage: 2, endPage: 4 },
      { level: 2, version: '3.0', startPage: 5, endPage: 8, rows: [{ from: 1, to: 15, type: 'judge' }] },
    ],
  }, 8);
  assert.deepEqual([fallback.startPage, fallback.endPage, expandRows(fallback.rows).length], [2, 4, 60]);
  assert.deepEqual([parsed.startPage, parsed.endPage, expandRows(parsed.rows).length], [5, 8, 15]);
});

test('Level 3 sentence writing is self-reviewed, even if a shared exam provides a reference key', () => {
  const rows = defaultRowsForLevel(3, '3.0');
  const answers = Array<string | null>(70).fill(null);
  answers[60] = '好';
  answers[65] = '我明天去';
  const shared = sanitizeSharedExamInput({ fileId: 'sample', level: 3, version: '3.0', rows, answers });
  assert.ok(shared);
  const result = gradeSheet(expandRows(shared.rows), shared.answers, { 61: '好', 66: '明天我去' });
  assert.equal(result.gradable, 1);
  assert.equal(result.correct, 1);
  assert.equal(result.byNumber[66], null);
});

test('AI-imported Level 3 writing keeps characters scorable and all reference sentences ungraded', () => {
  for (const suppliedType of ['text', 'choice']) {
    const [exam] = sanitizeAnalysis({
      tests: [{
        level: 3, version: '3.0',
        rows: [
          { from: 61, to: 65, type: 'text' },
          { from: 66, to: 70, type: suppliedType, options: 4 },
        ],
        answers: '好 ? ? ? ? 我今天去学校 ? ? ? ?',
      }],
    });
    assert.equal(exam.answers[65], '我今天去学校');
    const questions = expandRows(exam.rows, exam);
    assert.deepEqual(questions.filter((q) => q.reviewOnly).map((q) => [q.n, q.type]), [[66, 'text'], [67, 'text'], [68, 'text'], [69, 'text'], [70, 'text']]);
    const result = gradeSheet(questions, exam.answers, { 61: '好', 66: '今天我去学校' });
    assert.equal(result.byNumber[61], true);
    assert.equal(result.byNumber[66], null);
    assert.equal(result.gradable, 1);
  }

  const rows = [{ from: 61, to: 70, type: 'text' as const, options: 0 }];
  const spanning = expandRows(rows, { version: '3.0', level: 3 });
  assert.deepEqual(spanning.filter((q) => !q.reviewOnly).map((q) => q.n), [61, 62, 63, 64, 65]);
  assert.ok(expandRows(rows, { version: '2.0', level: 3 }).every((q) => !q.reviewOnly));
  assert.ok(expandRows(rows, { version: '3.0', level: 4 }).every((q) => !q.reviewOnly));
});
