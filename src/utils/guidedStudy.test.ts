import test from 'node:test';
import assert from 'node:assert/strict';
import { answerOptions } from './guidedStudy';
import { gradeContour, pitchTrace } from './toneShape';
import { reward } from './passport';
import { scheduleSrsReview } from './hskStudyHelpers';
import { missions, matchReply } from '../data/cityMissions';
import { practicalChinese } from '../data/practicalChinese';

test('a quiz excludes duplicate meanings and alternative senses of the target', () => {
  const word = { id: '1', hanzi: '水', meaning: 'nước' };
  const words = [word, { ...word, meaning: 'chất lỏng' }, { ...word, hanzi: '水分' },
    { ...word, hanzi: '茶', meaning: 'trà' }];
  assert.deepEqual(answerOptions(word, words, 'meaning').sort(), ['nước', 'trà']);
  assert.deepEqual(answerOptions(word, [], 'hanzi'), ['水']);
});

test('repeated lapses shorten intervals without making a hard grade last longer than good', () => {
  const difficult = { lapses: 4, reviewCount: 5, intervalDays: 12, easeFactor: 1.3 };
  const days = (grade: 'hard' | 'good' | 'mastered') => scheduleSrsReview(difficult, grade).intervalDays;
  assert.ok(days('hard') <= days('good') && days('good') < days('mastered'));
  assert.ok(days('good') < scheduleSrsReview({ ...difficult, lapses: 0 }, 'good').intervalDays);
});

test('pitch estimation prefers the right contour and ignores silence and neutral tones', () => {
  const rate = 16000;
  let phase = 0;
  const samples = Float32Array.from({ length: rate }, (_, i) => {
    phase += 2 * Math.PI * 150 * 2 ** (i / rate * .5) / rate;
    return .3 * Math.sin(phase);
  });
  const trace = pitchTrace(samples, rate);
  assert.ok(trace.length > 40);
  assert.ok(gradeContour(trace, 2)!.score > gradeContour(trace, 4)!.score);
  assert.ok(gradeContour([...trace].reverse(), 4)!.score > gradeContour(trace, 4)!.score);
  assert.equal(gradeContour(trace, 5), null);
  assert.equal(gradeContour(pitchTrace(new Float32Array(rate), rate), 1), null);
  assert.deepEqual(pitchTrace(samples, -1), []);
});

test('coins are awarded once per day or new stamp and owned items are free to switch', () => {
  const start = { coins: 0, stamps: [], owned: [0], outfit: 0, lastReward: '' };
  const dress = { kind: 'dress', index: 1 } as const;
  const stamp = { kind: 'stamp', index: 2 } as const;
  assert.equal(reward(start, dress, '1'), start);
  const p = reward(start, { kind: 'lesson' }, '1');
  assert.equal(reward(p, { kind: 'lesson' }, '1').coins, 10);
  assert.equal(reward(p, { kind: 'lesson' }, '2').coins, 20);
  const q = reward(reward(p, stamp, '1'), stamp, '2');
  assert.equal(q.coins, 20);
  assert.equal(reward(reward(q, dress, '1'), dress, '2').coins, 10);
});

test('each of the six scenarios has three answerable prompts and rejects unrelated input', () => {
  assert.equal(missions.length, 6);
  for (const m of missions) {
    assert.equal(m.turns.length, 3);
    for (const turn of m.turns) {
      assert.ok(matchReply(turn, turn.sample));
      assert.ok(matchReply(turn, turn.alternatives[0]));
      assert.ok(!matchReply(turn, '不太清楚'));
    }
  }
  assert.ok(matchReply(missions[0].turns[0], '我要 1 碗面！'));
});

test('usage notes link both directions and only offer appropriate measures', () => {
  assert.equal(practicalChinese('知道').near?.other, '了解');
  assert.equal(practicalChinese('了解').near?.other, '知道');
  assert.deepEqual(practicalChinese('水').measures.map(m => m.example), ['一杯水', '一瓶水']);
  assert.deepEqual(practicalChinese('便宜').antonyms, ['贵']);
  assert.deepEqual(practicalChinese('忽然').measures, []);
});
