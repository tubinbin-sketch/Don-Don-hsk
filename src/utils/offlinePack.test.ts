import assert from 'node:assert/strict';
import test from 'node:test';
import { cacheCompleteVoice, missingPackFiles, waitForOfflineController } from './offlinePack';

const workers = () => Object.assign(new EventTarget(), { controller: null as ServiceWorker | null });

test('Bắt đầu tải ngay khi trình duyệt chuẩn bị xong ở lần mở đầu tiên', async () => {
  const worker = workers();
  const signal = new AbortController().signal;
  const ready = waitForOfflineController(worker, signal, 500);
  worker.dispatchEvent(new Event('controllerchange'));
  worker.controller = {} as ServiceWorker;
  worker.dispatchEvent(new Event('controllerchange'));
  assert.equal(await ready, true);
  assert.equal(await waitForOfflineController(worker, signal), true);
});

test('Dừng tải, hết giờ hoặc máy thiếu hỗ trợ đều không chờ bộ nhớ mãi', async () => {
  const worker = workers();
  const controller = new AbortController();
  const pending = waitForOfflineController(worker, controller.signal);
  controller.abort();
  assert.equal(await pending, false);
  assert.equal(await waitForOfflineController(worker, new AbortController().signal, 1), false);
  worker.controller = {} as ServiceWorker;
  assert.equal(await waitForOfflineController(worker, controller.signal), false);
  assert.equal(await waitForOfflineController(undefined, new AbortController().signal), false);
});

test('Tải tiếp bỏ qua tệp đã lưu và chỉ nhận đúng phiên bản của bản đọc đã sửa', async () => {
  const origin = 'https://study.example';
  const keys = async () => [
    new Request(origin + '/a.mp3'), new Request(origin + '/b.mp3?v=old'),
    new Request('https://elsewhere.example/c.mp3'), new Request(origin + '/d.mp3?v=ok'),
  ];
  const files = ['/a.mp3', '/b.mp3?v=new', '/c.mp3', '/d.mp3?v=ok', '/e.mp3'];
  assert.deepEqual(await missingPackFiles({ keys }, files, origin), ['/b.mp3?v=new', '/c.mp3', '/e.mp3']);
  assert.equal(files.length, 5);
});

const mp3 = (range: string, headers: Record<string, string> = {}) => new Response(new Uint8Array([9, 3, 8, 1]), {
  status: 206,
  headers: { 'content-type': 'audio/mpeg', 'content-range': range, etag: '"track"', ...headers },
});

test('Bộ nhớ đệm nhận bản 200 đầy đủ mà không đọc lại nội dung', async () => {
  const response = new Response('mp3', { headers: { 'Content-Type': 'audio/mpeg' } });
  assert.equal(await cacheCompleteVoice({ response }), response);
  assert.equal(response.bodyUsed, false);
});

test('Tệp MP3 đủ số byte dù máy chủ trả 206 có thể phát lại từ bộ nhớ đệm', async () => {
  const response = mp3('bytes 0-3/4');
  const saved = await cacheCompleteVoice({ response: response.clone() });
  assert.ok(saved);
  assert.equal(saved.status, 200);
  assert.equal(saved.headers.has('Content-Range'), false);
  assert.equal(saved.headers.get('Content-Length'), '4');
  assert.equal(saved.headers.get('Content-Type'), 'audio/mpeg');
  assert.equal(saved.headers.get('ETag'), '"track"');
  assert.equal(response.status, 206);
  assert.deepEqual(await saved.arrayBuffer(), await response.arrayBuffer());
});

test('Không lưu đoạn MP3, dữ liệu thiếu, phản hồi riêng tư hoặc trang lỗi', async () => {
  for (const response of [
    mp3('bytes 0-3/12'), mp3('bytes 8-11/12'), mp3('bytes 0-3/*'), mp3('bytes 1-4/5'),
    mp3('bytes 0-7/8'), mp3('bytes 0-3/4', { 'content-length': '3' }),
    mp3('bytes 0-3/4', { 'cache-control': 'private, max-age=120' }),
    mp3('bytes 0-3/4', { 'content-encoding': 'gzip' }),
    new Response('oops', { status: 404, headers: { 'content-type': 'audio/mpeg' } }),
    new Response('<html>fallback</html>', { headers: { 'content-type': 'text/html' } }),
    new Response('skip', { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } }),
  ]) assert.equal(await cacheCompleteVoice({ response }), null);
  const oversize = mp3('bytes 0-999999/1000000');
  assert.equal(await cacheCompleteVoice({ response: oversize }), null);
  assert.equal(oversize.bodyUsed, false);
});

test('Tệp âm thanh tải dở không làm hỏng worker', async () => {
  const body = new ReadableStream({ start(controller) { controller.error(new Error('offline')); } });
  const response = new Response(body, {
    status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': 'bytes 0-25/26' },
  });
  assert.equal(await cacheCompleteVoice({ response }), null);
});

test('Lối tắt luyện thi và Flashcard không cần mở trước khi mất mạng', async () => {
  const { readFileSync } = await import('node:fs');
  const config = readFileSync('vite.config.ts', 'utf8');
  const ignores = config.match(/globIgnores:\s*\[([^\]]*)\]/)?.[1];
  assert.ok(ignores);
  for (const [route, chunk] of [['/luyen-tap', 'HskPracticeHub'], ['/flashcard', 'SlideDeckStudio']]) {
    assert.ok(config.includes(`url: '${route}'`));
    assert.ok(!ignores.includes(`${chunk}-*.js`), chunk);
  }
});
