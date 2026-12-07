import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAchievements,
  actionLabel,
  nextAchievement,
  remainingLabel,
  hskLevelNumber,
  newlyUnlocked,
  type AchievementStats,
} from './achievements';

const EMPTY: AchievementStats = {
  streakDays: 0,
  learnedWords: 0,
  reviewedToday: 0,
  dailyGoal: 10,
  questsDone: 0,
  questsTotal: 3,
};

test('người dùng mới không được thưởng bất kỳ huy hiệu nào', () => {
  const list = computeAchievements(EMPTY);
  assert.equal(list.length, 11);
  assert.equal(list.filter((a) => a.unlocked).length, 0, 'không được thưởng khống');
  // Vẫn hiện đủ huy hiệu kèm tiến độ 0 để người học biết mục tiêu.
  assert.ok(list.every((a) => a.progress === 0 && a.target > 0));
});

test('huy hiệu mở khoá đúng mốc, không sớm hơn một đơn vị', () => {
  const at6 = computeAchievements({ ...EMPTY, streakDays: 6 });
  assert.equal(at6.find((a) => a.id === 'streak-7')?.unlocked, false);
  const at7 = computeAchievements({ ...EMPTY, streakDays: 7 });
  assert.equal(at7.find((a) => a.id === 'streak-7')?.unlocked, true);
  // Mốc thấp hơn cũng phải mở theo.
  assert.equal(at7.find((a) => a.id === 'streak-3')?.unlocked, true);
});

test('mục tiêu ngày chỉ tính khi ôn đủ số từ đã đặt', () => {
  const chua = computeAchievements({ ...EMPTY, reviewedToday: 9, dailyGoal: 10 });
  assert.equal(chua.find((a) => a.id === 'daily-goal')?.unlocked, false);
  const du = computeAchievements({ ...EMPTY, reviewedToday: 10, dailyGoal: 10 });
  assert.equal(du.find((a) => a.id === 'daily-goal')?.unlocked, true);
});

test('mục tiêu ngày bằng 0 thì không tự coi là đã đạt', () => {
  const list = computeAchievements({ ...EMPTY, dailyGoal: 0, reviewedToday: 0 });
  assert.equal(list.find((a) => a.id === 'daily-goal')?.unlocked, false);
});

test('tiến độ không vượt quá mốc dù số thật lớn hơn', () => {
  const list = computeAchievements({ ...EMPTY, learnedWords: 9999 });
  const w50 = list.find((a) => a.id === 'words-50');
  assert.equal(w50?.progress, 50);
  assert.equal(w50?.target, 50);
});

test('huy hiệu đã mở khoá xếp lên trước', () => {
  const list = computeAchievements({ ...EMPTY, learnedWords: 60, streakDays: 3 });
  const firstLocked = list.findIndex((a) => !a.unlocked);
  const lastUnlocked = list.map((a) => a.unlocked).lastIndexOf(true);
  assert.ok(lastUnlocked < firstLocked, 'có huy hiệu đã mở nằm sau huy hiệu chưa mở');
});

test('chỉ ăn mừng huy hiệu thật sự mới', () => {
  const list = computeAchievements({ ...EMPTY, learnedWords: 1 });
  assert.deepEqual(
    newlyUnlocked(list, []).map((a) => a.id),
    ['first-steps']
  );
  // Đã ăn mừng rồi thì lần sau im lặng.
  assert.deepEqual(newlyUnlocked(list, ['first-steps']), []);
});

test('đọc số cấp HSK từ nhãn, nhãn hỏng thì về cấp 1', () => {
  assert.equal(hskLevelNumber('HSK 4'), 4);
  assert.equal(hskLevelNumber('HSK 6'), 6);
  assert.equal(hskLevelNumber(undefined), 1);
  assert.equal(hskLevelNumber('không có số'), 1);
  // HSK 7–9 đã bị gỡ khỏi hệ thống nên phải rơi về 1, không trả 7.
  assert.equal(hskLevelNumber('HSK 9'), 1);
});

const baseStats = { streakDays: 0, learnedWords: 0, reviewedToday: 0, dailyGoal: 10, questsDone: 0, questsTotal: 3 };

test('nextAchievement chọn huy hiệu có tiến độ cao nhất', () => {
  const next = nextAchievement(computeAchievements({ ...baseStats, streakDays: 2 }));
  assert.equal(next?.id, 'streak-3');
  assert.equal(remainingLabel(next!), 'Còn 1 ngày');
});

test('nextAchievement hoà tỉ lệ thì chọn cái còn thiếu ít nhất', () => {
  const next = nextAchievement(computeAchievements(baseStats));
  assert.equal(next && next.target - next.progress, 1);
});

test('nextAchievement trả null khi đã đạt hết', () => {
  const all = computeAchievements({ streakDays: 30, learnedWords: 500, reviewedToday: 10, dailyGoal: 10, questsDone: 3, questsTotal: 3 });
  assert.equal(nextAchievement(all), null);
});

test('actionLabel theo loại huy hiệu', () => {
  const list = computeAchievements(baseStats);
  const byId = (id: string) => list.find((a) => a.id === id)!;
  assert.equal(actionLabel(byId('daily-goal')), 'Ôn ngay');
  assert.equal(actionLabel(byId('streak-3')), 'Học hôm nay');
  assert.equal(actionLabel(byId('words-50')), 'Học từ mới');
});
