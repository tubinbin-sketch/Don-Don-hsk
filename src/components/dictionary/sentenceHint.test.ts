import test from 'node:test';
import assert from 'node:assert/strict';
import { sentenceHint } from './sentenceHint';

test('require the target word in context before offering a tutor draft', () => {
  for (const text of ['', '我喜欢茶', '学习！', '学习 学习', '学习123']) assert.ok(sentenceHint('学习', text));
  assert.equal(sentenceHint('学习', '我在学 习汉语。'), '');
  assert.equal(sentenceHint('好', '你好！'), '');
});
