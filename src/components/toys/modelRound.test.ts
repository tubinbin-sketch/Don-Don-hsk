import assert from 'node:assert/strict';
import test from 'node:test';
import { PICTURE_TOPICS } from '../../data/pictureWords';
import { objects } from './collection';
import { modelRound } from './modelRound';

test('Đoán từ 3D chọn năm vật mẫu cùng chủ đề và tránh hỏi từ vừa mở', () => {
  for (const opening of objects) {
    const { name, questions } = modelRound(opening);
    const topic = PICTURE_TOPICS.find(group => group.name === name);
    assert.ok(topic?.cards.some(c => c.word === opening.word));
    assert.equal(questions.length, 5);
    assert.equal(new Set(questions.map(q => q.answer.model)).size, 5);
    for (const { answer, choices } of questions) {
      assert.notEqual(answer.word, opening.word);
      assert.ok(answer.file && answer.model && answer.pinyin && answer.meaning);
      assert.equal(choices.filter(c => c === answer).length, 1);
      assert.equal(new Set(choices.map(c => c.word)).size, 4);
    }
  }
});

test('Ôn lại một câu sai vẫn có đủ bốn lựa chọn và đúng vật mẫu', () => {
  const opening = objects[0];
  const { answer } = modelRound(opening).questions[1];
  const { questions } = modelRound(opening, [answer]);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].answer, answer);
  assert.equal(questions[0].choices.length, 4);
  assert.ok(questions[0].choices.includes(answer));
});
