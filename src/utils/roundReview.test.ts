import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPairPlayer, type Playback } from './pairPlayer';
import { summarizeRound } from './roundReview';
import { makeSession, retryMisses, type TutorQuestion } from './tutorSession';
import { STARTER_DECK } from './starterDeck';
import { levelDeck } from './tutorLevels';

const [a,b,c] = STARTER_DECK;
const questions: TutorQuestion[] = [a,b,c].map(word => ({ word, choices:[a,b,c], mode:'listen', reason:'' }));

test('reading with help, wrong answers and unanswered questions stay separate', () => {
  const result = summarizeRound(questions, [a.hanzi,c.hanzi,''], [0,1,1]);
  assert.deepEqual(result, {
    listening:{correct:0,total:0}, reading:{correct:1,total:2},
    review:[
      {question:questions[0], wrong:null, viaReading:true},
      {question:questions[1], wrong:c, viaReading:true},
    ],
  });
});

test('a choice missing from the options cannot affect a score or a retry', () => {
  const picks = [b.hanzi,'不存在',c.hanzi];
  const {listening, review} = summarizeRound(questions,picks,[]);
  assert.deepEqual(listening,{correct:1,total:2});
  assert.deepEqual(review,[{question:questions[0],wrong:b,viaReading:false}]);
  assert.deepEqual(retryMisses(questions,picks).map(q=>q.word),[a]);
});

test('regular reading questions never become listening errors, even with repeated assistance indices', () => {
  const result = summarizeRound([{...questions[0],mode:'character'},questions[1]],[a.hanzi,b.hanzi],[0,0]);
  assert.deepEqual(result,{listening:{correct:1,total:1}, reading:{correct:1,total:1}, review:[]});
});

test('retry changes an identity shuffle without mutating question order', () => {
  const retry = retryMisses(questions, [c.hanzi], () => .999);
  assert.deepEqual(retry[0].choices,[b,c,a]);
  assert.deepEqual(questions[0].choices,[a,b,c]);
});

function fakePlayer(fails = '') {
  let generation = 0;
  const calls: string[] = [];
  const states: (Playback | null)[] = [];
  const player = createPairPlayer(s => states.push(s), {
    generation: () => generation,
    stop: () => { generation++; },
    play: async (text, _, opts) => {
      generation++;
      calls.push(text);
      if (text === fails) opts?.onUnavailable?.();
    }
  });
  return {player, calls, states, interrupt: () => generation++};
}

test('an unavailable first word does not start the second or overwrite the error', async () => {
  const {player,calls,states} = fakePlayer('甲');
  await player.play(0,'甲','乙');
  assert.deepEqual(calls,['甲']);
  assert.equal(states.at(-1)?.stage,'error');
});

test('stop resolves a pending delay and leaves no stale second word', async () => {
  const {player,calls,states} = fakePlayer();
  const playing = player.play(0,'甲','乙');
  await Promise.resolve();
  assert.equal(states.at(-1)?.stage,'pause');
  player.stop();
  await playing;
  assert.deepEqual(calls,['甲']);
});

test('switching rows during playback cancels the older sequence', async () => {
  const {player,calls,states} = fakePlayer();
  await Promise.all([player.play(0,'甲','乙'),player.play(1,'丙')]);
  assert.deepEqual(calls,['甲','丙']);
  assert.deepEqual(states.map(s => s?.id),[0,1,undefined]);
});

test('an outside player can take over the shared speech channel during the pause', async () => {
  const {player,calls,interrupt,states} = fakePlayer();
  const playing = player.play(0,'甲','乙');
  await Promise.resolve();
  interrupt();
  await playing;
  assert.deepEqual(calls,['甲']);
  assert.equal(states.at(-1),null);
});

test('a second word failure remains visible until a successful replay', async () => {
  const {player,calls,states} = fakePlayer('乙');
  await player.play(0,'甲','乙');
  assert.deepEqual(calls,['甲','乙']);
  assert.deepEqual(states.at(-1),{id:0, stage:'error', text:'乙', pair:true});
  await player.play(0,'甲');
  assert.equal(states.at(-1),null);
});

test('new rounds rotate read-only prompts without clearing outstanding listening mistakes', () => {
  const words = levelDeck(STARTER_DECK,5).words;
  const history = words.slice(0,3).map((w,i)=>({ word:w.hanzi, mode:'meaning' as const, missed:false, at:100+i }));
  const next = makeSession(words,{},history,5,'quick-listen');
  assert.deepEqual(next.map(q=>q.word),[words[3],words[4],words[0]]);
  const withMistake = makeSession(words,{},[
    {word:words[2].hanzi, mode:'listen', missed:true, at:90}, ...history
  ],5,'quick-listen');
  assert.equal(withMistake[0].word,words[2]);
});
