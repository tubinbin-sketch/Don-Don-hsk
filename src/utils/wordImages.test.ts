import test from 'node:test';
import assert from 'node:assert/strict';
import { clearWordImageCache, fetchWordImage, peekWordImage } from './wordImages';

type FetchFn = typeof globalThis.fetch;
const realFetch = globalThis.fetch;
const store = new Map<string, string>();

// localStorage giả cho môi trường Node.
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as unknown as Storage;

function mockFetch(handler: (url: string) => unknown | null, counter?: { calls: number }): void {
  globalThis.fetch = (async (input: string | URL) => {
    const url = String(input);
    if (counter) counter.calls += 1;
    const body = handler(url);
    if (body === null) return { ok: false, status: 404, json: async () => ({}) } as Response;
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as FetchFn;
}

const THUMB = {
  query: {
    pages: [{ thumbnail: { source: 'https://upload.example/panda.jpg' }, pageimage: 'Panda.jpg' }],
  },
};
const CREDIT = {
  query: {
    pages: [
      {
        imageinfo: [
          {
            descriptionurl: 'https://commons.wikimedia.org/wiki/File:Panda.jpg',
            extmetadata: {
              Artist: { value: '<a href="/x">Nhà ảnh A</a>' },
              LicenseShortName: { value: 'CC BY-SA 4.0' },
            },
          },
        ],
      },
    ],
  },
};

test.afterEach(() => {
  globalThis.fetch = realFetch;
  clearWordImageCache();
  store.clear();
});

test('lấy ảnh kèm tác giả và giấy phép, đã bỏ thẻ HTML', async () => {
  mockFetch((url) => (url.includes('commons.wikimedia.org') ? CREDIT : THUMB));
  const image = await fetchWordImage('熊猫');
  assert.equal(image?.url, 'https://upload.example/panda.jpg');
  assert.equal(image?.author, 'Nhà ảnh A');
  assert.equal(image?.license, 'CC BY-SA 4.0');
  assert.match(image?.pageUrl || '', /commons\.wikimedia\.org/);
});

test('từ trừu tượng không có trang thì trả null', async () => {
  mockFetch(() => ({ query: { pages: [{ missing: true }] } }));
  assert.equal(await fetchWordImage('既然'), null);
});

test('nhớ kết quả, kể cả khi không có ảnh, nên không gọi mạng lại', async () => {
  const counter = { calls: 0 };
  mockFetch(() => ({ query: { pages: [{ missing: true }] } }), counter);
  await fetchWordImage('既然');
  const after = counter.calls;
  await fetchWordImage('既然');
  assert.equal(counter.calls, after, 'lần tra thứ hai không gọi mạng');
  assert.equal(peekWordImage('既然'), null);
});

test('mạng lỗi thì trả null, không ném lỗi', async () => {
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as FetchFn;
  assert.equal(await fetchWordImage('水'), null);
});

test('từ rỗng không gọi mạng', async () => {
  const counter = { calls: 0 };
  mockFetch(() => THUMB, counter);
  assert.equal(await fetchWordImage('   '), null);
  assert.equal(counter.calls, 0);
});

test('gọi cùng lúc hai lần chỉ tra mạng một lượt', async () => {
  const counter = { calls: 0 };
  mockFetch((url) => (url.includes('commons.wikimedia.org') ? CREDIT : THUMB), counter);
  const [a, b] = await Promise.all([fetchWordImage('水'), fetchWordImage('水')]);
  assert.deepEqual(a, b);
  assert.equal(counter.calls, 2, 'một lần tìm ảnh, một lần lấy giấy phép');
});

test('mạng phục hồi thì thử lại và dùng máy chủ ảnh Wikimedia đã có trong CSP', async () => {
  mockFetch(() => null);
  assert.equal(await fetchWordImage('交通'), null);
  mockFetch(url => url.includes('commons.wikimedia.org') ? CREDIT : {
    query: { pages: [{
      thumbnail: { source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Road.jpg/640px-Road.jpg' },
      pageimage: 'Road.jpg',
    }] },
  });
  const image = await fetchWordImage('交通');
  assert.equal(image?.url, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Road.jpg/640px-Road.jpg');
  assert.equal(image?.license, 'CC BY-SA 4.0');
});
