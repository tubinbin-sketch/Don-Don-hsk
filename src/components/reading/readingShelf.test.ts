import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { READING_PASSAGES } from '../../data/readingLibrary';
import { readingCover, readingShelf } from './readingShelf';

function results(tim = '', cap = '', loai = '') {
  return readingShelf(new URLSearchParams({ tim, cap, loai })).list;
}

test('Tìm bài theo chữ Hán, tên tiếng Việt không dấu và tác giả', () => {
  for (const name of ['小猫', ' MEO con   mua ca ', 'Mèo con']) {
    assert.deepEqual(results(name).map(p => p.id), ['truyen-xiao-mao-mai-yu']);
  }
  assert.ok(results('ly bach').some(p => p.title === '静夜思'));
  assert.ok(results('lac duong').some(p => p.title === '迷路'));
});

test('Bộ lọc tìm theo từng cấp HSK, kể cả bài thuộc hai cấp', () => {
  for (let level = 1; level <= 6; level++) {
    const expected = READING_PASSAGES.filter(p => p.levels.includes(level));
    assert.deepEqual(results('HSK' + level), expected);
    assert.deepEqual(results('hsk ' + level), expected);
  }
  assert.deepEqual(results('HSK 1', 'so-cap', 'truyen-ngan').map(p => p.id), ['truyen-xiao-mao-mai-yu']);
  assert.equal(results('HSK 1', 'cao-cap', 'tho-duong').length, 0);
});

test('Không mất bài khi mở liên kết cũ và tất cả tranh bìa đều có tệp cục bộ', () => {
  assert.deepEqual(results('', 'cu', 'cu'), READING_PASSAGES);
  for (const p of READING_PASSAGES) {
    assert.ok(existsSync('public' + readingCover(p)), p.id);
  }
});
