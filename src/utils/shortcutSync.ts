import { currentFirebaseUid, loadFirebase } from '../firebaseClient';
import {
  cleanLegacyShortcuts, isShortcutList, isShortcutSnapshot, sameShortcuts,
  type ShortcutRole, type ShortcutSnapshot,
} from './shortcutModel';

type DeviceState = ShortcutSnapshot & { pending?: true };
export type ShortcutStatus = 'device' | 'loading' | 'saved' | 'saving' | 'waiting' | 'conflict';
export interface ShortcutView {
  data: DeviceState;
  status: ShortcutStatus;
  temporary: boolean;
  alternate?: string[];
}
type RequestShortcuts = (
  uid: string, role: ShortcutRole, patch: ShortcutSnapshot | null, signal: AbortSignal
) => Promise<ShortcutSnapshot>;

const requestShortcuts: RequestShortcuts = async (uid, role, patch, signal) => {
  const { auth, getFirebaseAuthHeaders } = await loadFirebase();
  const user = auth.currentUser;
  const valid = () => !signal.aborted && user?.uid === uid && auth.currentUser === user;
  const body = JSON.stringify(patch ? { role, ids: patch.ids, revision: patch.revision } : { role });
  for (const refresh of [false, true]) {
    if (!valid()) break;
    const headers = await getFirebaseAuthHeaders(refresh);
    if (!valid() || !headers.Authorization) break;
    const response = await fetch('/api/learning/shortcuts', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body, signal, cache: 'no-store',
    });
    if (response.status === 401 && !refresh) continue;
    if (!response.ok && response.status !== 409) break;
    const result = await response.json();
    if (valid() && isShortcutSnapshot(result, role) && (!patch || result.revision > 0)) return result;
    break;
  }
  throw new Error('Không thể đồng bộ lối tắt');
};

export function shortcutKey(uid: string | null, role: ShortcutRole) {
  return uid ? 'dondon.shortcuts.v1:' + role + ':' + uid : 'dondon.shortcuts.guest:' + role;
}

function legacyIds(role: ShortcutRole) {
  const raw = localStorage.getItem('tabBarIds:' + role) ?? localStorage.getItem('tabBarIds');
  return cleanLegacyShortcuts(JSON.parse(raw ?? 'null'), role);
}

function readDevice(uid: string | null, role: ShortcutRole): Pick<ShortcutView, 'data' | 'alternate'> {
  try {
    const raw = localStorage.getItem(shortcutKey(uid, role));
    if (!uid) {
      return { data: { ids: raw ? cleanLegacyShortcuts(JSON.parse(raw), role) : legacyIds(role), revision: 0 } };
    }
    const value = JSON.parse(raw || 'null');
    if (value?.pending === true && Number.isSafeInteger(value.revision) && value.revision >= 0 && isShortcutList(value.ids, role)) {
      return { data: { ids: value.ids, revision: value.revision, pending: true } };
    }
    const alternate = value?.alternate;
    if (isShortcutSnapshot(value, role)) return {
      data: { ids: value.ids, revision: value.revision },
      alternate: isShortcutList(alternate, role) && !sameShortcuts(alternate, value.ids) ? alternate : undefined,
    };
  } catch { /* Private browsing or an unreadable cache. */ }
  return { data: { ids: [], revision: 0 } };
}

// One browser's old, unscoped pins can seed only the first account, and only
// after we know its server list is empty. A fresh device never uploads defaults.
function takeLegacy(uid: string, role: ShortcutRole): string[] {
  try {
    const key = 'tabBarIds:claimed:' + role;
    if (localStorage.getItem(key) || localStorage.getItem(shortcutKey(uid, role))) return [];
    const ids = legacyIds(role);
    if (ids.length) localStorage.setItem(key, '1');
    return ids;
  } catch { return []; }
}

// Each session is bound to one verified Firebase UID and one role. React can
// safely abandon an old session, including a request still awaiting credentials.
export function createShortcutSession(uid: string | null, role: ShortcutRole,
  request: RequestShortcuts = requestShortcuts, identity = currentFirebaseUid) {
  const key = shortcutKey(uid, role);
  const listeners = new Set<() => void>();
  let view: ShortcutView = { ...readDevice(uid, role), status: uid ? 'loading' : 'device', temporary: false };
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let live = false;

  function update(next: ShortcutView, persist = false) {
    if (persist) {
      try {
        // An uncommitted alternative stays on this device and is never queued for upload.
        const raw = JSON.stringify(uid ? { ...next.data, alternate: next.alternate } : next.data.ids);
        if (localStorage.getItem(key) !== raw) localStorage.setItem(key, raw);
        next.temporary = false;
      } catch { next.temporary = true; }
    }
    view = next;
    listeners.forEach(listener => listener());
  }

  function save(ids: string[]) {
    if (!live || (uid && uid !== identity()) || !isShortcutList(ids, role)) return;
    const data: DeviceState = { ids: [...ids], revision: view.data.revision };
    if (uid) data.pending = true;
    update({ data, status: uid ? 'saving' : 'device', temporary: false }, true);
    failures = 0;
    void sync();
  }

  function discardAlternate() {
    if (!live || !uid || identity() !== uid || !view.alternate) return;
    update({ ...view, alternate: undefined, status: view.status === 'conflict' ? 'saved' : view.status }, true);
  }

  async function sync() {
    if (!uid || !live || controller || identity() !== uid) return;
    clearTimeout(retryTimer);
    if (navigator.onLine === false) {
      update({ ...view, status: 'waiting' });
      return;
    }
    const call = controller = new AbortController();
    const valid = () => live && controller === call && identity() === uid;
    const sent = view.data.pending ? view.data : null;
    let followUp = false;
    const timeout = setTimeout(() => call.abort(), 20000);
    // App Check can be waiting for a token even before fetch starts.
    const timedOut = new Promise<never>((_, reject) => {
      call.signal.addEventListener('abort', () => reject(new Error('Đã dừng đồng bộ')), { once: true });
    });
    try {
      const remote = await Promise.race([request(uid, role, sent, call.signal), timedOut]);
      if (!valid() || call.signal.aborted) return;
      failures = 0;
      const local = view.data;
      const legacy = !sent && !local.pending ? takeLegacy(uid, role) : [];
      if (remote.revision < local.revision) return;
      if (local.pending && !sameShortcuts(remote.ids, local.ids)) {
        // Only advance a second edit over our own acknowledged first edit.
        if (sent ? sameShortcuts(remote.ids, sent.ids) : remote.revision === local.revision) {
          update({ ...view, data: { ...local, revision: remote.revision }, status: 'saving' }, true);
          followUp = true;
        } else {
          update({ ...view, data: remote, status: 'conflict', alternate: local.ids }, true);
        }
      } else if (!remote.revision && legacy.length) {
        update({ ...view, data: { ids: legacy, revision: 0, pending: true }, status: 'saving' }, true);
        followUp = true;
      } else {
        const alternate = !sent && view.alternate && !sameShortcuts(view.alternate, remote.ids)
          ? view.alternate : undefined;
        update({ data: remote, status: alternate ? 'conflict' : 'saved', alternate, temporary: false }, true);
      }
    } catch {
      if (!valid()) return;
      update({ ...view, status: 'waiting' });
      if (++failures <= 4) retryTimer = setTimeout(sync, 2500 * 2 ** failures);
    } finally {
      clearTimeout(timeout);
      if (controller === call) controller = null;
      if (followUp) void sync();
    }
  }

  const resume = () => {
    if (!document.hidden) void sync();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key || !event.newValue) return;
    const { data: next, alternate } = readDevice(uid, role);
    if (next.revision < view.data.revision) return;
    const status = !uid ? 'device' : next.pending ? 'saving' : alternate ? 'conflict' : 'saved';
    update({ data: next, status, alternate, temporary: false });
    // The tab that made the change owns the first write. Take over only if
    // it closed or failed before the server could acknowledge the change.
    clearTimeout(retryTimer);
    if (next.pending) retryTimer = setTimeout(sync, 25000);
  };
  function connect() {
    live = true;
    if (uid) retryTimer = setTimeout(sync, 0);
    window.addEventListener('storage', onStorage);
    window.addEventListener('online', sync);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      live = false;
      clearTimeout(retryTimer);
      controller?.abort();
      controller = null;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('online', sync);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }

  return {
    connect, save, refresh: sync, discardAlternate,
    read: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
