export interface StreakMilestone {
  days: number;
  reward: string;
}

export const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 3, reward: 'Huy hiệu Khởi động' },
  { days: 7, reward: 'Danh hiệu Gấu trúc chăm chỉ' },
  { days: 14, reward: 'Danh hiệu Nửa tháng bền bỉ' },
  { days: 30, reward: 'Huy hiệu Lửa bền' },
  { days: 60, reward: 'Danh hiệu Hai tháng không nghỉ' },
  { days: 100, reward: 'Danh hiệu Kiên trì 百日' },
];

export function streakMilestoneProgress(streakDays: number) {
  const days = Math.max(0, Math.floor(streakDays));
  const reached = STREAK_MILESTONES.filter((m) => m.days <= days);
  const next = STREAK_MILESTONES.find((m) => m.days > days) ?? null;
  const prevDays = reached.length ? reached[reached.length - 1].days : 0;
  const percent = next ? Math.round(((days - prevDays) / (next.days - prevDays)) * 100) : 100;
  return { reached, next, percent, remaining: next ? next.days - days : 0 };
}
