import test from 'node:test';
import { strict as assert } from 'node:assert';
import { toneTargets } from './toneTargets';

test('Tách âm luyện riêng khỏi cách đọc trong câu, kể cả pinyin đã ghi biến điệu', () => {
  for (const written of ['nǐ hǎo', 'ní hǎo', 'ni3 hao3']) {
    const [ni, hao] = toneTargets('你好！', written);
    assert.equal(ni.citation, 'nǐ');
    assert.equal(ni.reading, 'ní');
    assert.equal(ni.label, 'Thanh 2');
    assert.equal(hao.label, 'Thanh 3');
  }
  assert.deepEqual(toneTargets('不是一个', 'bù shì yī gè').map(x => x.reading), ['bú', 'shì', 'yí', 'gè']);
});

test('Phân biệt nửa thanh ba, chỗ ngắt và thanh nhẹ', () => {
  assert.equal(toneTargets('北京', 'běijīng')[0].label, 'Nửa thanh 3');
  assert.equal(toneTargets('北，京', 'běi, jīng')[0].label, 'Thanh 3');
  assert.equal(toneTargets('看一看', 'kàn yī kàn')[1].label, 'Thanh nhẹ');
  assert.equal(toneTargets('好吗', 'hǎo ma')[1].listenOnly, true);
  assert.equal(toneTargets('看一看', 'kàn yī kàn')[1].listenOnly, false);
});

test('Bỏ qua phiên âm thiếu, lệch số chữ hoặc hoàn toàn không ghi thanh', () => {
  for (const input of ['', 'nǐ', 'ni hao']) assert.deepEqual(toneTargets('你好', input), []);
  assert.equal(toneTargets('吗', 'ma5')[0].label, 'Thanh nhẹ');
});
