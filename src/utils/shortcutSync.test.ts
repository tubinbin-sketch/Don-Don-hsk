import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createShortcutSession, shortcutKey } from './shortcutSync';
import { isShortcutList, type ShortcutSnapshot } from './shortcutModel';

const empty = { ids: [], revision: 0 };
const first = { ids: ['lesson', 'home'], revision: 1 };
const second = { ids: ['flashcard', 'tones'], revision: 2 };
type Request = NonNullable<Parameters<typeof createShortcutSession>[2]>;

function browser(t: TestContext) {
  const storage = new Map<string, string>();
  let uid: string | null = 'a';
  let online = true;
  const win = new EventTarget();
  const stops: Array<() => void> = [];
  t.after(() => { for (const stop of stops) stop(); });
  const globals = {
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    navigator: { get onLine() { return online; } },
    window: win, document: new EventTarget(),
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  function start(request: Request, role: 'student' | 'teacher' = 'student') {
    const session = createShortcutSession(uid, role, request, () => uid);
    const stop = session.connect();
    stops.push(stop);
    return { ...session, stop };
  }
  return {
    storage, start, switchTo(next: string | null) { uid = next; },
    offline() { online = false; },
    reconnect() { online = true; win.dispatchEvent(new Event('online')); },
  };
}

test('Chỉ chấp nhận ID hợp lệ theo vai trò, không cho ghim trùng hoặc quá bốn mục', () => {
  for (const ids of [null, ['home', 'home'], ['lesson', 'drills', 'home', 'tones', 'practice'], ['builder'], ['admin']]) {
    assert.equal(isShortcutList(ids, 'student'), false);
  }
  assert.ok(isShortcutList(['home', 'builder', 'classroom', 'admin'], 'teacher'));
});

test('Thiết bị mới chỉ đọc, không ghi đè tài khoản. Khách và người dùng sau có bộ lối tắt riêng', async t => {
  const b = browser(t);
  b.storage.set('tabBarIds:student', JSON.stringify(['dictionary']));
  const writes: string[] = [];
  const request: Request = async (uid, role, patch) => {
    if (patch) writes.push(uid);
    return uid === 'a' && role === 'student' ? first : empty;
  };
  const a = b.start(request);
  await a.refresh();
  assert.deepEqual(a.read().data, first);
  a.stop();
  b.switchTo('b');
  const other = b.start(request);
  await other.refresh();
  assert.deepEqual(other.read().data, empty);
  other.stop();
  b.switchTo(null);
  const guest = b.start(request);
  assert.deepEqual(guest.read().data.ids, ['dictionary']);
  guest.save(['tones']);
  await guest.refresh();
  assert.deepEqual(writes, []);
  assert.deepEqual(JSON.parse(b.storage.get(shortcutKey('a', 'student'))!), first);
});

test('Chuyển lối tắt cũ một lần khi tài khoản chưa có dữ liệu', async t => {
  const b = browser(t);
  b.storage.set('tabBarIds', JSON.stringify(['lesson', 'home', 'lesson', 'admin']));
  const calls: Array<ShortcutSnapshot | null> = [];
  const a = b.start(async (_uid, _role, patch) => {
    calls.push(patch);
    return patch ? first : empty;
  });
  await a.refresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(calls[0], null);
  assert.equal(calls[1]?.revision, 0);
  assert.deepEqual(calls[1]?.ids, first.ids);
  assert.deepEqual(a.read().data, first);
  assert.equal(a.read().status, 'saved');
});

test('Lưu khi mất mạng, tải lại và kết nối lại không làm mất thứ tự hoặc ghi đè bản mới', async t => {
  const b = browser(t);
  let sent = 0;
  const request: Request = async (_uid, _role, patch) => {
    if (!patch) return first;
    sent++;
    return second;
  };
  const a = b.start(request);
  await a.refresh();
  b.offline();
  a.save(['home', 'lesson']);
  assert.equal(a.read().status, 'waiting');
  a.stop();
  const reload = b.start(request);
  assert.deepEqual(reload.read().data.ids, ['home', 'lesson']);
  b.reconnect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent, 1);
  assert.deepEqual(reload.read().data, second);
  assert.equal(reload.read().status, 'conflict');
  assert.deepEqual(reload.read().alternate, ['home', 'lesson']);
});

test('Lối tắt vừa lưu ở chế độ khách không tự chuyển sang tài khoản khác trên máy dùng chung', async t => {
  const b = browser(t);
  const calls: unknown[] = [];
  const request: Request = async (_uid, _role, patch) => { calls.push(patch); return empty; };
  b.switchTo(null);
  const guest = b.start(request);
  guest.save(['tones']);
  guest.stop();
  b.switchTo('b');
  const other = b.start(request);
  await other.refresh();
  assert.deepEqual(calls, [null]);
  assert.deepEqual(other.read().data, empty);
  assert.deepEqual(JSON.parse(b.storage.get(shortcutKey(null, 'student'))!), ['tones']);
});

test('Đổi tài khoản khi đang tải không để phản hồi cũ ghi vào tài khoản mới', async t => {
  const b = browser(t);
  let finish!: (value: ShortcutSnapshot) => void;
  const a = b.start(() => new Promise(resolve => { finish = resolve; }));
  const task = a.refresh();
  b.switchTo('b');
  a.stop();
  const other = b.start(async () => second);
  await other.refresh();
  finish(first);
  await task;
  assert.deepEqual(other.read().data, second);
  assert.equal(b.storage.has(shortcutKey('a', 'student')), false);
  assert.deepEqual(JSON.parse(b.storage.get(shortcutKey('b', 'student'))!), second);
});

test('Hai lần lưu liên tiếp dùng phiên bản đã xác nhận cho lần lưu sau', async t => {
  const b = browser(t);
  let finish!: (value: ShortcutSnapshot) => void;
  const versions: number[] = [];
  const a = b.start(async (_uid, _role, patch) => {
    if (!patch) return empty;
    versions.push(patch.revision);
    if (!patch.revision) return new Promise<ShortcutSnapshot>(resolve => { finish = resolve; });
    return second;
  });
  await a.refresh();
  a.save(first.ids);
  a.save(second.ids);
  finish(first);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(versions, [0, 1]);
  assert.deepEqual(a.read().data, second);
  assert.equal(a.read().status, 'saved');
});

test('Bản nháp xung đột được giữ riêng khi tải lại và chỉ bị bỏ theo lựa chọn của người dùng', async t => {
  const b = browser(t);
  let writes = 0;
  const request: Request = async (_uid, _role, patch) => {
    if (patch) writes++;
    return second;
  };
  const a = b.start(request);
  a.save(first.ids);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(a.read().status, 'conflict');
  a.stop();
  b.switchTo('b');
  const other = b.start(request);
  assert.equal(other.read().alternate, undefined);
  other.stop();
  b.switchTo('a');
  const reload = b.start(request);
  await reload.refresh();
  assert.deepEqual(reload.read().alternate, first.ids);
  assert.deepEqual(reload.read().data, second);
  reload.discardAlternate();
  assert.equal(reload.read().status, 'saved');
  reload.stop();
  const last = b.start(request);
  await last.refresh();
  assert.equal(last.read().alternate, undefined);
  assert.equal(writes, 1);
});
