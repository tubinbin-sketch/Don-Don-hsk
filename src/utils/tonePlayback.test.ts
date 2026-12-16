import test from 'node:test';
import assert from 'node:assert/strict';
import { tonePlaybackText } from './tonePlayback';

test('context-dependent readings are played in the original word or sentence', () => {
  assert.equal(tonePlaybackText('音乐', '乐', 'yuè'), '音乐');
  assert.equal(tonePlaybackText('银行', '行', 'háng'), '银行');
  assert.equal(tonePlaybackText('聪明', '明', 'ming'), '聪明');
  assert.equal(tonePlaybackText('一杯水', '一', 'yì'), '一杯水');
  assert.equal(tonePlaybackText('不是', '不', 'bú'), '不是');
  assert.equal(tonePlaybackText('你好', '你', 'ní'), '你好');
  assert.equal(tonePlaybackText('请给我一杯水。', '杯', 'bēi'), '请给我一杯水。');
});

test('a matching isolated reading still plays the individual sound', () => {
  assert.equal(tonePlaybackText('请喝茶。', '茶', 'chá'), '茶');
  assert.equal(tonePlaybackText('水', '水', 'shuǐ'), '水');
  assert.equal(tonePlaybackText('明天', '明', 'Míng'), '明');
});
