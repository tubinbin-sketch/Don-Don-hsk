import assert from 'node:assert/strict';
import test from 'node:test';
import { dailyPictureIndex, PICTURE_TOPICS, PICTURE_WORDS } from '../data/pictureWords';
import { exchanges } from '../data/wordUsage';
import { pictureRound } from './pictureQuiz';
import { findLessonTranslation } from './sentenceTranslation';
import { sentenceNotes } from './sentenceNotes';
import { loadDictionary } from './loadDictionary';

test('Tra được từng thẻ tranh và từng từ trong các cặp dễ nhầm bằng từ điển gọn', async () => {
  const { byHanzi } = await loadDictionary();
  const words = [...PICTURE_WORDS.map(c => c.word), ...exchanges.flatMap(item => item.words)];
  for (const word of words) {
    const entry = byHanzi.get(word);
    assert.ok(entry?.pinyin && entry.meaning, word);
  }
});

test('Một chu kỳ đi qua đúng mỗi thẻ một lần, ổn định trong ngày', () => {
  const days = PICTURE_WORDS.map((_, i) => dailyPictureIndex(new Date(2026, 1, i + 1)));
  assert.equal(new Set(days).size, PICTURE_WORDS.length);
  assert.equal(days[0], dailyPictureIndex(new Date(2026, 1, 1, 23, 59)));
  assert.equal(days[0], dailyPictureIndex(new Date(2026, 1, PICTURE_WORDS.length + 1)));
});

test('Mỗi chủ đề tạo 5 câu khác nhau với đúng một đáp án, ôn lại chỉ các từ đã chọn sai', () => {
  for (const cards of [...PICTURE_TOPICS.map(t => t.cards), PICTURE_WORDS]) {
    const round = pictureRound(cards);
    assert.equal(round.length, 5);
    assert.equal(new Set(round.map(q => q.answer.word)).size, 5);
    for (const { answer, choices } of round) {
      assert.equal(choices.length, 4);
      assert.equal(new Set(choices.map(c => c.word)).size, 4);
      assert.ok(choices.every(c => cards.includes(c)));
      assert.equal(choices.filter(c => c.word === answer.word).length, 1);
    }
    const missed = [round[0].answer, round[2].answer];
    assert.deepEqual(new Set(pictureRound(cards, missed).map(q => q.answer)), new Set(missed));
  }
});

test('Dịch hai chiều các câu dưới tranh và hội thoại ngoại tuyến, kèm Pinyin', () => {
  for (const line of [...PICTURE_WORDS.map(c => c.example), ...exchanges.flatMap(e => e.lines)]) {
    const result = findLessonTranslation(line.hanzi, 'zh-vi', []);
    assert.equal(result?.vietnamese, line.meaning, line.hanzi);
    assert.equal(result?.pinyin, line.pinyin, line.hanzi);
    assert.equal(findLessonTranslation(line.meaning, 'vi-zh', [])?.chinese, line.hanzi);
  }
});

test('Gợi ý mẫu câu phân biệt vị trí với hành động đang diễn ra và bỏ qua từ trùng một chữ', () => {
  assert.match(sentenceNotes('我在学校。')[0].pattern, /Địa điểm/);
  assert.match(sentenceNotes('她在学习中文。')[0].pattern, /正在/);
  assert.match(sentenceNotes('虽然下雨了，但是我还想去。')[0].pattern, /虽然/);
  assert.match(sentenceNotes('我们一起去旅行吧！')[0].pattern, /一起/);
  assert.deepEqual(sentenceNotes('但是他现在很忙。'), []);
});

test('Mỗi thẻ tranh có cả từ và câu ví dụ trong gói nghe ngoại tuyến', async () => {
  const { recordingFor, offlineRecordings } = await import('./recordingCatalog');
  const pack = new Set(offlineRecordings);
  for (const card of PICTURE_WORDS) {
    for (const voice of ['xiaoxiao', 'yunxi'] as const) {
      const word = recordingFor(card.word, voice, card.pinyin);
      const example = recordingFor(card.example.hanzi, voice);
      assert.ok(word && pack.has(word), card.word);
      assert.ok(example && pack.has(example), card.example.hanzi);
      assert.notEqual(word, example);
    }
  }
});
