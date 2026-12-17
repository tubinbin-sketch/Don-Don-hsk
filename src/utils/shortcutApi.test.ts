import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { registerLearningRoutes } from '../../server/routes/learningRoutes';
import {
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';
import type { ShortcutSnapshot } from './shortcutModel';

function testStore() {
  const docs = new Map<string, unknown>();
  let writes = 0;
  function collection(path: string) {
    return {
      doc(id: string) {
        const key = path + '/' + id;
        return {
          path: key,
          collection: (name: string) => collection(key + '/' + name),
          get: async () => {
            if (store.offline) throw new Error('Firestore unavailable');
            return { data: () => docs.get(key) };
          },
        };
      },
    };
  }
  type Ref = ReturnType<ReturnType<typeof collection>['doc']>;
  const tx = {
    get: (ref: Ref) => ref.get(),
    set(ref: Ref, value: ShortcutSnapshot) {
      docs.set(ref.path, value);
      writes++;
    },
  };
  const store = {
    docs, collection, offline: false,
    get writes() { return writes; },
    runTransaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  };
  return store;
}

test('Đồng bộ lối tắt qua API riêng của tài khoản', async t => {
  const app = express();
  app.use(express.json());
  const store = testStore();
  registerLearningRoutes(app, store as unknown as Parameters<typeof registerLearningRoutes>[1]);
  const server = app.listen(0, '127.0.0.1');
  const previous = process.env.ENFORCE_APP_CHECK;
  t.after(async () => {
    if (previous === undefined) delete process.env.ENFORCE_APP_CHECK;
    else process.env.ENFORCE_APP_CHECK = previous;
    setAppCheckVerifierForTest(null);
    setFirebaseTokenVerifierForTest(null);
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  process.env.ENFORCE_APP_CHECK = 'true';
  setAppCheckVerifierForTest(async token => {
    if (token !== 'test-app') throw new Error('Invalid App Check');
    return { appId: 'test-app' };
  });
  setFirebaseTokenVerifierForTest(async token => {
    if (token === 'first') return { uid: 'account-a' };
    if (token === 'second') return { uid: 'account-b' };
    throw new Error('Invalid session');
  });
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const url = 'http://127.0.0.1:' + addr.port + '/api/learning/shortcuts';

  async function post(body: unknown, token = 'first', appCheck = 'test-app') {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Firebase-AppCheck': appCheck,
        ...(token && { Authorization: 'Bearer ' + token }),
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    return { status: res.status, data: await res.json().catch(() => null) };
  }
  const student = { role: 'student' };
  const initial = { ...student, ids: ['tones', 'flashcard'], revision: 0 };
  const saved = { ids: initial.ids, revision: 1 };
  const empty = { status: 200, data: { ids: [], revision: 0 } };

  await t.test('App Check và phiên Firebase hợp lệ là bắt buộc', async () => {
    assert.equal((await post(student, '')).status, 401);
    assert.equal((await post(initial, 'invalid')).status, 401);
    assert.equal((await post(initial, 'first', 'invalid')).status, 401);
    assert.equal(store.writes, 0);
  });

  await t.test('Từ chối chọn UID, tên mục sai, mục lặp và phiên bản không hợp lệ', async () => {
    for (const bad of [
      {}, [], { ...student, uid: 'account-b' }, { ...initial, uid: 'account-b' },
      { ...initial, role: 'admin' }, { ...student, revision: 0 }, { ...student, ids: ['home'] },
      ...[null, [], ['home', 'home'], ['admin'], ['builder'], ['toString'], [123],
        ['home', 'lesson', 'flashcard', 'drills', 'tones']].map(ids => ({ ...initial, ids })),
      ...[-1, 0.5, '0', Number.MAX_SAFE_INTEGER + 1].map(revision => ({ ...initial, revision })),
    ]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
    assert.equal(store.writes, 0);
  });

  await t.test('Hai tài khoản và hai vai trò không dùng chung lối tắt', async () => {
    assert.deepEqual(await post(student), empty);
    assert.equal(store.writes, 0);
    assert.deepEqual(await post(initial), { status: 200, data: saved });
    assert.deepEqual(store.docs.get('users/account-a/private/shortcuts-student'), saved);
    assert.deepEqual(await post(student, 'second'), empty);
    assert.deepEqual(await post({ role: 'teacher' }), empty);
    const teacher = { role: 'teacher', ids: ['builder'], revision: 0 };
    assert.deepEqual(await post(teacher), { status: 200, data: { ids: ['builder'], revision: 1 } });
    assert.deepEqual(await post(student), { status: 200, data: saved });
    assert.equal(store.writes, 2);
  });

  await t.test('Gửi lại không ghi thêm, đổi thứ tự tăng phiên bản, máy cũ nhận bản mới', async () => {
    store.docs.set('users/account-a/private/shortcuts-student', saved);
    const before = store.writes;
    assert.deepEqual(await post(initial), { status: 200, data: saved });
    assert.equal(store.writes, before);
    const reordered = { ids: ['flashcard', 'tones'], revision: 2 };
    assert.deepEqual(await post({ ...student, ...saved, ids: reordered.ids }), { status: 200, data: reordered });
    assert.deepEqual(await post({ ...student, ...saved }), { status: 409, data: reordered });
    assert.deepEqual(await post(student), { status: 200, data: reordered });
    assert.equal(store.writes, before + 1);
  });

  await t.test('Sự cố lưu trữ không báo thành công hoặc đặt lại dữ liệu', async () => {
    const before = store.writes;
    store.offline = true;
    assert.equal((await post(student)).status, 503);
    assert.equal((await post({ ...initial, revision: 2 })).status, 503);
    store.offline = false;
    store.docs.set('users/account-b/private/shortcuts-student', { ids: ['unknown'], revision: 1 });
    assert.equal((await post(initial, 'second')).status, 503);
    assert.equal(store.writes, before);
  });
});
