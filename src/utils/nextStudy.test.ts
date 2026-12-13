import assert from 'node:assert/strict';
import test from 'node:test';
import { balance, mergeJourney } from './journey';
import { placement, dailyAction, evaluatePlacement } from './placement';
import { MINI_EXAMS } from '../data/hskExams/mini';
import { allQuestions, validateExam } from './hskExam';
import { examsForLevel, findExam } from '../data/hskExams';
import { contourFeedback } from './toneShape';
import { practicalChinese } from '../data/practicalChinese';
import { v2EntryToDictEntry } from './dictionaryV2Types';
import { playTurn } from '../../server/routes/learningRoutes';
import { liveRoom } from './liveRoom';
import { buildRoomQuiz, studyDay } from './roomQuiz';
import { validateAndSanitizeBinBinChatPayload } from '../../server/services/geminiAiService';

const now = Date.parse('2026-03-15T16:59:00Z');
const day = studyDay(now);
const position = { id: 'intro-水', hanzi: '水', step: 2, at: now - 1 };

test('joining devices deduplicates grants, food and expenses and respects completion', () => {
  const a = mergeJourney(null, { days: [day], stamps: [3], petDays: [day], position }, now);
  const b = mergeJourney(null, { days: [day], stamps: [3, 5], owned: [1], outfit: 1, dressedAt: now,
    petDays: [day], souvenir: 5, decoratedAt: now, position: { ...position, step: 5, at: now } }, now);
  const both = mergeJourney(a, b, now);
  assert.deepEqual(mergeJourney(both, a, now), both);
  assert.deepEqual(mergeJourney(both, b, now), both);
  assert.equal(balance(both), 20);
  assert.equal(both.outfit, 1);
  assert.equal(both.position?.step, 5);
  assert.equal(both.souvenir, 5);
  assert.deepEqual(both.petDays, [day]);
});

test('restrict cosmetics, dates, progress and unexpected fields in journey updates', () => {
  const data = mergeJourney(null, { days: ['2026-02-31','2030-01-01'], owned: [1, 3, 5], outfit: 1,
    stamps: [-1, 6], souvenir: 2, decoratedAt: now, petDays: [day], position: { ...position, step: 7 },
    medals: ['first-steps','invented'] }, now);
  assert.equal(balance(data), 0);
  assert.deepEqual(data.owned, [0]);
  assert.deepEqual(data.medals, ['first-steps']);
  assert.deepEqual(data.petDays, []);
  assert.equal(data.souvenir, -1);
  assert.equal(data.position, null);
});

test('placement targets the weakest skill and prioritizes overdue cards across VN midnight', () => {
  assert.equal(placement.length, 12);
  assert.equal(evaluatePlacement([]).level, 1);
  const perfect = evaluatePlacement(placement.map(q => q.correct), now);
  assert.equal(perfect.level, 6);
  const plan = evaluatePlacement(placement.map(q => q.kind === 'writing' ? -1 : q.correct), now);
  assert.equal(plan.focus, 'writing');
  assert.match(dailyAction(plan, 0, now).path, /writing$/);
  assert.equal(dailyAction(plan, 4, now).path, '/flashcard');
  assert.equal(dailyAction(plan, 0, now + 60000).day, 2);
  assert.equal(dailyAction(plan, 0, now + 7 * 86400000).day, 1);
});

test('each short HSK paper is reachable, timed and valid with three skills', () => {
  assert.deepEqual(MINI_EXAMS.map(e => e.level), [3,4,5,6]);
  for (const exam of MINI_EXAMS) {
    assert.equal(findExam(exam.id), exam);
    assert.ok(examsForLevel(exam.level).includes(exam));
    assert.ok(exam.durationMin > 0);
    assert.deepEqual(validateExam(exam), []);
    assert.equal(allQuestions(exam).length, 9);
    assert.deepEqual(exam.sections.map(s => s.skill), ['listening', 'reading', 'writing']);
  }
});

test('give actionable pitch feedback only for valid contours', () => {
  assert.match(contourFeedback(2, [0,0,-1,-2,-3]), /nâng giọng/);
  assert.match(contourFeedback(3, [0,0,0,0,1]), /giữa/);
  assert.match(contourFeedback(4, [0,1,1,1,1]), /hạ nhanh/);
  assert.equal(contourFeedback(4, [0,0,NaN,0,0]), '');
});

test('preserve dictionary senses, put everyday meaning first and link both sides of confusing pairs', () => {
  const vi = ['họ [Lý]', 'quả mận', 'LT: 个'];
  const e = v2EntryToDictEntry({ id: '李|li3', s:'李', py:'lǐ', pyn:'li3', vi });
  assert.deepEqual(e.meaningsVi, ['quả mận', vi[0], vi[2]]);
  assert.equal(practicalChinese('能').near?.other, '会');
  assert.equal(practicalChinese('会').near?.other, '能');
  assert.ok(practicalChinese('或者').near?.example.includes('还是'));
});

test('room server scores the submitted choices and discards client totals', () => {
  const room = 'ABC123';
  const choices = buildRoomQuiz(day + room).map(q => q.choices.findIndex(x => x !== q.word.meaning));
  const attempt = { kind: 'daily' as const, day, choices, score: 6 };
  const submit = (picks: number[]) => playTurn({ scores: [], events: [] }, ['a'],
    { uid: 'a', name: 'An' }, room, { ...attempt, choices: picks }, now);
  assert.equal(submit(choices).scores[0].score, 0);
  assert.throws(() => submit([]));
  assert.throws(() => submit(choices.map(() => -1)));
});

test('duels require room membership, reject replayed answers and expire after ten minutes', () => {
  const a = { uid: 'a', name: 'Anh' }, b = { uid: 'b', name: 'Bình' };
  const members = [a.uid, b.uid];
  const start = playTurn({ scores: [], events: [] }, members, a, 'ABC123', { kind:'invite' }, now);
  const game = start.events[0].id;
  const join = { kind: 'join' as const, game };
  assert.throws(() => playTurn(start, members, { uid:'c', name:'C' }, 'ABC123', join, now));
  assert.throws(() => playTurn(start, members, b, 'ABC123', join, now + 600000));
  const active = playTurn(start, members, b, 'ABC123', join, now);
  const move = { kind:'answer' as const, game, round: 0, choice: 1 };
  const next = playTurn(active, members, a, 'ABC123', move, now);
  assert.throws(() => playTurn(next, members, a, 'ABC123', move, now));
  assert.equal(liveRoom(next.events, members, now).duel?.players[0].answers.length, 1);
});

test('conversation accepts limited text context, never audio attachments', () => {
  const turn = { actionType: 'conversation', prompt: '你喜欢什么？我喜欢喝茶。', history: [{role:'model', text:'你好！'}] };
  assert.equal(validateAndSanitizeBinBinChatPayload(turn).ok, true);
  assert.equal(validateAndSanitizeBinBinChatPayload({ ...turn, audio: 'blob' }).ok, false);
});
