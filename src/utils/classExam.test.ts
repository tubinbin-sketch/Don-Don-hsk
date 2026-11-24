import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASS_EXAM_PRESETS,
  matchExamFiles,
  presetAnswers,
  sanitizeClassExamInput,
  testNumberFromFileName,
} from './classExam';

test('testNumberFromFileName reads the last number in the name', () => {
  assert.equal(testNumberFromFileName('HSK1-de-03.pdf'), 3);
  assert.equal(testNumberFromFileName('（一级）10.mp3'), 10);
  assert.equal(testNumberFromFileName('de.pdf'), null);
});

test('matchExamFiles pairs each PDF with the audio file of the same number', () => {
  const pdf = (n: string) => new File(['x'], n, { type: 'application/pdf' });
  const mp3 = (n: string) => new File(['x'], n, { type: 'audio/mpeg' });
  const { tests, unmatchedAudio } = matchExamFiles([
    pdf('HSK1-de-02.pdf'),
    pdf('HSK1-de-01.pdf'),
    mp3('（一级）1.mp3'),
    mp3('（一级）2.mp3'),
    mp3('（一级）9.mp3'),
  ]);
  assert.deepEqual(tests.map((t) => [t.number, t.pdf.name, t.audio?.name]), [
    [1, 'HSK1-de-01.pdf', '（一级）1.mp3'],
    [2, 'HSK1-de-02.pdf', '（一级）2.mp3'],
  ]);
  assert.deepEqual(unmatchedAudio.map((a) => a.name), ['（一级）9.mp3']);
});

test('the HSK 1 preset has 40 valid answers for each of the 10 tests', () => {
  const preset = CLASS_EXAM_PRESETS.find((p) => p.id === 'hsk1-moni-10');
  assert.ok(preset);
  for (let n = 1; n <= 10; n++) {
    const exam = sanitizeClassExamInput({ name: 'x', level: 1, fileId: 'class-exams/c/a.pdf', answers: presetAnswers(preset, n) });
    assert.ok(exam);
    assert.equal(exam.answers.length, 40);
    assert.equal(exam.answers.filter((a) => a === null).length, 0, `test ${n} has an unreadable answer`);
  }
});

test('sanitizeClassExamInput rejects an exam without a file', () => {
  assert.equal(sanitizeClassExamInput({ name: 'x', level: 1 }), null);
});
