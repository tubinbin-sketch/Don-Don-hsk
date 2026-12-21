import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupIntent, lookupDestination } from '../lookupIntent';

test('ordinary Hanzi, pinyin and Vietnamese glosses stay in the dictionary', () => {
  for (const query of ['', '你好', '中国人', '一心一意', 'zhongguoren', 'ci2 dian3', 'wen nuan', 'điện thoại', 'hoc tap', 'nhà vệ sinh']) {
    assert.equal(lookupIntent(query).kind, 'word', query);
  }
});
test('detects both directions and allows correcting an ambiguous phrase', () => {
  for (const query of ['我想喝茶', '你好吗', '明天见！', '你好。', '我爱你', '今天晚上吃什么', 'Tôi đang học', 'Tôi muốn uống trà', 'Cảm ơn!']) {
    assert.equal(lookupIntent(query).kind, 'sentence', query);
  }
  assert.equal(lookupIntent('今天晚上吃什么', 'word').kind, 'word');
  assert.equal(lookupIntent('học tập', 'sentence').kind, 'sentence');
  assert.equal(lookupIntent('我'.repeat(261), 'sentence').kind, 'paragraph');
  assert.equal(lookupIntent('a'.repeat(261)).kind, 'invalid');
});
test('a video share takes precedence over Chinese punctuation and translation', () => {
  for (const [platform, link] of [
    ['youtube', 'https://youtu.be/9bZkp7q19f0'],
    ['youtube', 'youtube.com/shorts/9bZkp7q19f0'],
    ['douyin', '我们一起喝茶。 https://v.douyin.com/Abcd123/'],
    ['xiaohongshu', '今天吃什么？ http://xhslink.com/o/abcdef'],
  ]) assert.deepEqual(lookupIntent(link, 'sentence'), { kind: 'video', platform });
});
test('unsupported and incomplete links cannot be sent for translation', () => {
  for (const link of ['https://youtube.com/', '请看！ https://example.org/for-me', 'https://douyin.com.example.com/video/12345678', 'www.xhslink.com']) {
    assert.equal(lookupIntent(link, 'sentence').kind, 'invalid', link);
  }
});

test('only dictionary words go in the shared search URL', () => {
  assert.equal(lookupDestination('温暖').path, '/tu-dien?q=' + encodeURIComponent('温暖'));
  for (const input of ['我想喝茶。', 'https://www.xiaohongshu.com/explore/abcde?xsec_token=private']) {
    assert.deepEqual(lookupDestination(input), { path: '/tu-dien', state: { lookup: input } });
  }
});

test('short questions route to translation without swallowing dictionary entries', () => {
  for (const query of ['好吗', '好嗎', '忙吗', '对不对', '會不會', '要不要', '好不好', '有没有', '有沒有']) {
    assert.equal(lookupIntent(query).kind, 'sentence', query);
    assert.equal(lookupIntent(query, 'word').kind, 'word');
    assert.deepEqual(lookupDestination(' ' + query + ' '), { path: '/tu-dien', state: { lookup: query } });
  }
  for (const query of ['吗', '干吗', '動不動', '动不动', '好不容易', '可以', '好奇']) {
    assert.equal(lookupIntent(query).kind, 'word', query);
  }
});
