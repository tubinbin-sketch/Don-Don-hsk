import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE_PAGES, foldForSearch, searchPages, searchSite } from './globalSearch';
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

test('tìm theo việc cần làm, mở thẳng bài học và đúng mục trên trang chủ', () => {
  for (const [query, path] of [
    ['học thanh điệu', '/luyen-tap/phan-xa-thanh'],
    ['声调', '/luyen-tap/phan-xa-thanh'],
    ['LUYỆN NÓI hskk', '/luyen-tap/luyen-thi-hskk'],
    ['luyen chu', '/viet-chu'],
    ['ôn thẻ', '/flashcard'],
    ['tiến   độ', '/?muc=tien-do'],
    ['học từ vựng', '/hoc'],
    ['Tra từ và dịch', '/tu-dien'],
    ['học qua tranh', '/?tranh'],
    ['tim tranh', '/?tranh=thu-vien'],
    ['Thư viện tranh', '/?tranh=thu-vien'],
    ['15 phut', '/?muc=buoi-hoc'],
    ['Buổi học hôm nay', '/?muc=buoi-hoc'],
    ['tập trả lời', '/?muc=hoi-thoai'],
    ['phong doc', '/doc'],
    ['reading', '/doc'],
    ['ngu phap', '/van-hoc'],
    ['Ngữ pháp và văn học', '/van-hoc'],
    ['grammar', '/van-hoc'],
    ['văn học', '/van-hoc?muc=van-hoc'],
    ['nghe chép', '/chinh-ta'],
    ['học cùng', '/phong-hoc'],
    ['điền từ', '/luyen-tap/dien-tu'],
    ['chấm bài viết', '/luyen-tap/cham-viet-ai'],
    ['luyện tập', '/luyen-tap/chon-bai'],
    ['Bai luyen nhanh', '/luyen-tap/chon-bai'],
    ['thi thu hsk', '/luyen-tap'],
    ['Luyện thi HSK', '/luyen-tap'],
    ['luyen de HSK4', '/luyen-tap/sach/4'],
    ['HSK 6', '/luyen-tap/sach/6'],
  ]) assert.equal(run(query).pages[0]?.path, path, query);
});

test('ô tìm chung và hai gợi ý trên điện thoại mở đúng gia sư và nhập vai 3D', () => {
  for (const [path, queries] of [
    ['/?muc=gia-su', ['Gia sư cá nhân', 'gia su', 'AI  CHỮA CÂU', 'chua cau', 'ôn từ sai', 'đặt câu với AI']],
    ['/shadowing?city=beijing', ['Nhập vai 3D', 'nhap vai', 'hội thoại 3D', '3D', 'gọi món', 'nghe va dap']],
  ] as const) {
    for (const query of queries) {
      assert.equal(run(query).pages[0]?.path, path, query);
      assert.equal(searchPages(query, false, 2)[0]?.path, path, query);
    }
  }
});

test('các từ khóa dùng chung vẫn ưu tiên bài viết HSK và mục hội thoại cũ', () => {
  assert.deepEqual(searchPages('đặt câu', false, 2).map(p => p.id), ['practice-writing', 'tutor']);
  assert.equal(searchPages('hội thoại')[0]?.id, 'shadowing-todaii');
  assert.equal(searchPages('ghép câu')[0]?.id, 'practice-builder');
  assert.equal(searchPages('nhập vai trò giáo viên').length, 0);
});

test('tên tính năng không khớp nhầm từ trong từ khác hay số cấp không có', () => {
  assert.deepEqual(run('on the').pages.map(p => p.id), ['flashcard']);
  assert.equal(run('HSK 7').pages.length, 0);
  assert.equal(run('水').pages.length, 0);
  assert.equal(run('声').pages.length, 0);
  assert.equal(run('thanh di').pages[0]?.id, 'practice-tones');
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
