import test from 'node:test';
import assert from 'node:assert/strict';
import { sentencePuzzle } from './sentencePuzzle';

test('keep the target intact and offer a different order even with repeated context', () => {
  for (const text of ['我学习汉语。', '学习中文！', '一起学习', '我喜欢我']) {
    const word = text.includes('学习') ? '学习' : '喜欢';
    const p = sentencePuzzle(text, word)!;
    assert.ok(p.tiles.includes(word));
    assert.notEqual(p.tiles.join(''), p.answer);
    assert.equal(p.tiles.at(-1) + p.tiles.slice(0,-1).join(''), p.answer);
  }
});
test('skip unsuitable examples', () => {
  for (const text of ['学习。','在家。','学习，学习。','我学习A','学习再学习','我学习，明天考试。'])
    assert.equal(sentencePuzzle(text,'学习'), null);
});
