import test from 'node:test';
import assert from 'node:assert/strict';
import { getMnemonicsForWord, loadPersonalNotebooks } from './notebooksAndTopics';

test('người mới chưa có sổ tay nào thì danh sách trống, không dựng sổ mẫu', () => {
  assert.deepEqual(loadPersonalNotebooks(), []);
});

test('chưa ai gửi mẹo nhớ thì để trống, không dựng bài viết và lượt bình chọn giả', () => {
  for (const word of ['词典', '温暖', '银行']) {
    assert.deepEqual(getMnemonicsForWord(word), [], `${word} vẫn còn mẹo nhớ dựng sẵn`);
  }
});
