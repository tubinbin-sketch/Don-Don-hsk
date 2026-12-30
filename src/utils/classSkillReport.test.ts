import test from 'node:test';
import assert from 'node:assert/strict';
import { averagePercent, classSkillReport, reviewAssignment } from './classSkillReport';
import type { ClassStudent, ClassSubmissionRecord } from '../components/classroom/classroomRosterData';
import { PRESET_HSK_ASSIGNMENTS } from './presetClassAssignments';
import { sanitizeAssignmentForPublic } from './assignmentParser';

const pkg = { ...PRESET_HSK_ASSIGNMENTS[0].build(), rawContent: 'teacher copy' };
const [fill, word] = pkg.multipleChoiceList;
const [order] = pkg.sentenceOrderingList;
const students = ['a','b'].map(id => ({ id, studentCode: 'HV' + id, name: 'Cùng tên' } as ClassStudent));
const row: ClassSubmissionRecord = {
  id: 'new', studentUid: 'a', score: 0, assignmentId: pkg.id, submittedAt: '2026-01-23T01:02:03Z',
  answers: { mcAnswers: { [fill.id]: 'A', [word.id]: 'C' },
    selectedTokensMap: { [order.id]: order.correctTokens.slice().reverse() }, essayAnswers: { x: 'learner draft' } },
};

test('Local analytics keep zeros, do not infer missing percentages and ignore invalid scores', () => {
  assert.equal(averagePercent([0, 50, 100]), '50%');
  assert.equal(averagePercent([0]), '0%');
  assert.equal(averagePercent([null, '0', NaN, true, -1, 101, {}]), 'Chưa có dữ liệu');
});

test('Report counts just the newest attempts from this class and assignment, excluding unanswered questions and essays', () => {
  const old = { ...row, id: 'old', submittedAt: '2026-01-20T11:02:03Z', answers: { mcAnswers: { [fill.id]: 'B' } } };
  const second = { ...row, studentCode: 'hvb', studentUid: 'uid-b', answers: { mcAnswers: { [word.id]: 'B' } } };
  const subs = [row, old, second, { ...row, assignmentId: 'unrelated', studentUid: 'b' },
    { ...row, studentUid: 'someone', studentName: 'Cùng tên' }];
  const report = classSkillReport(pkg, students, subs);
  assert.equal(report.students, 2);
  assert.deepEqual(report.skills.map(s => [s.total, s.missed]), [[1,1],[2,1],[1,0]]);
  assert.deepEqual(report.retry.map(q => q.id).sort(), [order.id,word.id].sort());
  assert.deepEqual(classSkillReport(pkg, students, subs.reverse()), report);
  assert.equal(classSkillReport(sanitizeAssignmentForPublic(pkg), students, [row]).retry.length, 0);
  assert.equal(classSkillReport(pkg, students, [{ ...row, answers: { mcAnswers: [0], selectedTokensMap: null } }]).students, 0);
  assert.equal(classSkillReport(pkg, [...students, { ...students[0], studentCode: 'hvb' }], [second]).students, 0);
});

test('A teacher can preview a subset of missed questions without copying submissions, notes or answer keys to learners', () => {
  const { retry } = classSkillReport(pkg, students, [row]);
  const draft = reviewAssignment(pkg, retry.filter(q => q.skill === 'meaning'), {
    title: '  Ôn tập  ', teacher: 'GV', due: '2028-04-04',
  });
  assert.notEqual(draft.id, pkg.id);
  assert.equal(draft.sessionTitle, 'Ôn tập');
  assert.equal(draft.multipleChoiceList.length, 1);
  assert.equal(draft.essayList.length, 0);
  assert.equal(draft.sentenceOrderingList.length, 0);
  assert.ok(draft.multipleChoiceList[0].options.some(o => o.isCorrect));
  assert.doesNotMatch(JSON.stringify(draft), /teacher copy|learner draft/);
  assert.equal(sanitizeAssignmentForPublic(draft).multipleChoiceList[0].options.some(o => o.isCorrect), false);
});
