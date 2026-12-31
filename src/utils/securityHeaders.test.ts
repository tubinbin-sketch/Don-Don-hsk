import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_SECURITY_POLICY } from '../../server/securityHeaders';
import { anthropicModelChain, geminiModelChain, parseModelList } from '../../server/services/aiModelConfig';

test('CSP: không cho script nội tuyến, không cho nhúng trang, chặn plugin', () => {
  const scriptSrc = CONTENT_SECURITY_POLICY.split('; ').find((d) => d.startsWith('script-src ')) || '';
  assert.ok(scriptSrc.includes("'self'"));
  assert.ok(!scriptSrc.includes("'unsafe-inline'"));
  assert.ok(!scriptSrc.includes("'unsafe-eval'"));
  assert.ok(CONTENT_SECURITY_POLICY.includes("object-src 'none'"));
  assert.ok(CONTENT_SECURITY_POLICY.includes("frame-ancestors 'self'"));
  assert.ok(CONTENT_SECURITY_POLICY.includes("default-src 'self'"));
});

test('CSP: có đủ nguồn mà ứng dụng đang dùng', () => {
  for (const origin of [
    'https://*.googleapis.com', // Firebase Auth / Firestore / App Check
    'https://*.firebaseapp.com', // cửa sổ đăng nhập Google
    'https://cdn.jsdelivr.net', // dữ liệu nét chữ
    'https://zh.wikipedia.org', // ảnh minh họa
    'https://upload.wikimedia.org',
    'https://fonts.gstatic.com',
    'https://*.sentry.io',
  ]) {
    assert.ok(CONTENT_SECURITY_POLICY.includes(origin), `thiếu ${origin}`);
  }
  assert.match(CONTENT_SECURITY_POLICY, /worker-src 'self' blob:/);
});

test('CSP: cho nhúng trình phát YouTube và ảnh bìa video', () => {
  const directive = (name: string) =>
    CONTENT_SECURITY_POLICY.split('; ').find((d) => d.startsWith(`${name} `)) || '';
  assert.ok(directive('frame-src').includes('https://www.youtube-nocookie.com'));
  assert.ok(directive('img-src').includes('https://i.ytimg.com'));
  assert.ok(!directive('script-src').includes('youtube'), 'trình phát chạy trong iframe, không cần script YouTube');
});

test('CSP trong public/_headers khớp với máy chủ', () => {
  const headers = fs.readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
  assert.ok(headers.includes(`Content-Security-Policy: ${CONTENT_SECURITY_POLICY}`));
});

test('CSP trong vercel.json khớp với máy chủ', () => {
  const config = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const all = config.headers.find((rule) => rule.source === '/(.*)');
  const csp = all?.headers.find((header) => header.key === 'Content-Security-Policy');
  assert.equal(csp?.value, CONTENT_SECURITY_POLICY);
});

test('index.html không có script nội tuyến (sẽ bị CSP chặn)', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const inline = (html.match(/<script(?![^>]*\bsrc=)[^>]*>/g) || []).filter(
    (tag) => !/\btype=["']application\/ld\+json["']/i.test(tag)
  );
  assert.deepEqual(inline, []);
});

test('danh sách model: mặc định, ghi đè bằng biến môi trường, lọc giá trị lạ', () => {
  assert.equal(geminiModelChain('chat', {})[0], 'gemini-3.8-flash');
  assert.equal(geminiModelChain('fast', {})[0], 'gemini-3.5-flash-lite');
  assert.equal(anthropicModelChain('chat', {})[0], 'claude-sonnet-5-5');
  assert.equal(anthropicModelChain('fast', {})[0], 'claude-haiku-5-5');

  assert.deepEqual(geminiModelChain('chat', { GEMINI_CHAT_MODELS: ' a-1 , b-2 ' }), ['a-1', 'b-2']);
  assert.deepEqual(geminiModelChain('fast', { GEMINI_MODELS: 'x-1' }), ['x-1']);
  assert.deepEqual(anthropicModelChain('chat', { CLAUDE_MODELS: 'c-1,c-2' }), ['c-1', 'c-2']);
  // Biến một-model cũ được thử trước, không lặp lại.
  assert.deepEqual(
    anthropicModelChain('chat', { ANTHROPIC_CHAT_MODEL: 'c-2', CLAUDE_MODELS: 'c-1,c-2' }),
    ['c-2', 'c-1']
  );
  assert.deepEqual(parseModelList('ok-1, bad model!, ,ok.2'), ['ok-1', 'ok.2']);
  // Danh sách rỗng hoặc toàn giá trị hỏng thì quay về mặc định.
  assert.equal(geminiModelChain('chat', { GEMINI_CHAT_MODELS: ' , ' })[0], 'gemini-3.8-flash');
});
