import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { registerLearningRoutes } from '../../server/routes/learningRoutes';
import {
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';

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
    set(ref: Ref, value: unknown) {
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

async function learningApi(t: TestContext, endpoint: 'shortcuts' | 'sync') {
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
  const url = 'http://127.0.0.1:' + addr.port + '/api/learning/' + endpoint;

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
  return { store, post };
}

test('Đồng bộ lối tắt qua API riêng của tài khoản', async t => {
  const { store, post } = await learningApi(t, 'shortcuts');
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

test('Đồng bộ gia sư chỉ nhận phiên Firebase và App Check hợp lệ', async t => {
  const { store, post } = await learningApi(t, 'sync');
  const body = { tutor: { answers: [], exams: [] } };
  assert.equal((await post(body, '')).status, 401);
  assert.equal((await post(body, 'invalid')).status, 401);
  assert.equal((await post(body, 'first', 'invalid')).status, 401);
  for (const tutor of [null, [], 'unexpected', { history: 'x'.repeat(60000) }]) {
    assert.equal((await post({ tutor })).status, 400);
  }
  assert.equal(store.writes, 0);
  store.offline = true;
  assert.equal((await post(body)).status, 503);
  assert.equal(store.writes, 0);
});

test('Gia sư lưu đúng tài khoản, loại câu nháp và giữ dữ liệu khi máy cũ đồng bộ', async t => {
  const { store, post } = await learningApi(t, 'sync');
  const at = Date.now() - 5000;
  const answer = { word: '水', mode: 'listen', missed: true, at };
  const skill = { skill: 'reading', correct: 2, total: 3 };
  const exam = { id: 'hsk1-de-1', level: 1, max: 200, score: 125, pass: 120, at, skills: [skill] };
  const selected = { level: 1, at };
  const expected = { answers: [answer], exams: [exam], selected };
  const a = 'users/account-a/private/journey';
  const b = 'users/account-b/private/journey';
  const saved = await post({
    uid: 'account-b', stamps: [1],
    tutor: {
      uid: 'account-b', history: ['private'], selected: { ...selected, email: 'private' },
      answers: [{ ...answer, sentence: 'private', replyText: 'private' }],
      exams: [{ ...exam, answers: ['private'], skills: [{ ...skill, response: 'private' }] }],
    },
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data.tutor, expected);
  assert.deepEqual(saved.data.journey.stamps, [1]);
  assert.equal(saved.data.journey.uid, undefined);
  assert.equal(saved.data.journey.tutor, undefined);
  assert.deepEqual(store.docs.get(a), { ...saved.data.journey, tutor: expected });
  assert.equal(store.docs.has(b), false);
  const other = await post({ tutor: { answers: [], exams: [] } }, 'second');
  assert.equal(other.status, 200);
  assert.deepEqual(other.data.tutor, { answers: [], exams: [] });
  assert.deepEqual(other.data.journey.stamps, []);

  // An older client sends only a Journey, without tutor history.
  const legacy = await post({ stamps: [3] });
  assert.equal(legacy.status, 200);
  assert.deepEqual(legacy.data.journey.stamps, [1, 3]);
  assert.equal(legacy.data.tutor, undefined);
  assert.equal(legacy.data.journey.tutor, undefined);
  const restored = await post({ tutor: { answers: [], exams: [] } });
  assert.deepEqual(restored.data.tutor, expected);
  assert.deepEqual(restored.data.journey.stamps, [1, 3]);
});

test('Hai máy hợp nhất lịch sử theo thời gian, gửi lại không ghi trùng, máy cũ không hồi sinh dữ liệu đã xóa', async t => {
  const { store, post } = await learningApi(t, 'sync');
  const at = Date.now() - 5000;
  const early = { word: '茶', mode: 'character', missed: true, at };
  const late = { ...early, missed: false, at: at + 1000 };
  const selected = { level: 2, at: late.at };
  const exam = {
    id: 'hsk2-de-1', level: 2, score: 160, max: 200, pass: 120, at,
    skills: [{ skill: 'listening', correct: 4, total: 5 }],
  };
  const phone = { tutor: { answers: [late], exams: [exam], selected } };
  const laptop = { tutor: { answers: [early], exams: [exam], selected: { level: 1, at } } };
  assert.equal((await post(phone)).status, 200);
  const merged = await post(laptop);
  assert.equal(merged.status, 200);
  assert.deepEqual(merged.data.tutor, { answers: [early, late], exams: [exam], selected });
  const before = store.writes;
  assert.deepEqual(await post(phone), merged);
  assert.deepEqual(await post(laptop), merged);
  assert.equal(store.writes, before);

  const clearedAt = at + 2000;
  const cleared = await post({ tutor: { answers: [], exams: [], clearedAt } });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.tutor.clearedAt, clearedAt);
  const stale = await post(laptop);
  assert.deepEqual(stale.data.tutor, { answers: [], exams: [], clearedAt });
  const next = { ...early, at: clearedAt + 1 };
  const fresh = await post({ tutor: { answers: [early, next], exams: [exam] } });
  assert.deepEqual(fresh.data.tutor.answers, [next]);
  assert.deepEqual(fresh.data.tutor.exams, []);
  assert.equal(fresh.data.tutor.clearedAt, clearedAt);
});

test('Đồng bộ buổi học theo tài khoản, giữ bản mới, không chuyển nội dung riêng hoặc nối lại lượt đã xóa', async t => {
  const { store, post } = await learningApi(t, 'sync');
  const now = Date.now();
  // A UTC day makes this independent of the developer machine's time zone.
  const day = new Date(now).toISOString().slice(0,10);
  const session = {
    day, scene: 2, level: 1, ids: ['intro-水'], cards: ['omghce'], round: 1,
    sounds: [{kind:'tone',word:'水'},{kind:'pair',word:'山'},{kind:'tone',word:'书'}],
    results: ['hit', 'miss', 'skip', 'hit', 'practice'], turns: ['miss'],
    updatedAt: now - 1000, expiresAt: Date.parse(day) + 86400000,
  };
  const payload = { tutor: { session: { ...session, uid: 'second', sentence: 'private', transcript: 'private' } } };
  const first = await post(payload);
  assert.equal(first.status, 200);
  assert.deepEqual(first.data.tutor.session, session);
  const writes = store.writes;
  assert.deepEqual((await post({ tutor: { answers: [], exams: [] } })).data.tutor.session, session);
  assert.equal((await post({ tutor: {} }, 'second')).data.tutor.session, undefined);
  assert.equal((await post({ stamps: [] })).data.tutor, undefined);
  const stale = { ...session, results: ['hit'], turns: undefined };
  assert.deepEqual((await post({ tutor: { session: stale } })).data.tutor.session, session);
  assert.equal(store.writes, writes + 1);
  assert.equal((await post({ tutor: { clearedAt: now } })).data.tutor.session, undefined);
  assert.equal((await post(payload)).data.tutor.session, undefined);
  assert.equal(JSON.stringify([...store.docs.values()]).includes('private'), false);
});
