import test from 'node:test';
import assert from 'node:assert/strict';
import { listeningPairs, sentencePairs } from './wordComparisons';
import { recordingFor, offlineRecordings } from '../../utils/recordingCatalog';

test('Mỗi cặp nghe đối chiếu có hai bản đọc trọn vẹn trong gói ngoại tuyến', () => {
  const keys = new Set<string>();
  for (const pair of listeningPairs) {
    for (const key of pair.keys) {
      assert.ok(!keys.has(key), key);
      keys.add(key);
    }
    for (const [text] of pair.examples) {
      const url = recordingFor(text, 'xiaoxiao');
      assert.ok(url && offlineRecordings.includes(url), text);
    }
  }
  assert.equal(recordingFor('你好吗?', 'yunxi'), recordingFor('你好吗？', 'xiaoxiao'));
  assert.notEqual(recordingFor('你好？', 'yunxi'), recordingFor('你好吗？', 'yunxi'));
});

test('Mỗi câu điền khuyết có đúng một đáp án trong cặp so sánh', () => {
  for (const { words, examples } of sentencePairs) {
    examples.forEach(({ zh }, i) => {
      assert.deepEqual(words.filter(word => zh.includes(word)), [words[i]]);
    });
  }
});
