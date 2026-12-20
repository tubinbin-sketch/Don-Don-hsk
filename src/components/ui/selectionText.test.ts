import test from 'node:test';
import assert from 'node:assert/strict';
import { offersSelectionLookup, selectedHanzi } from './selectionText';

test('Tra nhanh nhận chữ Hán giản thể, phồn thể và cụm ngắn kể cả khi có dấu câu ở cuối', () => {
  assert.equal(selectedHanzi(' 银 行。 '), '银行');
  assert.equal(selectedHanzi('銀行'), '銀行');
  assert.equal(selectedHanzi('你喝咖啡还是茶？'), '你喝咖啡还是茶');
  assert.equal(selectedHanzi('𠮷'.repeat(12)), '𠮷'.repeat(12));
});

test('Không chuyển đoạn văn, chữ trộn, đường dẫn hoặc dữ liệu nhập sang tra nhanh', () => {
  for (const input of ['', ' ', '120', '您好，我是李', '你好\n银行', '汉语 hàn yǔ', '你\u200b好',
    'https://hanzii.net/', '我的密码123', '我'.repeat(13)]) {
    assert.equal(selectedHanzi(input), null, input);
  }
});

test('Chỉ bật ở trang học, tránh bài thi, lớp, tài khoản và nơi có tính năng tra riêng', () => {
  for (const path of ['/hoc', '/flashcard/', '/van-hoc', '/viet-chu', '/luyen-viet', '/chinh-ta']) {
    assert.equal(offersSelectionLookup(path, ''), true, path);
  }
  assert.equal(offersSelectionLookup('/', '?tranh=1'), true);
  for (const path of ['/luyen-tap', '/bai-tap/1', '/phong-hoc', '/ho-so', '/tu-dien', '/doc', '/shadowing', '/hoc/admin']) {
    assert.equal(offersSelectionLookup(path, '?tranh=1'), false, path);
  }
  assert.equal(offersSelectionLookup('/', ''), false);
});
