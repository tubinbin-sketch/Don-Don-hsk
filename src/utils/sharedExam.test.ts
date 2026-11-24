import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSharedExamInput, sharedExamAsPersonal, type SharedExam } from './sharedExam';

test('sanitizeSharedExamInput rejects an exam without a file', () => {
  assert.equal(sanitizeSharedExamInput({ name: 'x', level: 1 }), null);
});

test('sanitizeSharedExamInput keeps answers that match the sheet and drops the rest', () => {
  const exam = sanitizeSharedExamInput({
    name: '  模拟试卷 1 ',
    level: 1,
    version: '2.0',
    fileId: 'shared-exams/a.pdf',
    fileType: 'application/pdf',
    answers: ['√', '×', 'T', 'F', 'F', 'A', 'b', 'Z'],
  });
  assert.ok(exam);
  assert.equal(exam.name, '模拟试卷 1');
  assert.equal(exam.answers.length, 40);
  assert.deepEqual(exam.answers.slice(0, 8), ['T', 'F', 'T', 'F', 'F', 'A', 'B', null]);
});

test('levels 7–9 are always HSK 3.0 and unknown file types fall back to PDF', () => {
  const exam = sanitizeSharedExamInput({ level: 8, version: '2.0', fileId: 'shared-exams/a', fileType: 'text/html' });
  assert.ok(exam);
  assert.equal(exam.version, '3.0');
  assert.equal(exam.fileType, 'application/pdf');
});

test('sharedExamAsPersonal starts at page 1 because each test is its own file', () => {
  const shared = {
    id: 'e1',
    collectionId: 'c',
    collectionName: 'Bộ',
    name: 'Đề 1',
    level: 1,
    version: '2.0',
    order: 0,
    fileId: 'shared-exams/a.pdf',
    fileName: 'a.pdf',
    fileType: 'application/pdf',
    audioFileId: '',
    audioName: '',
    rows: [],
    answers: [],
    createdBy: 'u',
    createdByName: '',
    createdAt: '2026-11-24T00:00:00.000Z',
  } satisfies SharedExam;
  const personal = sharedExamAsPersonal(shared);
  assert.equal(personal.startPage, 1);
  assert.equal(personal.audioFileId, undefined);
});

test('parseSharedFileId reads the part count and rejects unsafe paths', async () => {
  const { parseSharedFileId, sharedFileBlobPaths } = await import('./sharedExam');
  const base = 'shared-exams/0123456789abcdef-HSK-01.pdf';
  assert.deepEqual(parseSharedFileId(`${base}~2`), { base, parts: 2 });
  assert.deepEqual(parseSharedFileId(base), { base, parts: 0 });
  assert.equal(parseSharedFileId('shared-exams/../x~2'), null);
  assert.equal(parseSharedFileId(`${base}~0`), null);
  assert.equal(parseSharedFileId(`${base}~99`), null);
  assert.deepEqual(sharedFileBlobPaths(`${base}~2`), [`${base}/p0`, `${base}/p1`]);
  assert.deepEqual(sharedFileBlobPaths(base), [base]);
});
