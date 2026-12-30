import assert from 'node:assert/strict';
import test from 'node:test';
import { PICTURE_TOPICS, PICTURE_WORDS } from '../data/pictureWords';
import { searchPictures } from './pictureSearch';
import { getPinyinTone, splitPinyinSyllables } from './pinyinSyllables';

test('Thư viện giữ thứ tự các chủ đề, chỉ trả về thẻ trong chủ đề đã chọn', () => {
  const words = (q: string, topic?: string) => searchPictures(q, topic).map(m => m.card.word);
  assert.deepEqual(words('   '), PICTURE_WORDS.map(c => c.word));
  for (const topic of PICTURE_TOPICS) {
    assert.deepEqual(words('', topic.name), topic.cards.map(c => c.word));
  }
  assert.deepEqual(words('táo', 'Đi lại'), []);
  assert.deepEqual(words('qua tao', 'Ăn uống'), ['苹果']);
  assert.deepEqual(words('---'), []);
  assert.deepEqual(words('1'), []);
  assert.deepEqual(words('ping2guo1'), []);
  assert.deepEqual(words('abc!'), []);
  assert.equal(words('水')[0], '水');
  assert.ok(words('水').includes('喝水'));
});

test('Gõ chữ Hán, phồn thể, âm có dấu, số thanh hoặc tiếng Việt không dấu đều tìm được tranh', () => {
  for (const [word, queries] of [
    ['苹果', ['蘋果', 'ping guo', 'Píngguǒ', 'ping2guo3', ' QUẢ   TÁO ']],
    ['学习', ['學習', 'xue xi', 'xue2 xi2', 'học tập'.normalize('NFD')]],
    ['旅行', ['LÜ XING', 'lv3xing2', 'lu:3 xing2', 'di du lich']],
    ['自行车', ['自行車', 'xe dap', 'zixingche']],
    ['打篮球', ['打籃球']],
    ['面条', ['麵條']],
  ] as const) {
    for (const q of queries) assert.equal(searchPictures(q)[0]?.card.word, word, q);
  }
  for (const card of PICTURE_WORDS) {
    const numbered = splitPinyinSyllables(card.pinyin).map(s =>
      s.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g, '').normalize('NFC') + getPinyinTone(s)).join('');
    for (const q of [card.word, card.pinyin, numbered, card.meaning]) {
      assert.ok(searchPictures(q).some(m => m.card === card), card.word + ' · ' + q);
    }
  }
});
