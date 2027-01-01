import test from 'node:test';
import assert from 'node:assert/strict';
import { objectWords } from './objectLabels';

test('group similar breeds, suppress weak matches and leave unknown photos unlabelled', () => {
  const scores = new Float32Array(1000);
  scores[999] = .6;
  scores[954] = .01;
  assert.deepEqual(objectWords(scores), []);
  scores[207] = .05;
  scores[208] = .05;
  scores[282] = .08;
  assert.deepEqual(objectWords(scores), ['狗', '猫']);
});
