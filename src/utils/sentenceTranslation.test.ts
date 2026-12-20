import test from 'node:test';
import assert from 'node:assert/strict';
import { findLessonTranslation, translateSentence } from './sentenceTranslation';
import { sentenceNotes } from './sentenceNotes';

test('Câu chọn lựa giữ đúng động từ, từ nối, thứ tự và chiều dịch', async () => {
  for (const [chinese, vietnamese] of [
    ['你喝茶还是喝咖啡？', 'Bạn uống trà hay uống cà phê?'],
    ['你想喝咖啡还是奶茶？', 'Bạn muốn uống cà phê hay trà sữa?'],
    ['你喜欢吃米饭还是面条？', 'Bạn thích ăn cơm hay mì?'],
    ['你想去上海还是北京？', 'Bạn muốn đến Thượng Hải hay Bắc Kinh?'],
    ['果汁或者咖啡都可以。', 'Nước ép hoặc cà phê đều được.'],
    ['包子或者面包都可以。', 'Bánh bao hoặc bánh mì đều được.'],
  ]) {
    const signal = new AbortController().signal;
    const result = await translateSentence(chinese, 'zh-vi', [], signal);
    assert.equal(result.vietnamese, vietnamese);
    assert.ok(result.structure?.includes(chinese.includes('还是') ? '还是 · hay' : '或者 · hoặc'));
    assert.match(result.pinyin, /háishi|huòzhě/);
    assert.equal((await translateSentence(vietnamese, 'vi-zh', [], signal)).chinese, chinese);
  }
  assert.equal(findLessonTranslation(' 你 喝 茶 还是 咖啡 ? ', 'zh-vi', [])?.vietnamese, 'Bạn uống trà hay cà phê?');
});

test('Ghép đủ câu đã biết và từ chối đoán câu thiếu nghĩa', () => {
  const zh = '你喝茶还是咖啡？茶或者咖啡都可以。';
  const vi = 'Bạn uống trà hay cà phê?\nTrà hoặc cà phê đều được.';
  const result = findLessonTranslation(zh, 'zh-vi', []);
  assert.equal(result?.vietnamese, vi);
  assert.equal(findLessonTranslation(vi, 'vi-zh', [])?.chinese.replace('\n', ''), zh);
  assert.equal(findLessonTranslation('只要你来, 我就去', 'zh-vi', [])?.vietnamese, 'Chỉ cần bạn đến là tôi sẽ đi.');
  for (const unknown of ['你喝茶还是咖啡？这句不在词库里。', '你不喝茶还是咖啡？', '你吃茶还是咖啡？', '你喝茶还是咖啡还是水？', '你去上海还是吃米饭？']) {
    assert.equal(findLessonTranslation(unknown, 'zh-vi', []), null, unknown);
  }
});

test('Phân biệt chọn lựa, gợi ý, trạng thái không đổi và hai loại điều kiện', () => {
  for (const [chinese, pattern] of [
    ['你喝茶还是喝咖啡？', 'A 还是 B'], ['你喝咖啡还是茶', 'A 还是 B'],
    ['你还是早点睡吧。', '还是…吧'], ['他还是不明白。', '还是 · vẫn'],
    ['茶或者咖啡都可以。', 'A 或者 B'], ['只要你来，我就去。', '只要…就…'],
    ['只有你来，我才去。', '只有…才…'],
  ]) {
    const notes = sentenceNotes(chinese);
    assert.equal(notes[0].pattern, pattern);
    assert.ok(notes[0].examples?.length);
    for (const e of notes[0].examples ?? []) assert.equal(findLessonTranslation(e.zh, 'zh-vi', [])?.vietnamese, e.vi);
  }
  assert.ok(!sentenceNotes('你还是不喜欢吗？').some(n => n.pattern === 'A 还是 B'));
  assert.ok(!sentenceNotes('因为今天下雨了。我们所以这样做。').some(n => n.pattern.includes('因为')));
  assert.match(sentenceNotes('无论天气好还是不好，他都坚持跑步。')[0].pattern, /无论/);
});

test('Hủy lượt cũ trước khi trả cả bản dịch có sẵn', async () => {
  await assert.rejects(translateSentence('我想喝茶。', 'zh-vi', [], AbortSignal.abort()), { name: 'AbortError' });
});

test('Tách từ trong cùng đoạn phân biệt ba nghĩa của 还是 mà không đổi thẻ gốc', async () => {
  const { segmentChineseParagraph } = await import('./sentenceSegmenter');
  const entry = { hanzi: '还是', pinyin: 'hái shi', meaning: 'vẫn (như trước)' };
  const client = { lookupExactByHanzi: async (word: string) => word === '还是' ? entry : null };
  const result = await segmentChineseParagraph('你喝茶还是咖啡？他还是不明白。你还是早点睡吧。还是',
    client as Parameters<typeof segmentChineseParagraph>[1]);
  assert.deepEqual(result.tokens.filter(t => t.text === '还是').map(t => t.meaning),
    ['hay', 'vẫn', 'nên … thì hơn', 'vẫn (như trước)']);
  assert.equal(entry.meaning, 'vẫn (như trước)');
});
