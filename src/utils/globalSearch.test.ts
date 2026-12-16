import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE_PAGES, foldForSearch, searchSite } from './globalSearch';
import { READING_PASSAGES } from '../data/readingLibrary';

const SLIDES = [
  { hanzi: '你好', pinyin: 'nǐ hǎo', hanViet: 'Nhĩ hảo', meaning: 'xin chào' },
  { hanzi: '温暖', pinyin: 'wēn nuǎn', hanViet: 'Ôn noãn', meaning: 'ấm áp' },
  { hanzi: '温柔', pinyin: 'wēn róu', hanViet: 'Ôn nhu', meaning: 'dịu dàng' },
];

const run = (query: string, includeTeacher = false) =>
  searchSite({ query, slides: SLIDES, passages: READING_PASSAGES, includeTeacher });

test('foldForSearch bỏ dấu tiếng Việt và pinyin', () => {
  assert.equal(foldForSearch('  Ôn   TẬP đường '), 'on tap duong');
  assert.equal(foldForSearch('wēn nuǎn'), 'wen nuan');
});

test('tìm trang theo tên hoặc từ khóa, không cần dấu', () => {
  assert.deepEqual(
    run('flashcard').pages.map((p) => p.id),
    ['flashcard']
  );
  assert.ok(run('on tap').pages.some((p) => p.id === 'flashcard'));
  assert.ok(run('viết chữ').pages.some((p) => p.id === 'writing'));
  assert.equal(run('thanh dieu').pages[0].path, '/luyen-tap/phan-xa-thanh');
  assert.equal(run('hskk').pages[0].path, '/luyen-tap/luyen-thi-hskk');
  assert.ok(run('youtube').pages.some((p) => p.id === 'shadowing-video'));
});

test('trang giáo viên chỉ hiện khi được phép', () => {
  assert.equal(run('soan bai').pages.length, 0);
  assert.ok(run('soan bai', true).pages.some((p) => p.id === 'teacher-builder'));
});

test('tìm từ bài học bằng chữ Hán, pinyin liền hoặc nghĩa', () => {
  assert.deepEqual(
    run('温').lessonWords.map((w) => w.index),
    [1, 2]
  );
  assert.deepEqual(
    run('温暖').lessonWords.map((w) => w.index),
    [1]
  );
  assert.equal(run('wennuan').lessonWords[0]?.index, 1);
  assert.equal(run('am ap').lessonWords[0]?.index, 1);
  assert.equal(run('nhi hao').lessonWords[0]?.index, 0);
});

test('tìm bài đọc theo tác giả và câu thơ', () => {
  assert.ok(run('ly bach').passages.length > 0);
  assert.ok(run('李白').passages.length > 0);
  assert.ok(run('静夜思').passages.length > 0);
  assert.ok(run('床前').passages.length > 0);
});

test('câu rỗng không trả kết quả; mỗi nhóm có giới hạn', () => {
  assert.deepEqual(run('   '), { pages: [], lessonWords: [], passages: [] });
  const many = searchSite({ query: 'a', slides: SLIDES, passages: READING_PASSAGES, includeTeacher: true, limitPerGroup: 2 });
  assert.ok(many.pages.length <= 2 && many.lessonWords.length <= 2 && many.passages.length <= 2);
});

test('mọi trang có đường dẫn bắt đầu bằng / và id không trùng', () => {
  const ids = new Set(SITE_PAGES.map((p) => p.id));
  assert.equal(ids.size, SITE_PAGES.length);
  for (const p of SITE_PAGES) assert.ok(p.path.startsWith('/'), p.id);
});
