import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { registerLearningRoutes } from '../../server/routes/learningRoutes';
import {
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';
import {
  createInMemoryServerStoreAdapter,
  setServerStoreAdapterForTest,
} from '../../server/services/storeAndGradingService';

function createRoomStore() {
  const docs = new Map<string, Record<string, unknown>>();
  function collection(path: string) {
    return {
      doc(id: string) {
        const key = `${path}/${id}`;
        const docRef = {
          path: key,
          collection: (name: string) => collection(`${key}/${name}`),
          get: async () => ({
            exists: docs.has(key),
            data: () => docs.get(key),
          }),
          delete: async () => {
            docs.delete(key);
          },
        };
        return docRef;
      },
      get: async () => {
        const prefix = `${path}/`;
        const matched = [...docs.entries()]
          .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
          .map(([k, val]) => ({
            id: k.slice(prefix.length),
            data: () => val,
            ref: {
              path: k,
              delete: async () => {
                docs.delete(k);
              },
            },
          }));
        return { docs: matched };
      },
    };
  }
  const tx = {
    get: (ref: { get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }> }) => ref.get(),
    set: (ref: { path: string }, value: Record<string, unknown>) => {
      docs.set(ref.path, value);
    },
    update: (ref: { path: string }, patch: Record<string, unknown>) => {
      docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...patch });
    },
  };
  return {
    docs,
    collection,
    runTransaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  };
}

test('POST /api/learning/rooms/:id/join enforces validation, atomic membership, dedup, and 50-member cap', async (t) => {
  const app = express();
  app.use(express.json());
  const store = createRoomStore();
  store.docs.set('studyRooms/ABC123', {
    ownerUid: 'owner-1',
    name: 'Phòng học tối',
    members: ['owner-1'],
    memberNames: { 'owner-1': 'Minh' },
  });
  store.docs.set('studyRooms/FULL99', {
    ownerUid: 'owner-1',
    name: 'Phòng đầy',
    members: Array.from({ length: 50 }, (_, i) => `u-${i}`),
    memberNames: { 'u-0': 'An' },
  });

  const memAdapter = createInMemoryServerStoreAdapter();
  setServerStoreAdapterForTest(memAdapter);

  registerLearningRoutes(app, store as unknown as Parameters<typeof registerLearningRoutes>[1]);
  const server = app.listen(0, '127.0.0.1');
  const prevAppCheck = process.env.ENFORCE_APP_CHECK;
  t.after(async () => {
    if (prevAppCheck === undefined) delete process.env.ENFORCE_APP_CHECK;
    else process.env.ENFORCE_APP_CHECK = prevAppCheck;
    setAppCheckVerifierForTest(null);
    setFirebaseTokenVerifierForTest(null);
    setServerStoreAdapterForTest(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  process.env.ENFORCE_APP_CHECK = 'true';
  setAppCheckVerifierForTest(async (token) => {
    if (token !== 'valid-app') throw new Error('Invalid App Check');
    return { appId: 'test-app' };
  });
  setFirebaseTokenVerifierForTest(async (token) => {
    if (token === 'joiner-tok') return { uid: 'joiner-1', name: 'Lan' };
    if (token === 'owner-tok') return { uid: 'owner-1', name: 'Minh' };
    throw new Error('Invalid token');
  });

  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const post = (id: string, body: Record<string, unknown> = {}) =>
    fetch(`${baseUrl}/api/learning/rooms/${id}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Firebase-AppCheck': 'valid-app',
        Authorization: 'Bearer joiner-tok',
      },
      body: JSON.stringify(body),
    });

  assert.equal((await post('bad')).status, 400);
  assert.equal((await post('NOPE99')).status, 404);
  assert.equal((await post('FULL99')).status, 409);

  const okRes = await post('ABC123', { displayName: 'Lan Nguyễn' });
  assert.equal(okRes.status, 200);
  const room = store.docs.get('studyRooms/ABC123') as {
    members: string[];
    memberNames: Record<string, string>;
  };
  assert.deepEqual(room.members, ['owner-1', 'joiner-1']);
  assert.deepEqual(room.memberNames, { 'owner-1': 'Minh', 'joiner-1': 'Lan Nguyễn' });

  // Re-joining must remain idempotent without duplicating the UID.
  const repeatRes = await post('ABC123', { displayName: 'Lan Khác' });
  assert.equal(repeatRes.status, 200);
  assert.deepEqual((store.docs.get('studyRooms/ABC123') as { members: string[] }).members, [
    'owner-1',
    'joiner-1',
  ]);
  assert.equal(
    (store.docs.get('studyRooms/ABC123') as { memberNames: Record<string, string> }).memberNames['owner-1'],
    'Minh'
  );

  // Server check-in uses server clock and rejects non-members.
  const checkin = (id: string, tok = 'joiner-tok') =>
    fetch(`${baseUrl}/api/learning/rooms/${id}/checkin`, {
      method: 'POST',
      headers: { 'X-Firebase-AppCheck': 'valid-app', Authorization: `Bearer ${tok}` },
    });
  assert.equal((await checkin('FULL99')).status, 403);
  assert.equal((await checkin('NOPE99')).status, 404);
  assert.equal((await checkin('ABC123')).status, 200);
  const afterCheckin = store.docs.get('studyRooms/ABC123') as {
    streak: { count: number; lastDate: string; checkins: Record<string, string> };
  };
  assert.equal(afterCheckin.streak.count, 1);
  assert.ok(afterCheckin.streak.checkins['joiner-1']);
  // Same-day repeat check-in stays idempotent at count 1.
  assert.equal((await checkin('ABC123')).status, 200);
  assert.equal(
    (store.docs.get('studyRooms/ABC123') as { streak: { count: number } }).streak.count,
    1
  );

  // Joining prunes stale non-member keys from memberNames and streak.checkins.
  store.docs.set('studyRooms/STALE1', {
    ownerUid: 'owner-1',
    name: 'Phòng có key cũ',
    members: ['owner-1'],
    memberNames: { 'owner-1': 'Minh', 'departed-99': 'Ghost' },
    streak: { count: 2, lastDate: '2026-12-29', checkins: { 'departed-99': '2026-12-29' } },
  });
  assert.equal((await post('STALE1', {})).status, 200);
  const pruned = store.docs.get('studyRooms/STALE1') as {
    memberNames: Record<string, string>;
    streak: { checkins: Record<string, string> };
  };
  assert.equal('departed-99' in pruned.memberNames, false);
  assert.equal('departed-99' in pruned.streak.checkins, false);

  // DELETE /api/learning/rooms/:id enforces owner-only deletion and removes subcollections.
  store.docs.set('studyRooms/DEL999', {
    ownerUid: 'owner-1',
    name: 'Phòng tạm',
    members: ['owner-1', 'joiner-1'],
    memberNames: { 'owner-1': 'Minh', 'joiner-1': 'Lan' },
  });
  store.docs.set('studyRooms/DEL999/messages/m1', { text: 'xin chào' });
  store.docs.set('studyRooms/DEL999/private/p1', { note: 'riêng tư' });
  const del = (id: string, tok: string) =>
    fetch(`${baseUrl}/api/learning/rooms/${id}`, {
      method: 'DELETE',
      headers: { 'X-Firebase-AppCheck': 'valid-app', Authorization: `Bearer ${tok}` },
    });
  assert.equal((await del('bad', 'owner-tok')).status, 400);
  assert.equal((await del('NOPE99', 'owner-tok')).status, 404);
  assert.equal((await del('DEL999', 'joiner-tok')).status, 403);
  assert.equal((await del('DEL999', 'owner-tok')).status, 200);
  assert.equal(store.docs.has('studyRooms/DEL999'), false);
  assert.equal(store.docs.has('studyRooms/DEL999/messages/m1'), false);
  assert.equal(store.docs.has('studyRooms/DEL999/private/p1'), false);
});
