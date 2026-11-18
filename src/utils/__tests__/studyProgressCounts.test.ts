import test from 'node:test';
import assert from 'node:assert/strict';

// Môi trường trình duyệt tối thiểu: các hàm ghi tiến độ chỉ lưu khi có `window`.
const memoryStore = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (memoryStore.has(k) ? memoryStore.get(k)! : null),
  setItem: (k: string, v: string) => memoryStore.set(k, String(v)),
  removeItem: (k: string) => memoryStore.delete(k),
  clear: () => memoryStore.clear(),
};
(globalThis as any).window = (globalThis as any).window || { dispatchEvent: () => true };

const { recordDailyWordReview, recordFlashcardReview, recordStudyActivity, getDailyStudyProgress } = await import(
  '../hskStudyHelpers'
);
const { loadDailyQuests } = await import('../storageService');

const day = new Date('2026-11-18T09:00:00');

test('BUG-01: chỉ chấm thẻ Flashcard mới cộng nhiệm vụ Flashcard', () => {
  memoryStore.clear();
  recordStudyActivity([], day); // nộp bài tập, câu shadowing, lưu từ video
  recordDailyWordReview('slide-1', [], day); // luyện phát âm / đánh dấu đã học một từ
  assert.equal(loadDailyQuests(day.getTime()).flashcardCount, 0);

  recordFlashcardReview('slide-2', [], day);
  recordFlashcardReview('slide-3', [], day);
  assert.equal(loadDailyQuests(day.getTime()).flashcardCount, 2);
});

test('BUG-02: số từ đã ôn chỉ đếm từ vựng thật, không trùng', () => {
  memoryStore.clear();
  recordStudyActivity([], day);
  recordStudyActivity([], day);
  let progress = getDailyStudyProgress([], day);
  assert.equal(progress.reviewedCountToday, 0);
  assert.deepEqual(progress.reviewedWordIdsToday, []);

  recordDailyWordReview('slide-1', [], day);
  recordFlashcardReview('slide-1', [], day); // cùng từ: không đếm lại
  recordFlashcardReview('slide-2', [], day);
  progress = getDailyStudyProgress([], day);
  assert.equal(progress.reviewedCountToday, 2);
  assert.deepEqual(progress.reviewedWordIdsToday.sort(), ['slide-1', 'slide-2']);
});

test('hoạt động không gắn với từ vẫn giữ chuỗi ngày học', () => {
  memoryStore.clear();
  recordStudyActivity([], new Date('2026-11-17T09:00:00'));
  const next = recordStudyActivity([], day);
  assert.equal(next.streakDays, 2);
  assert.equal(next.lastActiveDate, getDailyStudyProgress([], day).todayDate);
});
