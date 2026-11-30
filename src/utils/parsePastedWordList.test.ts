import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePastedWordList } from './notebooksAndTopics';

test('splits on newlines, commas and spaces; dedupes; strips pinyin', () => {
  assert.deepEqual(parsePastedWordList('你好\n谢谢, 再见，你好\n学习 xuéxí'), ['你好', '谢谢', '再见', '学习']);
});

test('ignores lines without hanzi', () => {
  assert.deepEqual(parsePastedWordList('hello\n\n  \n朋友'), ['朋友']);
});
