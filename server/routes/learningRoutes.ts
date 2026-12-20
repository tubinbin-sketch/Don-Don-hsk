import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import { authenticateBearerRequest } from '../middleware/authAndRateLimitMiddleware';
import { adminDb } from '../services/storeAndGradingService';
import { mergeTutorProgress } from '../../src/utils/tutorHistory';
import { mergeJourney } from '../../src/utils/journey';
import { buildRoomQuiz, leaderboard, studyDay, type RoomResult } from '../../src/utils/roomQuiz';
import { liveRoom, type RoomSignal } from '../../src/utils/liveRoom';
import {
  isShortcutList, isShortcutRole, isShortcutSnapshot, sameShortcuts,
  type ShortcutRole, type ShortcutSnapshot,
} from '../../src/utils/shortcutModel';

type Event = Parameters<typeof liveRoom>[0][number];
type Arena = { events: Event[]; scores: RoomResult[] };
type Move = RoomSignal | { kind: 'daily'; choices: number[]; day: string };
const conflict = new Error('Round closed');

export function playTurn(arena: Arena, members: string[], player: { uid: string; name: string },
  roomId: string, input: Move, now: number): Arena {
  if (!members.includes(player.uid) || !input) throw conflict;
  const day = studyDay(now);
  if (input.kind === 'daily') {
    const picks = input.choices;
    const quiz = buildRoomQuiz(day + roomId);
    if (input.day !== day || !Array.isArray(picks) || picks.length !== quiz.length) throw conflict;
    const score = quiz.reduce((total, q, i) => {
      if (!Number.isInteger(picks[i]) || !q.choices[picks[i]]) throw conflict;
      return total + Number(q.choices[picks[i]] === q.word.meaning);
    }, 0);
    const best = leaderboard([...arena.scores, { ...player, quizDay: day, score }], day);
    return { ...arena, scores: best.map(r => ({ ...r, quizDay: day })) };
  }

  const duel = liveRoom(arena.events, members, now).duel;
  const me = duel?.players.find(p => p.uid === player.uid);
  let signal: RoomSignal;
  let events = arena.events;
  if (input.kind === 'invite') {
    if (duel && !duel.complete) throw conflict;
    events = [];
    signal = { kind: 'invite' };
  } else {
    if (!duel || duel.complete || input.kind === 'desk' || input.game !== duel.id) throw conflict;
    if (input.kind === 'join' && !me && duel.players.length === 1) {
      signal = { kind: 'join', game: duel.id };
    } else if (input.kind === 'end' && me) {
      return { ...arena, events: [] };
    } else if (input.kind === 'answer' && me && duel.players.length === 2 && input.round === me.answers.length &&
      Number.isInteger(input.choice) && duel.questions[input.round]?.choices[input.choice]) {
      signal = { kind: 'answer', game: duel.id, choice: input.choice, round: input.round };
    } else throw conflict;
  }
  return { ...arena, events: [...events, { ...player, id: randomUUID(), time: now, signal }] };
}

function storedShortcuts(data: unknown, role: ShortcutRole): ShortcutSnapshot {
  if (data === undefined) return { ids: [], revision: 0 };
  // Do not replace a damaged or newer-format record with device defaults.
  if (!isShortcutSnapshot(data, role)) throw new Error('Invalid shortcut snapshot');
  return { ids: data.ids, revision: data.revision };
}

export function registerLearningRoutes(app: Express, store = adminDb) {
  app.post('/api/learning/shortcuts', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    if (user.uid.includes('/')) { res.sendStatus(400); return; }

    const body = req.body ?? {};
    const { role, ids, revision } = body;
    const keys = Object.keys(body);
    const readOnly = keys.length === 1;
    if (!keys.includes('role') || !isShortcutRole(role) || (!readOnly && (
      keys.length !== 3 || !keys.includes('ids') || !keys.includes('revision') ||
      !isShortcutList(ids, role) || !Number.isSafeInteger(revision) || revision < 0
    ))) {
      res.sendStatus(400);
      return;
    }

    try {
      // Role selects a UI preference set only. The verified token owns both sets.
      const ref = store.collection('users').doc(user.uid).collection('private').doc('shortcuts-' + role);
      if (readOnly) {
        res.json(storedShortcuts((await ref.get()).data(), role));
        return;
      }
      const result = await store.runTransaction(async tx => {
        const current = storedShortcuts((await tx.get(ref)).data(), role);
        // A successful write whose acknowledgement was lost may arrive again.
        if (sameShortcuts(current.ids, ids)) return { status: 200, snapshot: current };
        if (current.revision !== revision) return { status: 409, snapshot: current };
        const snapshot = { ids, revision: current.revision + 1 };
        if (!Number.isSafeInteger(snapshot.revision)) throw new Error('Revision exhausted');
        tx.set(ref, snapshot);
        return { status: 200, snapshot };
      });
      res.status(result.status).json(result.snapshot);
    } catch { res.sendStatus(503); }
  });

  app.post('/api/learning/sync', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    if (user.uid.includes('/') || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)
        || JSON.stringify(req.body).length > 150000) {
      res.sendStatus(400);
      return;
    }
    const includeTutor = Object.hasOwn(req.body, 'tutor');
    if (includeTutor && (!req.body.tutor || typeof req.body.tutor !== 'object' || Array.isArray(req.body.tutor)
        || JSON.stringify(req.body.tutor).length > 60000)) {
      res.sendStatus(400);
      return;
    }
    try {
      const ref = store.collection('users').doc(user.uid).collection('private').doc('journey');
      const result = await store.runTransaction(async tx => {
        const previous = (await tx.get(ref)).data() || null;
        const journey = mergeJourney(previous, req.body);
        // One transaction for both device histories. Older clients neither
        // receive nor erase the tutor data when updating their passport.
        const tutor = mergeTutorProgress(previous?.tutor, req.body.tutor);
        const snapshot = previous?.tutor || includeTutor ? { ...journey, tutor } : journey;
        if (JSON.stringify(previous) !== JSON.stringify(snapshot)) tx.set(ref, snapshot);
        return includeTutor ? { journey, tutor } : { journey };
      });
      res.json(result);
    } catch { res.sendStatus(503); }
  });

  app.post('/api/learning/rooms/:id/play', async (req, res) => {
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    const id = req.params.id;
    if (!/^[A-Z0-9]{6}$/.test(id)) { res.sendStatus(400); return; }
    const room = store.collection('studyRooms').doc(id);
    const source = room.collection('private').doc('arena');
    try {
      await store.runTransaction(async tx => {
        const snapshot = await tx.get(room);
        const members = snapshot.get('members');
        if (!Array.isArray(members) || !members.includes(user.uid)) throw conflict;
        const data = (await tx.get(source)).data();
        const state = data?.created === snapshot.createTime?.toMillis() && data ? data.arena : { events: [], scores: [] };
        const player = { uid: user.uid, name: (user.name || 'Bạn học').slice(0, 80) };
        const arena = playTurn(state, members, player, id, req.body, Date.now());
        // The private source is never writable by room members. Mirror only public game data.
        tx.set(source, { created: snapshot.createTime!.toMillis(), arena });
        tx.update(room, { arena });
      });
      res.sendStatus(204);
    } catch (err) { res.sendStatus(err === conflict ? 409 : 503); }
  });
}
