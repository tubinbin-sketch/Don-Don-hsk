import test from 'node:test';
import assert from 'node:assert/strict';
import { stripLegacyPlaceholderStats } from '../components/classroom/classroomRosterData';

test('bỏ ba chuỗi số liệu giả mà bản cũ đã lưu vào máy', () => {
  const legacy = {
    name: 'Lan',
    totalPoints: 80,
    vocabScore: '18/18 từ',
    writingScore: '95% độ chuẩn nét',
    quizScore: '10/10 câu đúng',
  };
  const cleaned = stripLegacyPlaceholderStats(legacy);
  assert.equal(cleaned.vocabScore, '');
  assert.equal(cleaned.writingScore, '');
  assert.equal(cleaned.quizScore, '');
  assert.equal(cleaned.name, 'Lan');
  assert.equal(cleaned.totalPoints, 80, 'điểm thật được giữ nguyên');
});

test('số liệu thật không bị đụng tới, kể cả khi trùng một phần', () => {
  const real = { vocabScore: '18/18 từ', writingScore: '88% độ chuẩn nét', quizScore: '9/10 câu đúng' };
  assert.deepEqual(stripLegacyPlaceholderStats(real), real);
});
