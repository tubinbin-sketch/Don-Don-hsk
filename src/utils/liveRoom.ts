import { buildRoomQuiz } from './roomQuiz';

export type Desk = { avatar: number; decor: number; souvenir?: number };
export type RoomSignal =
  | { kind: 'invite' }
  | { kind: 'join' | 'end'; game: string }
  | { kind: 'answer'; game: string; round: number; choice: number }
  | ({ kind: 'desk' } & Desk);

type RoomEvent = { id: string; uid: string; name: string; time: number; signal?: RoomSignal };
type Player = { uid: string; name: string; answers: number[]; score: number };
export type Duel = {
  id: string; since: number; players: Player[];
  questions: ReturnType<typeof buildRoomQuiz>; complete: boolean;
};
export type SharedDesk = Desk & { uid: string; name: string };
const lifetime = 10 * 60 * 1000;
const validSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < 3;

// Replay the room's ordered, member-authored events. Never accept a submitted total.
export function liveRoom(events: RoomEvent[], members: string[], now: number) {
  const desks = new Map<string, SharedDesk>();
  let duel: Duel | undefined;
  for (const { id, uid, name, time, signal } of events) {
    if (!signal || !members.includes(uid) || !Number.isFinite(time) || time > now + 30000) continue;
    if (signal.kind === 'desk') {
      if (validSlot(signal.avatar) && validSlot(signal.decor)) {
        const city = signal.souvenir;
        desks.set(uid, { uid, name, avatar: signal.avatar, decor: signal.decor,
          ...(typeof city === 'number' && Number.isInteger(city) && city >= 0 && city < 6 ? { souvenir: city } : {}) });
      }
      continue;
    }
    if (duel && time - duel.since >= lifetime) duel = undefined;
    if (signal.kind === 'invite') {
      if (!duel || duel.complete) {
        duel = { id, since: time, players: [{ uid, name, answers: [], score: 0 }],
          questions: buildRoomQuiz(id), complete: false };
      }
      continue;
    }
    if (!duel || signal.game !== duel.id || duel.complete) continue;
    const player = duel.players.find(p => p.uid === uid);
    if (signal.kind === 'join' && !player && duel.players.length === 1) {
      duel.players.push({ uid, name, answers: [], score: 0 });
    } else if (signal.kind === 'end' && player) {
      duel = undefined;
    } else if (signal.kind === 'answer' && player && duel.players.length === 2 && signal.round === player.answers.length) {
      const q = duel.questions[signal.round];
      if (!q || !Number.isInteger(signal.choice) || signal.choice < 0 || signal.choice >= q.choices.length) continue;
      player.answers.push(signal.choice);
      if (q.choices[signal.choice] === q.word.meaning) player.score++;
      const count = duel.questions.length;
      duel.complete = duel.players.every(p => p.answers.length === count);
    }
  }
  if (duel && now - duel.since >= lifetime) duel = undefined;
  return { duel, desks: [...desks.values()] };
}
