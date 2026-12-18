import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HanziiLookup, hanziiWordUrl } from './HanziiLookup';

test('Hanzii opens a Vietnamese word entry by choice with no referrer', () => {
  assert.equal(hanziiWordUrl(' 银行 '), 'https://hanzii.net/search/word/%E9%93%B6%E8%A1%8C?hl=vi');
  assert.equal(hanziiWordUrl('銀行'), 'https://hanzii.net/search/word/%E9%8A%80%E8%A1%8C?hl=vi');
  const link = renderToStaticMarkup(createElement(HanziiLookup, { word: '音乐' }));
  assert.match(link, /rel="noopener noreferrer"/);
  assert.match(link, /target="_blank"/);
  assert.match(link, /Tra trên Hanzii/);
});

test('Do not link free text, query arguments, paragraphs, emails, URLs or malformed input', () => {
  for (const word of ['', 'đi học', '../词', '词?a=1', '你好吗？', '你好\n谢谢', '中'.repeat(17), 'https://example.org', 'a@b.org']) {
    assert.equal(hanziiWordUrl(word), null);
    assert.equal(renderToStaticMarkup(createElement(HanziiLookup, { word })), '');
  }
});
