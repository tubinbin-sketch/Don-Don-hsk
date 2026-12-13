import test from 'node:test';
import assert from 'node:assert/strict';
import { liveRoom, type RoomSignal } from './liveRoom';
import { buildRoomQuiz } from './roomQuiz';

const members = ['a', 'b', 'c'];
function event(uid: string, signal: RoomSignal, time = 1) {
  return { uid, name: uid, signal, id: signal.kind === 'invite' ? 'seed' : time + uid, time };
}
const invite = event('a', { kind: 'invite' });
const join = event('b', { kind: 'join', game: 'seed' });
const questions = buildRoomQuiz('seed');
function answer(uid: string, round: number, offset = 0) {
  const q = questions[round];
  const choice = (q.choices.indexOf(q.word.meaning) + offset) % q.choices.length;
  return event(uid, { kind: 'answer', game: 'seed', round, choice });
}

test('a live challenge accepts the first other member and one sequential answer per round', () => {
  const events = [invite, answer('a', 0), { ...join, uid: 'a' }, { ...join, uid: 'x' }, join,
    { ...join, uid: 'c' }, answer('b', 1), answer('c', 0), answer('a', 0), answer('a', 0, 1),
    event('b', { kind: 'answer', round: 0, choice: 99, game: 'seed' }),
    event('c', { kind: 'end', game: 'seed' }), event('a', { kind: 'end', game: 'old' })];
  const { duel } = liveRoom(events, members, 2);
  assert.deepEqual(duel?.players.map(p => [p.uid, p.score, p.answers.length]), [['a', 1, 1], ['b', 0, 0]]);
  assert.equal(duel?.complete, false);
  assert.equal(liveRoom(events, members, 600001).duel, undefined);
  assert.equal(liveRoom([...events, event('b', { kind: 'end', game: 'seed' })], members, 3).duel, undefined);
});

test('both clients reconstruct results from answers and can start a fresh match', () => {
  const events = [invite, join, ...questions.flatMap((_, i) => [answer('b', i, 1), answer('a', i)])];
  const { duel } = liveRoom(events, members, 10);
  assert.equal(duel?.complete, true);
  assert.deepEqual(duel?.players.map(p => p.score), [6, 0]);
  assert.equal(liveRoom([...events, { ...invite, id: 'next' }], members, 10).duel?.players.length, 1);
});

test('only valid desk settings from room members are shared and later updates replace earlier ones', () => {
  const desk = event('a', { kind: 'desk', avatar: 0, decor: 2 });
  const { desks } = liveRoom([desk, { ...desk, uid: 'x' }, event('a', { kind: 'desk', avatar: 2, decor: 1 }),
    event('b', { kind: 'desk', avatar: 3, decor: 2 }), event('a', { kind: 'desk', avatar: 1, decor: -1 })], members, 3);
  assert.deepEqual(desks, [{ uid: 'a', name: 'a', avatar: 2, decor: 1 }]);
});

test('concurrent invitations do not interrupt a game and late responses cannot join the next game', () => {
  const other = { ...event('c', { kind: 'invite' }, 100), id: 'next' };
  const active = [invite, join, other];
  assert.equal(liveRoom(active, members, 100).duel?.id, 'seed');
  const afterTimeout = [...active, { ...other, time: 600002 }, { ...join, time: 600003 }];
  const { duel } = liveRoom(afterTimeout, members, 600004);
  assert.equal(duel?.id, 'next');
  assert.deepEqual(duel?.players.map(p => p.uid), ['c']);
});
