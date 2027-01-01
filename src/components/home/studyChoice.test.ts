import test from 'node:test';
import assert from 'node:assert/strict';
import { studyChoice } from './studyChoice';

test('preserve the usual resume action unless a different session was chosen', () => {
  for (const minutes of [null, '15', 'invalid']) assert.equal(studyChoice(minutes, 1, 0, false), null);
  assert.match(studyChoice('5', 1, 4, false)!.description, /4 từ/);
  assert.equal(studyChoice('5', 1, 0, true)!.path, '/?muc=gia-su&phut=5');
});
test('extended practice continues from completed work at the right level', () => {
  assert.equal(studyChoice('30', 1, 0, false)!.path, '/?muc=buoi-hoc&phut=30');
  assert.equal(studyChoice('30', 1, 0, true)!.path, '/shadowing?city=beijing');
  assert.equal(studyChoice('30', 6, 0, true)!.path, '/shadowing?city=shanghai');
});
