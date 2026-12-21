import test from 'node:test';
import assert from 'node:assert/strict';
import { skillReviews, tutorPlan, wordMemory } from './tutorCoach';
import { mergeTutorProgress, type Recall } from './tutorHistory';
import { makeSession } from './tutorSession';

const day = 86400000;
const now = Date.UTC(2026,1,1);
function answer(n: number, missed = false, word = '水'): Recall {
  return { word, missed, mode: 'listen', at: now + n * day };
}

test('Repeated taps do not push review beyond the scheduled interval and lapses reset it', () => {
  const rows = [answer(0), answer(.1), answer(.2)];
  for (const [at, delay] of [[0,1],[1,3],[4,7],[11,14],[25,30],[55,30]]) {
    if (at) rows.push(answer(at));
    assert.equal(wordMemory(rows).memory.get('水')?.next, now + (at + delay) * day);
  }
  rows.push(answer(56,true), answer(56.25));
  assert.equal(wordMemory(rows, now + 57 * day).due.length, 0);
  assert.equal(wordMemory(rows, now + 58 * day).due.length, 1);
});

test('Only a pattern of recent errors changes focus; recent test scores take precedence over old misses', () => {
  const rows = [answer(-16,true),answer(-4,true),answer(-3)];
  assert.equal(tutorPlan({answers:rows,exams:[]},2,'reading',now).skill,'reading');
  rows.push(answer(-2,true));
  assert.equal(tutorPlan({answers:rows,exams:[]},2,'reading',now).skill,'listening');
  const test = { id:'a', level:2 as const, at:now-day, max:200, score:120, pass:120,
    skills:[{skill:'writing' as const, total:10,correct:5}] };
  assert.equal(tutorPlan({answers:rows,exams:[test]},2,'vocabulary',now).skill,'writing');
  rows.push(answer(-.5,true),answer(-.1,true));
  assert.equal(tutorPlan({answers:rows,exams:[test]},2,'vocabulary',now).skill,'listening');
});

test('Tutor repeats missed listening tasks before presenting due words and new vocabulary', () => {
  const deck = ['火','花','狗','水','书','米饭'].map(hanzi => ({ hanzi, meaning: hanzi, hskLevel:'HSK 1', pinyin:'', exampleHanzi:'', exampleMeaning:'' }));
  const round = makeSession(deck,{},[answer(-3,false,'花'),answer(-2,true),answer(-1,true)],1,'vocabulary',()=>.25,now);
  assert.equal(round[0].word.hanzi,'水');
  assert.equal(round[0].mode,'listen');
  assert.equal(round[1].word.hanzi,'花');
  assert.match(round[1].reason,/cách quãng/);
});

test('Multiple devices use a stable order when the same millisecond contains more than one answer', () => {
  const a = {answers:[answer(-1,true),answer(0)], selected:{level:1,at:now}};
  const b = {answers:[answer(0,false,'茶'),answer(-1,true)], selected:{level:4,at:now}};
  const merge = mergeTutorProgress(a,b,now);
  assert.deepEqual(merge,mergeTutorProgress(b,a,now));
  assert.deepEqual(merge,mergeTutorProgress(merge,b,now));
  assert.equal(merge.answers.length,3);
  const cleared = mergeTutorProgress(merge,{clearedAt:now},now);
  assert.deepEqual(mergeTutorProgress(cleared,a,now),{answers:[],exams:[],clearedAt:now});
});

test('reading after revealing a word never clears its listening repair in a mixed lesson', () => {
  const deck = ['茶','山','水','人','火','书'].map(hanzi => ({ hanzi, meaning: hanzi, hskLevel:'HSK 1', pinyin:'', exampleHanzi:'', exampleMeaning:'' }));
  const rows: Recall[] = [answer(-2, true), { ...answer(-.2), mode: 'meaning' }];
  const start = () => makeSession(deck, {}, rows, 1, 'reading', () => .25, now);
  const first = start()[0];
  assert.equal(first.word.hanzi, '水');
  assert.equal(first.mode, 'listen');
  assert.doesNotMatch(first.reason, /水/);
  rows.push(answer(-.1));
  assert.equal(start().some(q => q.word.hanzi === '水'), false);
});

test('two missing skills on one word are repaired separately and keep their own spacing', () => {
  const rows: Recall[] = [answer(-2, true), { ...answer(-1,true), mode:'character' }];
  const next = () => skillReviews(rows, now).get('水')!;
  assert.equal(next().last.mode, 'listen');
  rows.push(answer(-.5));
  assert.equal(next().last.mode, 'character');
  assert.equal(next().last.missed, true);
  rows.push({ ...answer(0), mode: 'character' });
  assert.equal(next().last.missed, false);
  assert.equal(next().next, now + .5 * day);
});
