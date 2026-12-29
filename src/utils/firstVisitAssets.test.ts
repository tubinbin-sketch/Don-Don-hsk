import assert from 'node:assert/strict';
import test from 'node:test';
import { firstVisitAssets } from './firstVisitAssets';

test('the first page only backfills public assets that bypassed its newly installed worker', () => {
  const origin = 'https://don-don-hsk.vercel.app';
  const files = ['/assets/hanzi-lookup-ext1-Fg8QKnrw.woff2', '/illustrations/words/hello.webp',
    '/hanzi-data/%E6%9A%96.json'].map(path => origin + path);
  const seen = new Set<string>();
  const entry = (name: string, workerStart = 0, responseStatus = 200) =>
    ({ name, workerStart, responseStatus }) as PerformanceResourceTiming;
  const events = [
    entry(origin + '/api/me'), entry(origin + '/api/hanzi/char/other'), entry(origin + '/assets/main.js'),
    entry(origin + '/illustrations/cat.webp?private=1'), entry(origin + '/illustrations/../private.webp'),
    entry('https://example.org/illustrations/house.webp'), entry(origin + '.example.org/illustrations/house.webp'),
    entry(origin + '/illustrations/missing.webp', 0, 404), entry(origin + '/illustrations/warm.webp', 10),
    ...files.map(file => entry(file)), entry(files[0]),
  ];
  assert.deepEqual(firstVisitAssets(events, origin, seen), files);
  assert.deepEqual(firstVisitAssets(events, origin, seen), []);
});
