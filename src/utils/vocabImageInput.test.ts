import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedImageUrl } from './vocabImageInput';

const origin = 'https://don-don-hsk.vercel.app';

test('cho phép ảnh cùng trang và các nguồn HTTPS trong img-src', () => {
  for (const value of [
    '', '/illustrations/travel.webp', origin + '/test.jpg',
    'https://upload.wikimedia.org/abc.jpg', 'https://lh3.googleusercontent.com/abc',
    'https://www.gstatic.com/image.png', 'https://i.ytimg.com/vi/a/photo.jpg',
  ]) assert.equal(isAllowedImageUrl(value, origin), true, value);
});

test('chặn nguồn ảnh ngoài CSP, kể cả tên gần giống, sai cổng và liên kết thiếu giao thức', () => {
  for (const value of [
    '//other.example/img.png', 'https://upload.wikimedia.org.evil.example/photo.png',
    'https://img.upload.wikimedia.org/photo.png', 'https://upload.wikimedia.org@other.example/img',
    'https://upload.wikimedia.org:8080/img', 'http://upload.wikimedia.org/photo',
    'https://googleusercontent.com/photo', 'javascript:alert(0)', 'not a URL',
  ]) assert.equal(isAllowedImageUrl(value, origin), false, value);
});
