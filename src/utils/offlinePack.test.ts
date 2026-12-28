import assert from 'node:assert/strict';
import test from 'node:test';
import { missingPackFiles, waitForOfflineController } from './offlinePack';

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
