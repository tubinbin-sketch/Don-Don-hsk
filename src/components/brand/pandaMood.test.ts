import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PANDA_MOODS,
  PANDA_MOOD_LABEL,
  pickAssistantMood,
  pickDashboardMood,
  pickFlashcardMood,
} from './pandaMood';

const BASE = { reviewedToday: 0, dailyGoal: 10, questsDone: 0, questsTotal: 3, streakDays: 0 };

test('mỗi tâm trạng đều có nhãn tiếng Việt cho screen reader', () => {
  for (const mood of PANDA_MOODS) {
    assert.equal(typeof PANDA_MOOD_LABEL[mood], 'string');
    assert.ok(PANDA_MOOD_LABEL[mood].length > 0, `${mood} thiếu nhãn`);
  }
});

test('người dùng chưa làm gì thì linh vật nghỉ, không giả vờ vui', () => {
  assert.equal(pickDashboardMood(BASE), 'resting');
});

test('đang giữ chuỗi nhưng chưa học hôm nay thì vui vẻ chờ', () => {
  assert.equal(pickDashboardMood({ ...BASE, streakDays: 5 }), 'happy');
});

test('bắt đầu học thì ngồi học cùng', () => {
  assert.equal(pickDashboardMood({ ...BASE, reviewedToday: 2 }), 'studying');
  assert.equal(pickDashboardMood({ ...BASE, questsDone: 1 }), 'studying');
});

test('chỉ ăn mừng khi xong cả mục tiêu từ lẫn nhiệm vụ', () => {
  // Xong một nửa: cổ vũ nốt phần còn lại.
  assert.equal(pickDashboardMood({ ...BASE, reviewedToday: 10 }), 'cheering');
  assert.equal(pickDashboardMood({ ...BASE, questsDone: 3 }), 'cheering');
  // Xong hết mới là chiến thắng.
  assert.equal(
    pickDashboardMood({ ...BASE, reviewedToday: 10, questsDone: 3 }),
    'winning'
  );
});

test('mục tiêu bằng 0 không tự biến thành đã hoàn thành', () => {
  assert.equal(pickDashboardMood({ ...BASE, dailyGoal: 0, questsTotal: 0 }), 'resting');
});

test('trợ giảng AI suy nghĩ khi đang xử lý', () => {
  assert.equal(pickAssistantMood(true, false), 'thinking');
  assert.equal(pickAssistantMood(true, true), 'thinking');
  assert.equal(pickAssistantMood(false, true), 'happy');
  assert.equal(pickAssistantMood(false, false), 'studying');
});

test('chưa nhớ thẻ thì động viên chứ không ăn mừng', () => {
  assert.equal(pickFlashcardMood('again'), 'happy');
  assert.equal(pickFlashcardMood('hard'), 'studying');
  assert.equal(pickFlashcardMood('good'), 'cheering');
  assert.equal(pickFlashcardMood('easy'), 'winning');
});
