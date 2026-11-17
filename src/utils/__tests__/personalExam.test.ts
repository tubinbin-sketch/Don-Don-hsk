import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultRowsForLevel,
  expandRows,
  gradeSheet,
  matchAudioFile,
  normalizeVersion,
  normalizeSheetAnswer,
  parseAnswerKeyText,
  sanitizeAnalysis,
} from '../personalExam';

test('phiếu mặc định có đúng số câu theo cấp', () => {
  const counts = [1, 2, 3, 4, 5, 6].map((l) => expandRows(defaultRowsForLevel(l as 1)).length);
  assert.deepEqual(counts, [40, 60, 80, 100, 100, 101]);
});

test('chuẩn hóa đáp án Đúng/Sai và chữ cái', () => {
  assert.equal(normalizeSheetAnswer('judge', '√'), 'T');
  assert.equal(normalizeSheetAnswer('judge', '错'), 'F');
  assert.equal(normalizeSheetAnswer('judge', 'Sai'), 'F');
  assert.equal(normalizeSheetAnswer('choice', 'b'), 'B');
  assert.equal(normalizeSheetAnswer('choice', 'Z'), null);
  assert.equal(normalizeSheetAnswer('text', '我很好。'), '我很好');
  assert.equal(normalizeSheetAnswer('choice', '?'), null);
});

test('đọc đáp án dán vào theo số câu và chuỗi liền', () => {
  const qs = expandRows([
    { from: 1, to: 2, type: 'judge', options: 0 },
    { from: 3, to: 4, type: 'choice', options: 3 },
  ]);
  assert.deepEqual(parseAnswerKeyText('1.√ 2.× 3-B 4: c', qs), ['T', 'F', 'B', 'C']);
  assert.deepEqual(parseAnswerKeyText('√×AB', qs), ['T', 'F', 'A', 'B']);
  assert.deepEqual(parseAnswerKeyText('3.A', qs), [null, null, 'A', null]);
});

test('chấm phiếu chỉ tính câu có đáp án', () => {
  const qs = expandRows([{ from: 1, to: 4, type: 'choice', options: 4 }]);
  const r = gradeSheet(qs, ['A', 'B', null, 'D'], { 1: 'A', 2: 'C', 3: 'A' });
  assert.equal(r.correct, 1);
  assert.equal(r.gradable, 3);
  assert.equal(r.total, 4);
  assert.equal(r.percent, 33);
  assert.equal(r.byNumber[3], null);
  assert.equal(r.byNumber[4], false);
});

test('làm sạch kết quả AI', () => {
  const tests = sanitizeAnalysis(
    {
      tests: [
        {
          title: 'HSK1 第一套',
          level: 1,
          startPage: 3,
          endPage: 1,
          rows: [
            { from: 1, to: 5, type: 'judge' },
            { from: 6, to: 8, type: 'choice', options: 99 },
          ],
          answers: '√ × √ √ × A B C',
          audioFile: 'h1-1.mp3',
        },
        { level: 9, rows: [] },
      ],
    },
    20
  );
  assert.equal(tests.length, 2);
  assert.equal(tests[0].endPage, 3);
  assert.equal(tests[0].rows[1].options, 7);
  assert.deepEqual(tests[0].answers, ['T', 'F', 'T', 'T', 'F', 'A', 'B', 'C']);
  assert.equal(tests[1].title, 'Đề số 2');
  assert.equal(tests[1].level, 9);
  assert.equal(tests[1].version, '3.0');
  assert.equal(expandRows(tests[1].rows).length, 40);
  assert.equal(tests[0].version, '');
  assert.deepEqual(sanitizeAnalysis({ nope: 1 }), []);
});

test('ghép MP3 với đề', () => {
  const names = ['HSK1 de 1.mp3', 'HSK1 de 2.mp3'];
  assert.equal(matchAudioFile(names, 'HSK1 de 2.mp3', 0), 'HSK1 de 2.mp3');
  assert.equal(matchAudioFile(names, '', 1), 'HSK1 de 2.mp3');
  assert.equal(matchAudioFile(names, 'khong-co.mp3', 0), 'HSK1 de 1.mp3');
  assert.equal(matchAudioFile(['nghe.mp3'], '', 3), 'nghe.mp3');
  assert.equal(matchAudioFile(names, '', 5), '');
});

test('phân loại dạng đề HSK 2.0 / 3.0', () => {
  assert.equal(normalizeVersion('2.0', 4), '2.0');
  assert.equal(normalizeVersion('3.0', 1), '3.0');
  assert.equal(normalizeVersion('2.0', 8), '3.0');
  assert.equal(normalizeVersion('khác', 3), '');
  const [t] = sanitizeAnalysis({ tests: [{ title: 'HSK 3.0 一级', level: 1, version: '3.0', rows: [] }] });
  assert.equal(t.version, '3.0');
  assert.equal(expandRows(t.rows).length, 40);
  assert.equal(expandRows(defaultRowsForLevel(1, '2.0')).length, 40);
  assert.equal(expandRows(defaultRowsForLevel(4, '2.0')).length, 100);
});
