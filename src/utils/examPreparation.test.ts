import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import { daysToExam, dueCardsByLevel, examPreparation } from './examPreparation';
import { mergeTutorProgress, type ExamSummary } from './tutorHistory';
import { applySrsRatingToRecords } from './hskStudyHelpers';

const now = new Date(2028, 1, 28, 23, 59).getTime();
const goal = { level: 3, date: '2028-03-01', at: now - 20 };
const exam: ExamSummary = { id: 'a', at: now - 15, level: 3, score: 143, pass: 180, max: 300,
  skills: [{ skill: 'listening', correct: 4, total: 8 }, { skill: 'reading', correct: 1, total: 5 }] };

test('Exam dates follow calendar boundaries on leap years and older devices cannot bring back a removed date', () => {
  assert.equal(daysToExam(goal.date, '2028-02-28'), 2);
  assert.equal(daysToExam('2028-01-01','2027-12-31'), 1);
  assert.equal(daysToExam('2028-01-01','2028-01-02'), -1);
  assert.equal(daysToExam('2027-02-29','2027-01-02'), null);
  const saved = mergeTutorProgress({ examGoal: goal }, { examGoal: { ...goal, date: '2028-04-31', at: now } }, now);
  assert.deepEqual(saved.examGoal, goal);
  const cleared = mergeTutorProgress(saved, { examGoal: { ...goal, date: '', at: now - 1 } }, now);
  assert.equal(mergeTutorProgress(cleared, saved, now).examGoal?.date, '');
  assert.equal(mergeTutorProgress({ clearedAt: now }, saved, now).examGoal, undefined);
});

test('Plan uses up to three distinct exams from this level, weights real totals and treats the deadline separately', () => {
  const history = mergeTutorProgress({ examGoal: goal }, { exams: [
    { ...exam, at: now - 200 }, { ...exam, at: now - 160, id: 'b', score: 222 },
    { ...exam, id: 'c', level: 4 }, { ...exam, id: 'old', at: now - 91 * 86400000 }, exam,
  ] }, now);
  const summary = examPreparation(history, 3, 5, now);
  assert.equal(summary.cards, 3);
  assert.equal(summary.recent.length, 2);
  assert.equal(summary.passes, 1);
  assert.equal(summary.totals[1].total, 10);
  assert.equal(summary.suggestion.to, '/luyen-tap/sach/3/reading');
  assert.equal(examPreparation(history, 4, 33, now).days, null);
  const today = examPreparation(history, 3, 40, now + 2*86400000);
  assert.equal(today.cards, 0);
  assert.equal(today.suggestion.to, '/?muc=gia-su&on=nghe');
});

test('Review pace excludes unrelated, removed and already learned cards', () => {
  const deck = INITIAL_VOCAB_SLIDES.slice(0,4).map((s,i) => ({ ...s, hskLevel: i ? 'HSK 4' : 'HSK 1', learned: i === 1 }));
  const records = deck.reduce((r,s) => applySrsRatingToRecords(r,s,'forgot',now), {});
  const totals = dueCardsByLevel(deck.slice(0,3), records, now);
  assert.equal(totals[1],1);
  assert.equal(totals[4],1);
});
