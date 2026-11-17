import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allQuestions,
  buildSkillPractice,
  isAnswerCorrect,
  isAnswered,
  scoreExam,
  validateExam,
  type HskExam,
} from '../hskExam';
import { HSK_EXAMS, HSK_EXTRA_WRITING } from '../../data/hskExams';
import { PICTURE_KEYS } from '../../components/hskExam/hskPictureKeys';

test('đề HSK: dữ liệu hợp lệ (mã câu, đáp án, giải thích, lời đọc)', () => {
  for (const exam of HSK_EXAMS) {
    assert.deepEqual(validateExam(exam), [], exam.id);
  }
  for (const [level, parts] of Object.entries(HSK_EXTRA_WRITING)) {
    const fake = { id: `writing-${level}`, sections: [{ skill: 'writing', parts }] } as unknown as HskExam;
    assert.deepEqual(validateExam(fake), [], `viết HSK ${level}`);
  }
});

test('đề HSK: đúng số câu theo cấu trúc đề (HSK 1: 20+20, HSK 2: 35+25)', () => {
  for (const exam of HSK_EXAMS) {
    const listening = exam.sections.filter((s) => s.skill === 'listening').flatMap((s) => s.parts.flatMap((p) => p.questions)).length;
    const reading = exam.sections.filter((s) => s.skill === 'reading').flatMap((s) => s.parts.flatMap((p) => p.questions)).length;
    const expected = exam.level === 1 ? [20, 20] : [35, 25];
    assert.deepEqual([listening, reading], expected, exam.id);
  }
});

test('đề HSK: mọi hình minh họa đều có trong bộ hình', () => {
  const keys = new Set(PICTURE_KEYS);
  for (const exam of HSK_EXAMS) {
    for (const q of allQuestions(exam)) {
      if (q.picture) assert.ok(keys.has(q.picture), `${q.id}: thiếu hình ${q.picture}`);
      if (q.kind === 'choice') {
        for (const o of q.options) if (o.picture) assert.ok(keys.has(o.picture), `${q.id}: thiếu hình ${o.picture}`);
      }
    }
  }
});

test('đề HSK: đáp án không dồn vào một chữ cái', () => {
  for (const exam of HSK_EXAMS) {
    const choices = allQuestions(exam).filter((q) => q.kind === 'choice');
    const counts = new Map<string, number>();
    for (const q of choices) counts.set(q.answer, (counts.get(q.answer) || 0) + 1);
    const max = Math.max(...counts.values());
    assert.ok(max / choices.length < 0.5, `${exam.id}: ${JSON.stringify([...counts])}`);
  }
});

test('chấm câu: đúng/sai, chọn, sắp xếp (bỏ dấu câu), viết chữ', () => {
  const exam = HSK_EXAMS[0];
  const qs = allQuestions(exam);
  const judgeQ = qs.find((q) => q.kind === 'judge')!;
  assert.equal(isAnswerCorrect(judgeQ, judgeQ.kind === 'judge' ? judgeQ.answer : undefined), true);
  assert.equal(isAnswerCorrect(judgeQ, undefined), false);

  const orderQ = HSK_EXTRA_WRITING[1]![0].questions[1];
  assert.equal(orderQ.kind, 'order');
  assert.equal(isAnswerCorrect(orderQ, ['明天', '我', '去', '北京']), true);
  assert.equal(isAnswerCorrect(orderQ, ['我', '明天', '去', '北京']), true);
  assert.equal(isAnswerCorrect(orderQ, ['北京', '去', '我', '明天']), false);
  assert.equal(isAnswered(orderQ, ['我']), false);

  const typingQ = HSK_EXTRA_WRITING[1]![1].questions[0];
  assert.equal(isAnswerCorrect(typingQ, ' 你好 '), true);
  assert.equal(isAnswerCorrect(typingQ, '你们'), false);
});

test('chấm đề: mỗi kỹ năng 100 điểm, đạt từ 120', () => {
  const exam = HSK_EXAMS[0];
  const qs = allQuestions(exam);
  const all: Record<string, unknown> = {};
  for (const q of qs) all[q.id] = q.kind === 'judge' ? q.answer : q.kind === 'choice' ? q.answer : undefined;
  const full = scoreExam(exam, all as never);
  assert.equal(full.score, 200);
  assert.equal(full.passed, true);

  // Đúng hết phần nghe, sai hết phần đọc: 100 điểm, chưa đạt.
  const half: Record<string, unknown> = {};
  for (const q of qs) if (q.skill === 'listening') half[q.id] = all[q.id];
  const r = scoreExam(exam, half as never);
  assert.equal(r.score, 100);
  assert.equal(r.passed, false);
  assert.deepEqual(r.bySkill.map((s) => [s.skill, s.correct, s.total]), [
    ['listening', 20, 20],
    ['reading', 0, 20],
  ]);
});

test('luyện kỹ năng: gom các phần cùng kỹ năng từ mọi đề cùng cấp, kèm bài viết thêm', () => {
  const listening = buildSkillPractice(HSK_EXAMS, 1, 'listening')!;
  assert.equal(allQuestions(listening).length, 40);
  const writing = buildSkillPractice(HSK_EXAMS, 2, 'writing', HSK_EXTRA_WRITING[2])!;
  assert.equal(allQuestions(writing).length, 13);
  assert.equal(buildSkillPractice(HSK_EXAMS, 5, 'reading'), null);
});
