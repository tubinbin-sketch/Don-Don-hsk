import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDictionaryIndex,
  frequentWords,
  levelLabel,
  normalizePinyinQuery,
  posLabels,
  relatedWords,
  searchDictionary,
  stripDiacritics,
  type RawDictRow,
} from './dictionarySearch';

const ROWS: RawDictRow[] = [
  ['温暖', 'wēn nuǎn', 'ôn noãn', 3, 'ấm áp', 'an,a,v', '氵', 2753, '溫暖'],
  ['暖和', 'nuǎn huo', 'noãn hòa', 3, 'ấm áp; dễ chịu', 'a', '日', 6600, ''],
  ['温度', 'wēn dù', 'ôn độ', 4, 'nhiệt độ', 'n', '氵', 2100, ''],
  ['水', 'shuǐ', 'thủy', 1, 'nước', 'n', '水', 300, ''],
  ['开水', 'kāi shuǐ', 'khai thủy', 2, 'nước đun sôi', 'n', '廿', 4000, ''],
  ['爱好', 'ài hào', 'ái hảo', 1, 'thích; sở thích', 'n,v', '爫', 4902, '愛好'],
  ['朋友', 'péng you', 'bằng hữu', 1, 'bạn bè', 'n', '月', 900, ''],
];
const index = buildDictionaryIndex(ROWS);

test('bỏ dấu pinyin và tiếng Việt', () => {
  assert.equal(stripDiacritics('wēn nuǎn'), 'wen nuan');
  assert.equal(stripDiacritics('ôn noãn'), 'on noan');
  assert.equal(stripDiacritics('Đường'), 'duong');
  assert.equal(stripDiacritics('nǚ'), 'nu');
  assert.equal(normalizePinyinQuery('nv'), 'nu');
  assert.equal(normalizePinyinQuery('nuoc'), 'nuoc');
});

test('tra bằng chữ Hán: khớp đúng đứng đầu', () => {
  const hits = searchDictionary(index, '温暖');
  assert.equal(hits[0].entry.hanzi, '温暖');
  assert.equal(hits[0].matchedOn, 'hanzi');
});

test('tra bằng một chữ thì ra các từ chứa chữ đó', () => {
  const found = searchDictionary(index, '温').map((h) => h.entry.hanzi);
  assert.ok(found.includes('温暖'));
  assert.ok(found.includes('温度'));
});

test('tra bằng chữ phồn thể', () => {
  assert.equal(searchDictionary(index, '愛好')[0].entry.hanzi, '爱好');
});

test('tra bằng pinyin có dấu, không dấu và liền nhau', () => {
  for (const q of ['wēn nuǎn', 'wen nuan', 'wennuan']) {
    assert.equal(searchDictionary(index, q)[0].entry.hanzi, '温暖', q);
  }
});

test('tra bằng pinyin viết tắt chữ đầu', () => {
  assert.equal(searchDictionary(index, 'py')[0].entry.hanzi, '朋友');
});

test('tra bằng âm Hán Việt, có dấu hoặc không', () => {
  assert.equal(searchDictionary(index, 'ôn noãn')[0].entry.hanzi, '温暖');
  assert.equal(searchDictionary(index, 'on noan')[0].entry.hanzi, '温暖');
  assert.equal(searchDictionary(index, 'thuy')[0].entry.hanzi, '水');
});

test('tra bằng nghĩa tiếng Việt, có dấu hoặc không', () => {
  assert.equal(searchDictionary(index, 'nước')[0].entry.hanzi, '水');
  const hits = searchDictionary(index, 'am ap').map((h) => h.entry.hanzi);
  assert.ok(hits.includes('温暖'));
  assert.ok(hits.includes('暖和'));
});

test('từ thông dụng và cấp thấp được ưu tiên', () => {
  const hits = searchDictionary(index, 'shui').map((h) => h.entry.hanzi);
  assert.equal(hits[0], '水');
});

test('lọc theo cấp HSK', () => {
  const hits = searchDictionary(index, 'nuan', { levels: [3] });
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => h.entry.level === 3));
});

test('giới hạn số kết quả', () => {
  assert.ok(searchDictionary(index, '水', { limit: 1 }).length <= 1);
});

test('ô trống thì không trả kết quả', () => {
  assert.deepEqual(searchDictionary(index, '   '), []);
});

test('từ ghép liên quan dùng chung chữ, không lặp lại chính nó', () => {
  const related = relatedWords(index, '温暖').map((e) => e.hanzi);
  assert.ok(!related.includes('温暖'));
  assert.ok(related.includes('温度'));
  assert.ok(related.includes('暖和'));
});

test('gợi ý từ thông dụng theo cấp, bỏ từ một chữ', () => {
  const words = frequentWords(index, 1, 5).map((e) => e.hanzi);
  assert.ok(words.includes('朋友'));
  assert.ok(!words.includes('水'));
});

test('nhãn cấp và từ loại bằng tiếng Việt', () => {
  assert.equal(levelLabel(3), 'HSK 3');
  assert.equal(levelLabel(7), 'HSK 7-9');
  assert.deepEqual(posLabels(['n', 'v']), ['danh từ', 'động từ']);
  assert.deepEqual(posLabels(['a', 'an']), ['tính từ', 'tính từ làm danh từ']);
});

test('gõ "v" thay cho "ü" vẫn tra được', async () => {
  const data = (await import('../data/dictionary/hskDictionary.json', {
    with: { type: 'json' },
  })) as unknown as { default: { entries: RawDictRow[] } };
  const real = buildDictionaryIndex(data.default.entries);
  assert.equal(searchDictionary(real, 'nv')[0].entry.hanzi, '女');
  assert.equal(searchDictionary(real, 'lvshi')[0].entry.hanzi, '律师');
});

test('tra được trong kho thật, đủ cấp 1 đến 7-9', async () => {
  const data = (await import('../data/dictionary/hskDictionary.json', {
    with: { type: 'json' },
  })) as unknown as { default: { entries: RawDictRow[] } };
  const real = buildDictionaryIndex(data.default.entries);
  assert.ok(real.entries.length > 10000, `có ${real.entries.length} từ`);
  const levels = new Set(real.entries.map((e) => e.level));
  for (const lv of [1, 2, 3, 4, 5, 6, 7]) assert.ok(levels.has(lv), `thiếu cấp ${lv}`);
  assert.equal(searchDictionary(real, '汉语')[0].entry.hanzi, '汉语');
  assert.equal(searchDictionary(real, 'xuexi')[0].entry.hanzi, '学习');
  assert.ok(searchDictionary(real, 'hoc tap').length > 0);
  assert.ok(real.entries.every((e) => e.pinyin.length > 0));
  // Âm Hán Việt và nghĩa tiếng Việt gần như đủ cho toàn kho.
  const withHanViet = real.entries.filter((e) => e.hanViet).length;
  const withMeaning = real.entries.filter((e) => e.meaning).length;
  assert.ok(withHanViet / real.entries.length > 0.99);
  assert.ok(withMeaning / real.entries.length > 0.99);
});
