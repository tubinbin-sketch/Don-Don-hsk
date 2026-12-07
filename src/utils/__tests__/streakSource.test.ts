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

const {
  adoptSyncedStreak,
  getDailyStudyProgress,
  recordFlashcardReview,
  STORAGE_KEY_DAILY_STUDY_PROGRESS,
} = await import('../hskStudyHelpers');
const { mergeRemoteDailyQuests, recordDailyQuestProgress } = await import('../storageService');

/** 10h sáng giờ máy, ngày d tháng 12/2026. */
const dec = (d: number) => new Date(2026, 11, d, 10, 0);

/** Ghi sẵn tiến độ học hằng ngày như đã lưu từ một ngày trước. */
function seedDaily(p: {
  streakDays: number;
  lastActiveDate: string;
  todayDate: string;
  freezeCards?: number;
}) {
  memoryStore.set(
    STORAGE_KEY_DAILY_STUDY_PROGRESS,
    JSON.stringify({
      dailyGoal: 10,
      reviewedWordIdsToday: [],
      reviewedCountToday: 0,
      completedActivitiesToday: [],
      activeDates: [p.lastActiveDate],
      frozenDates: [],
      freezeCards: p.freezeCards ?? 0,
      ...p,
    })
  );
}

test('chỉ luyện viết / shadowing cũng giữ chuỗi ở tiến độ học hằng ngày', () => {
  memoryStore.clear();
  recordDailyQuestProgress('writing', 1, dec(7).getTime());
  let daily = getDailyStudyProgress([], dec(7));
  assert.equal(daily.streakDays, 1);
  assert.ok(daily.activeDates?.includes('2026-12-07'));

  recordDailyQuestProgress('shadowing', 1, dec(8).getTime());
  daily = getDailyStudyProgress([], dec(8));
  assert.equal(daily.streakDays, 2);
  // Không tính là ôn từ: số từ đã ôn hôm nay không đổi.
  assert.equal(daily.reviewedCountToday, 0);
});

test('chuỗi của nhiệm vụ chép lại đúng chuỗi của tiến độ học (một nguồn)', () => {
  memoryStore.clear();
  recordFlashcardReview('w1', [], dec(7));
  const { state } = recordDailyQuestProgress('flashcard', 1, dec(7).getTime());
  assert.equal(state.streakDays, getDailyStudyProgress([], dec(7)).streakDays);
  assert.equal(state.lastActiveDateKey, '2026-12-07');
});

test('thẻ đóng băng: lỡ một ngày rồi luyện viết → chuỗi nối tiếp, không về 1', () => {
  memoryStore.clear();
  // Học lần cuối 5/12, chuỗi 7, còn 1 thẻ; hôm nay 7/12 (lỡ ngày 6).
  seedDaily({ streakDays: 7, lastActiveDate: '2026-12-05', todayDate: '2026-12-05', freezeCards: 1 });
  const { state } = recordDailyQuestProgress('writing', 1, dec(7).getTime());
  const daily = getDailyStudyProgress([], dec(7));
  assert.equal(daily.freezeCards, 0);
  assert.ok(daily.frozenDates?.includes('2026-12-06'));
  assert.equal(daily.streakDays, 8);
  // Trước đây nhiệm vụ tự đếm lại từ 1 ở đây.
  assert.equal(state.streakDays, 8);
});

test('lỡ một ngày mà hết thẻ → chuỗi bắt đầu lại từ 1', () => {
  memoryStore.clear();
  seedDaily({ streakDays: 7, lastActiveDate: '2026-12-05', todayDate: '2026-12-05', freezeCards: 0 });
  const { state } = recordDailyQuestProgress('writing', 1, dec(7).getTime());
  assert.equal(getDailyStudyProgress([], dec(7)).streakDays, 1);
  assert.equal(state.streakDays, 1);
});

test('adoptSyncedStreak: nhận chuỗi còn sống và dài hơn từ máy khác', () => {
  memoryStore.clear();
  seedDaily({ streakDays: 2, lastActiveDate: '2026-12-06', todayDate: '2026-12-07', freezeCards: 1 });
  const adopted = adoptSyncedStreak({ streakDays: 10, lastActiveDate: '2026-12-07' }, dec(7));
  assert.equal(adopted.streakDays, 10);
  assert.equal(adopted.lastActiveDate, '2026-12-07');
  assert.ok(adopted.activeDates?.includes('2026-12-07'));
  // Thẻ đóng băng vẫn là của máy này.
  assert.equal(adopted.freezeCards, 1);
  // Đã lưu: đọc lại vẫn thấy.
  assert.equal(getDailyStudyProgress([], dec(7)).streakDays, 10);
});

test('adoptSyncedStreak: bỏ qua chuỗi đã đứt, ngày hỏng, hoặc không dài hơn', () => {
  memoryStore.clear();
  seedDaily({ streakDays: 3, lastActiveDate: '2026-12-06', todayDate: '2026-12-07' });
  // Học lần cuối 3 ngày trước → chuỗi bên kia đã đứt.
  assert.equal(adoptSyncedStreak({ streakDays: 30, lastActiveDate: '2026-12-04' }, dec(7)).streakDays, 3);
  // Không có / sai ngày.
  assert.equal(adoptSyncedStreak({ streakDays: 30 }, dec(7)).streakDays, 3);
  assert.equal(adoptSyncedStreak({ streakDays: 30, lastActiveDate: 'hôm qua' }, dec(7)).streakDays, 3);
  // Cùng ngày học cuối nhưng ngắn hơn.
  assert.equal(adoptSyncedStreak({ streakDays: 2, lastActiveDate: '2026-12-06' }, dec(7)).streakDays, 3);
  // Ngày tương lai không hợp lệ.
  assert.equal(adoptSyncedStreak({ streakDays: 30, lastActiveDate: '2026-12-09' }, dec(7)).streakDays, 3);
});

test('mergeRemoteDailyQuests: chuỗi đã đứt từ Firestore không thổi phồng chuỗi', () => {
  memoryStore.clear();
  seedDaily({ streakDays: 3, lastActiveDate: '2026-12-06', todayDate: '2026-12-07' });
  const merged = mergeRemoteDailyQuests(
    { dateKey: '2026-12-07', streakDays: 40, lastActiveDateKey: '2026-12-01', totalXp: 0 },
    dec(7).getTime()
  );
  assert.equal(merged.streakDays, 3);
  assert.equal(getDailyStudyProgress([], dec(7)).streakDays, 3);
});

test('mergeRemoteDailyQuests: máy khác vừa học hôm nay → máy này nhận chuỗi', () => {
  memoryStore.clear();
  seedDaily({ streakDays: 3, lastActiveDate: '2026-12-06', todayDate: '2026-12-07' });
  const merged = mergeRemoteDailyQuests(
    { dateKey: '2026-12-07', streakDays: 4, lastActiveDateKey: '2026-12-07', totalXp: 0 },
    dec(7).getTime()
  );
  assert.equal(merged.streakDays, 4);
  const daily = getDailyStudyProgress([], dec(7));
  assert.equal(daily.streakDays, 4);
  assert.ok(daily.activeDates?.includes('2026-12-07'));
});
