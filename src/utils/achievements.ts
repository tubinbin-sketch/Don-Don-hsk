/**
 * Huy hiệu thành tích — tính hoàn toàn từ hoạt động thật của người học.
 *
 * Quy tắc bất di bất dịch: **không thưởng khống**. Mỗi huy hiệu chỉ mở khoá khi
 * con số thật vượt mốc, và huy hiệu chưa đạt vẫn hiện ra kèm tiến độ hiện tại
 * để người học biết còn bao xa — chứ không giấu đi rồi bật lên bất ngờ.
 */

export type AchievementId =
  | 'first-steps'
  | 'streak-3'
  | 'streak-7'
  | 'streak-14'
  | 'streak-30'
  | 'words-50'
  | 'words-100'
  | 'words-200'
  | 'words-500'
  | 'daily-goal'
  | 'all-quests';

export interface AchievementStats {
  /** Số ngày học liên tiếp. */
  streakDays: number;
  /** Số từ đã đánh dấu thuộc. */
  learnedWords: number;
  /** Số từ đã ôn hôm nay. */
  reviewedToday: number;
  /** Mục tiêu từ mỗi ngày. */
  dailyGoal: number;
  /** Số nhiệm vụ hằng ngày đã hoàn thành. */
  questsDone: number;
  /** Tổng số nhiệm vụ hằng ngày. */
  questsTotal: number;
}

export interface Achievement {
  id: AchievementId;
  title: string;
  /** Nói rõ điều kiện, để người học không phải đoán. */
  requirement: string;
  unlocked: boolean;
  /** Giá trị hiện tại trên mốc cần đạt, dùng cho thanh tiến độ. */
  progress: number;
  target: number;
  /** Tông màu pastel của huy hiệu. */
  tone: 'violet' | 'amber' | 'green' | 'blue' | 'rose';
}

interface Rule {
  id: AchievementId;
  title: string;
  requirement: string;
  target: number;
  tone: Achievement['tone'];
  value: (s: AchievementStats) => number;
}

const RULES: Rule[] = [
  {
    id: 'first-steps',
    title: 'Bước đầu tiên',
    requirement: 'Thuộc từ đầu tiên',
    target: 1,
    tone: 'green',
    value: (s) => s.learnedWords,
  },
  {
    id: 'daily-goal',
    title: 'Trọn mục tiêu ngày',
    requirement: 'Ôn đủ số từ mục tiêu trong một ngày',
    target: 1,
    tone: 'blue',
    value: (s) => (s.dailyGoal > 0 && s.reviewedToday >= s.dailyGoal ? 1 : 0),
  },
  {
    id: 'all-quests',
    title: 'Xong hết nhiệm vụ',
    requirement: 'Hoàn thành cả ba nhiệm vụ hằng ngày',
    target: 1,
    tone: 'violet',
    value: (s) => (s.questsTotal > 0 && s.questsDone >= s.questsTotal ? 1 : 0),
  },
  {
    id: 'streak-3',
    title: 'Chuỗi 3 ngày',
    requirement: 'Học 3 ngày liên tiếp',
    target: 3,
    tone: 'amber',
    value: (s) => s.streakDays,
  },
  {
    id: 'streak-7',
    title: 'Chuỗi 7 ngày',
    requirement: 'Học 7 ngày liên tiếp',
    target: 7,
    tone: 'amber',
    value: (s) => s.streakDays,
  },
  {
    id: 'streak-14',
    title: 'Chuỗi 14 ngày',
    requirement: 'Học 14 ngày liên tiếp',
    target: 14,
    tone: 'amber',
    value: (s) => s.streakDays,
  },
  {
    id: 'streak-30',
    title: 'Chuỗi 30 ngày',
    requirement: 'Học 30 ngày liên tiếp',
    target: 30,
    tone: 'rose',
    value: (s) => s.streakDays,
  },
  {
    id: 'words-50',
    title: '50 từ',
    requirement: 'Thuộc 50 từ',
    target: 50,
    tone: 'green',
    value: (s) => s.learnedWords,
  },
  {
    id: 'words-100',
    title: '100 từ',
    requirement: 'Thuộc 100 từ',
    target: 100,
    tone: 'green',
    value: (s) => s.learnedWords,
  },
  {
    id: 'words-200',
    title: '200 từ',
    requirement: 'Thuộc 200 từ',
    target: 200,
    tone: 'blue',
    value: (s) => s.learnedWords,
  },
  {
    id: 'words-500',
    title: '500 từ',
    requirement: 'Thuộc 500 từ',
    target: 500,
    tone: 'violet',
    value: (s) => s.learnedWords,
  },
];

/** Tính toàn bộ huy hiệu từ số liệu thật. Huy hiệu đã mở khoá xếp lên trước. */
export function computeAchievements(stats: AchievementStats): Achievement[] {
  const list = RULES.map((rule) => {
    const raw = Math.max(0, rule.value(stats));
    const progress = Math.min(raw, rule.target);
    return {
      id: rule.id,
      title: rule.title,
      requirement: rule.requirement,
      unlocked: raw >= rule.target,
      progress,
      target: rule.target,
      tone: rule.tone,
    };
  });
  return [...list].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    // Cùng trạng thái thì cái nào gần đạt hơn đứng trước.
    return b.progress / b.target - a.progress / a.target;
  });
}

/** Đơn vị đếm của từng huy hiệu, để nói "còn bao nhiêu" bằng lời tự nhiên. */
const REMAINING_UNIT: Partial<Record<AchievementId, string>> = {
  'first-steps': 'từ',
  'streak-3': 'ngày',
  'streak-7': 'ngày',
  'streak-14': 'ngày',
  'streak-30': 'ngày',
  'words-50': 'từ',
  'words-100': 'từ',
  'words-200': 'từ',
  'words-500': 'từ',
};

/** Huy hiệu có/không (không đếm được) thì nói thẳng việc cần làm. */
const REMAINING_ACTION: Partial<Record<AchievementId, string>> = {
  'daily-goal': 'Ôn đủ mục tiêu hôm nay',
  'all-quests': 'Xong cả ba nhiệm vụ hôm nay',
};

/**
 * Huy hiệu chưa đạt gần nhất: tỉ lệ tiến độ cao nhất, hoà thì cái còn thiếu ít
 * hơn đứng trước. Trả về `null` khi đã đạt hết.
 */
export function nextAchievement(list: Achievement[]): Achievement | null {
  const locked = list.filter((a) => !a.unlocked);
  if (locked.length === 0) return null;
  return [...locked].sort((a, b) => {
    const ratio = b.progress / b.target - a.progress / a.target;
    if (ratio !== 0) return ratio;
    return a.target - a.progress - (b.target - b.progress);
  })[0];
}

/** Nhãn nút hành động cho huy hiệu chưa đạt: ôn khi là mục tiêu ôn, còn lại là học. */
export function actionLabel(a: Achievement): string {
  if (a.id === 'daily-goal') return 'Ôn ngay';
  if (a.id.startsWith('streak')) return 'Học hôm nay';
  return 'Học từ mới';
}

/** Câu ngắn như "Còn 3 ngày" cho huy hiệu chưa đạt. */
export function remainingLabel(a: Achievement): string {
  const action = REMAINING_ACTION[a.id];
  if (action) return action;
  const unit = REMAINING_UNIT[a.id] ?? '';
  return `Còn ${Math.max(0, a.target - a.progress)} ${unit}`.trim();
}

/**
 * Những huy hiệu vừa mở khoá so với lần xem trước — để ăn mừng đúng một lần.
 * Trả về mảng rỗng khi không có gì mới, nên nơi gọi không cần tự so sánh.
 */
export function newlyUnlocked(
  current: Achievement[],
  previouslyUnlockedIds: readonly string[]
): Achievement[] {
  const seen = new Set(previouslyUnlockedIds);
  return current.filter((a) => a.unlocked && !seen.has(a.id));
}

/** Khoá localStorage lưu danh sách huy hiệu đã ăn mừng. */
export const ACHIEVEMENTS_SEEN_KEY = 'dondon_achievements_seen';

export function loadSeenAchievements(): string[] {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_SEEN_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSeenAchievements(ids: readonly string[]): void {
  try {
    localStorage.setItem(ACHIEVEMENTS_SEEN_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // Chế độ riêng tư chặn localStorage: bỏ qua, chỉ mất hiệu ứng ăn mừng.
  }
}

/** Sáu cấp HSK cho dải lộ trình học. */
export const HSK_JOURNEY_LEVELS = [1, 2, 3, 4, 5, 6] as const;

/** Rút số cấp HSK từ nhãn như "HSK 3"; không đọc được thì trả về 1. */
export function hskLevelNumber(label: string | undefined | null): number {
  const match = /(\d)/.exec(label ?? '');
  const n = match ? Number(match[1]) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 6 ? n : 1;
}

/** Giờ nhắc giữ chuỗi mặc định (giờ máy người học) khi người học chưa tự chọn. */
export const STREAK_WARNING_HOUR = 18;

/** Các giờ nhắc người học chọn được trong Cài đặt. */
export const STREAK_REMINDER_HOUR_OPTIONS = [16, 17, 18, 19, 20, 21, 22] as const;

/** Giờ nhắc hợp lệ là số nguyên 0–23; giá trị hỏng thì quay về 18h. */
export function normalizeReminderHour(hour: unknown): number {
  return typeof hour === 'number' && Number.isInteger(hour) && hour >= 0 && hour <= 23
    ? hour
    : STREAK_WARNING_HOUR;
}

/**
 * Câu cảnh báo giữ chuỗi khi đã tới giờ nhắc mà hôm nay chưa học, ví dụ
 * "Học hôm nay để giữ chuỗi 5 ngày". Trả về `null` khi không cần cảnh báo:
 * đã học hôm nay, chưa tới giờ nhắc, hoặc chưa có chuỗi nào để mất.
 */
export function streakWarning(
  streakDays: number,
  studiedToday: boolean,
  now: Date = new Date(),
  reminderHour: number = STREAK_WARNING_HOUR
): string | null {
  if (studiedToday || streakDays <= 0) return null;
  if (now.getHours() < normalizeReminderHour(reminderHour)) return null;
  return `Học hôm nay để giữ chuỗi ${streakDays} ngày`;
}

/**
 * Câu nói rõ thẻ đóng băng sẽ cứu chuỗi nếu lỡ hôm nay, ví dụ
 * "Lỡ hôm nay sẽ tự dùng 1 thẻ đóng băng (còn 2 thẻ)". Hết thẻ thì `null`.
 * Khớp quy tắc trong getDailyStudyProgress: lỡ đúng một ngày mà còn thẻ thì
 * tự dùng một thẻ để giữ chuỗi.
 */
export function freezeCardHint(freezeCards: number): string | null {
  const n = Math.floor(Number(freezeCards) || 0);
  if (n <= 0) return null;
  return `Lỡ hôm nay sẽ tự dùng 1 thẻ đóng băng (còn ${n} thẻ)`;
}

/** "còn 3 giờ" / "còn dưới 1 giờ" — thời gian còn lại tới nửa đêm để giữ chuỗi. */
export function timeLeftLabel(now: Date = new Date()): string {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const hours = Math.floor((midnight.getTime() - now.getTime()) / 3_600_000);
  return hours < 1 ? 'còn dưới 1 giờ' : `còn ${hours} giờ`;
}

/**
 * Số mili-giây tới lần cần tính lại cảnh báo: trước giờ nhắc là đúng giờ nhắc
 * hôm nay, từ giờ nhắc trở đi là đầu giờ kế tiếp (để cập nhật "còn X giờ" và qua
 * nửa đêm).
 */
export function msUntilNextStreakCheck(
  now: Date = new Date(),
  reminderHour: number = STREAK_WARNING_HOUR
): number {
  const hour = normalizeReminderHour(reminderHour);
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const next =
    now.getHours() < hour ? new Date(y, m, d, hour) : new Date(y, m, d, now.getHours() + 1);
  return Math.max(1000, next.getTime() - now.getTime());
}
