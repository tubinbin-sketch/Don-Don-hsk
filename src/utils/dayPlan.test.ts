import test from 'node:test';
import assert from 'node:assert/strict';
import { dayPlan } from './dayPlan';
import { learnerKey, progressKeys } from './learnerStorage';
import { splitStudyTick, studyActivity, studyMsForTick, IDLE_LIMIT_MS } from './studyTime';

const empty = { words: 0, listening: 0, practice: 0 };
test('count only actual learning views, including home subpages', () => {
  assert.equal(studyActivity('/', '?muc=gia-su'), 'words');
  assert.equal(studyActivity('/', '?tranh=1'), 'words');
  assert.equal(studyActivity('/', '?muc=ke-hoach'), null);
  assert.equal(studyActivity('/', '?muc=tien-do'), null);
  assert.equal(studyActivity('/shadowing/', '?city=test'), 'listening');
  assert.equal(studyActivity('/hoc', '?luyen=5'), 'practice');
  assert.equal(studyActivity('/tu-dien', '?tranh=1'), null);
});

test('split a partial tick at local midnight, preserving fractional seconds', () => {
  assert.deepEqual(splitStudyTick(15000, new Date(2026,0,1,0,0,4,500)), [
    {day:'2025-12-31',seconds:10.5}, {day:'2026-01-01',seconds:4.5}
  ]);
  assert.deepEqual(splitStudyTick(35, new Date(2026,0,1)), [{day:'2025-12-31',seconds:.035}]);
});

test('a resumed learner gets credit only up to the idle boundary', () => {
  const tick = { lastTickAt: IDLE_LIMIT_MS-1700, lastInteractionAt:0, now:180000,
    visible:true, onStudyPath:true, mediaPlaying:false };
  assert.equal(studyMsForTick(tick),1700);
  assert.equal(studyMsForTick({...tick, visible:false}),0);
  assert.equal(studyMsForTick({...tick, lastTickAt: IDLE_LIMIT_MS}),0);
  assert.equal(studyMsForTick({...tick, mediaPlaying:true}),60000);
});

test('the remaining minutes always add up, including older unclassified study time', () => {
  for (const goal of [5,10,15,20,30,45,60]) {
    for (let done = 0; done <= goal+1; done++) {
      const rows = dayPlan(goal, done, empty, 'listening');
      assert.equal(rows.reduce((n,r)=>n+r.remaining,0), Math.max(0,goal-done));
      assert.ok(rows.every(r=>r.remaining>0));
    }
  }
  assert.equal(dayPlan(15,14,empty,'listening')[0].activity,'listening');
});

test('redistribute time after practice and respect individual learning priorities', () => {
  const first = dayPlan(15,0,empty,'listening');
  assert.equal(first[0].activity,'listening');
  assert.equal(first[0].remaining,6);
  assert.ok(dayPlan(15,8,{...empty,listening:480},'listening').every(r=>r.activity!=='listening'));
  assert.deepEqual(dayPlan(15,15,empty,'practice'),[]);
});

test('activity summaries are scoped to a learner and distinct from the daily total', () => {
  const key = progressKeys.timeByActivity;
  assert.notEqual(learnerKey(key,'a'),learnerKey(key,'b'));
  assert.notEqual(learnerKey(key,'a'),learnerKey(key,null));
  assert.notEqual(learnerKey(key,'a'),learnerKey(progressKeys.time,'a'));
});
