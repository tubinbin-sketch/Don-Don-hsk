import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeDictation } from './dictationGrading';

test('exact match ignoring punctuation scores 100', () => {
  assert.equal(gradeDictation('我吃了饭。', '我吃了饭').score, 100);
});

test('missing character is marked and lowers score', () => {
  const g = gradeDictation('我吃了饭', '我吃饭');
  assert.deepEqual(g.expected.map((c) => c.ok), [true, true, false, true]);
  assert.equal(g.score, 86);
});

test('empty answer scores 0', () => {
  assert.equal(gradeDictation('你好', '').score, 0);
});
