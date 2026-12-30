import { useEffect, useState } from 'react';
import { currentFirebaseUid, loadFirebase } from '../firebaseClient';
import { getStudentSrsStorageKey } from './hskStudyHelpers';
import { applyTutorProgress, readTutorProgress, tutorKey, tutorPending } from './tutorProgress';
import { mergeJourney, outfits, type Journey } from './journey';

export const journeyEvent = 'dondon-passport-change';
const pending = 'dondon-journey-pending';
const statusEvent = 'dondon-sync-status';
type Status = 'device' | 'waiting' | 'saved' | 'retry';
let status: Status = 'device';
function announce(value: Status) {
  status = value;
  window.dispatchEvent(new Event(statusEvent));
}
function key() {
  const uid = currentFirebaseUid();
  return 'dondon.journey.v2.' + (uid ? 'account.' + uid : 'local.' + getStudentSrsStorageKey());
}

export function readJourney(): Journey {
  try {
    const cached = localStorage.getItem(key());
    if (cached) return mergeJourney(JSON.parse(cached), null);
    // Legacy guest data can belong to someone else on a shared computer.
    const scope = getStudentSrsStorageKey(currentFirebaseUid() || undefined);
    const old = JSON.parse(localStorage.getItem('dondon.passport.v1.' + scope) || '{}');
    const word = JSON.parse(localStorage.getItem('dondon.round.v1.' + scope) || 'null');
    const spent = Array.isArray(old.owned) ? old.owned.reduce((n: number, i: number) => n + (outfits[i]?.price || 0), 0) : 0;
    const days = old.lastReward ? [old.lastReward] : [];
    return mergeJourney({ ...old, days, dressedAt: 1, position: word && { ...word, at: 1 },
      legacy: Math.max(0, (Number(old.coins || 0) + spent) / 10 - days.length - (old.stamps?.length || 0)) }, null);
  } catch { return mergeJourney(null, null); }
}

function persist(value: Journey) {
  localStorage.setItem(key(), JSON.stringify(value));
  window.dispatchEvent(new Event(journeyEvent));
}

export function writeJourney(patch: Partial<Journey>) {
  try {
    const prev = readJourney();
    const next = mergeJourney(prev, patch);
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      persist(next);
      window.dispatchEvent(new Event(pending));
    }
    return true;
  } catch { return false; }
}

export function useJourney() {
  const [value, set] = useState(readJourney);
  useEffect(() => {
    const refresh = () => set(readJourney());
    window.addEventListener(journeyEvent, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(journeyEvent, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return value;
}

export function useSyncStatus() {
  const [value, set] = useState(status);
  useEffect(() => {
    const refresh = () => set(status);
    refresh();
    window.addEventListener(statusEvent, refresh);
    return () => window.removeEventListener(statusEvent, refresh);
  }, []);
  return value;
}

export const retrySync = () => window.dispatchEvent(new Event(pending));

export function useJourneySync(uid: string | null) {
  useEffect(() => {
    window.dispatchEvent(new Event(journeyEvent));
    if (!uid) { announce('device'); return; }
    const owner = tutorKey();
    const controller = new AbortController();
    const valid = () => !controller.signal.aborted && currentFirebaseUid() === uid && tutorKey() === owner;
    let timer = 0, busy = false, queued = false, failures = 0;
    const schedule = () => {
      if (!valid()) return;
      if (busy) { queued = true; return; }
      announce('waiting');
      window.clearTimeout(timer);
      timer = window.setTimeout(push, 400);
    };
    async function push() {
      if (!valid()) return;
      busy = true;
      try {
        const { auth, getFirebaseAuthHeaders } = await loadFirebase();
        const user = auth.currentUser;
        if (!user || user.uid !== uid) throw new Error('Waiting for the active session');
        const headers = await getFirebaseAuthHeaders();
        if (!valid() || auth.currentUser !== user) return;
        const response = await fetch('/api/learning/sync', {
          method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...readJourney(), tutor: readTutorProgress(owner) }), signal: controller.signal,
        });
        if (!response.ok) throw new Error('Sync unavailable');
        const remote = await response.json();
        if (!valid() || !remote?.journey) throw new Error('Invalid response');
        const local = readJourney();
        const merged = mergeJourney(remote.journey, local);
        if (JSON.stringify(local) !== JSON.stringify(merged)) persist(merged);
        if (!remote.tutor || !applyTutorProgress(owner, remote.tutor, true)) throw new Error('Tutor sync unavailable');
        failures = 0;
        if (!queued) announce('saved');
      } catch {
        if (valid()) {
          announce('retry');
          if (++failures <= 3) timer = window.setTimeout(push, 5000 * 2 ** failures);
        }
      } finally {
        busy = false;
        if (queued) { queued = false; schedule(); }
      }
    }
    const resume = () => { if (!document.hidden) schedule(); };
    schedule();
    window.addEventListener('online', schedule);
    window.addEventListener(pending, schedule);
    window.addEventListener(tutorPending, schedule);
    document.addEventListener('visibilitychange', resume);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('online', schedule);
      window.removeEventListener(pending, schedule);
      window.removeEventListener(tutorPending, schedule);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [uid]);
}
