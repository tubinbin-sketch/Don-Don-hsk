/**
 * Tâm trạng của linh vật Đôn Đôn.
 *
 * Tách riêng khỏi phần vẽ để chọn tâm trạng là logic thuần, test được, và
 * mọi nơi trong app nói cùng một ngôn ngữ về trạng thái của linh vật.
 */
export type PandaMood =
  /** Đang học cùng người dùng — mặc định khi có bài đang dở. */
  | 'studying'
  /** Vui vẻ — khi tiến độ tốt, không có việc gấp. */
  | 'happy'
  /** Đang nghĩ — khi hệ thống đang xử lý (AI trả lời, chấm bài). */
  | 'thinking'
  /** Cổ vũ — khi người học vừa làm đúng một bước. */
  | 'cheering'
  /** Chiến thắng — khi hoàn thành toàn bộ mục tiêu/nhiệm vụ trong ngày. */
  | 'winning'
  /** Nghỉ ngơi — khi chưa có hoạt động nào, hoặc đã học xong và nghỉ. */
  | 'resting';

export const PANDA_MOODS: readonly PandaMood[] = [
  'studying',
  'happy',
  'thinking',
  'cheering',
  'winning',
  'resting',
] as const;

/** Nhãn tiếng Việt cho screen reader; không bao giờ để linh vật câm. */
export const PANDA_MOOD_LABEL: Record<PandaMood, string> = {
  studying: 'Đôn Đôn đang học cùng bạn',
  happy: 'Đôn Đôn đang vui',
  thinking: 'Đôn Đôn đang suy nghĩ',
  cheering: 'Đôn Đôn đang cổ vũ bạn',
  winning: 'Đôn Đôn ăn mừng cùng bạn',
  resting: 'Đôn Đôn đang nghỉ ngơi',
};

export interface DashboardMoodInput {
  /** Số từ đã ôn hôm nay. */
  reviewedToday: number;
  /** Mục tiêu từ mỗi ngày. */
  dailyGoal: number;
  /** Số nhiệm vụ hằng ngày đã hoàn thành. */
  questsDone: number;
  /** Tổng số nhiệm vụ hằng ngày. */
  questsTotal: number;
  /** Chuỗi ngày học liên tiếp. */
  streakDays: number;
}

/**
 * Chọn tâm trạng cho linh vật trên trang Tổng quan, hoàn toàn từ tiến độ thật.
 *
 * Thứ tự ưu tiên có chủ đích: ăn mừng chỉ dành cho lúc xong hẳn việc hôm nay,
 * còn khi chưa có hoạt động gì thì linh vật nghỉ chứ không giả vờ phấn khích.
 */
export function pickDashboardMood(input: DashboardMoodInput): PandaMood {
  const { reviewedToday, dailyGoal, questsDone, questsTotal, streakDays } = input;
  const goalReached = dailyGoal > 0 && reviewedToday >= dailyGoal;
  const allQuestsDone = questsTotal > 0 && questsDone >= questsTotal;

  // Xong cả mục tiêu từ lẫn nhiệm vụ: đây mới là lúc đáng ăn mừng.
  if (goalReached && allQuestsDone) return 'winning';
  // Xong một trong hai: cổ vũ nốt phần còn lại.
  if (goalReached || allQuestsDone) return 'cheering';
  // Đã bắt đầu học hôm nay: ngồi học cùng.
  if (reviewedToday > 0 || questsDone > 0) return 'studying';
  // Chưa làm gì hôm nay nhưng đang giữ chuỗi: vui vẻ chờ.
  if (streakDays > 0) return 'happy';
  // Hoàn toàn chưa có hoạt động: nghỉ ngơi, không giả vờ vui.
  return 'resting';
}

/** Tâm trạng cho trợ giảng AI: đang nghĩ khi còn xử lý, vui khi đã trả lời. */
export function pickAssistantMood(isProcessing: boolean, hasAnswer: boolean): PandaMood {
  if (isProcessing) return 'thinking';
  return hasAnswer ? 'happy' : 'studying';
}

/**
 * Tâm trạng khi người học tự chấm một thẻ Flashcard.
 * `again` nghĩa là chưa nhớ — linh vật động viên chứ không ăn mừng.
 */
export function pickFlashcardMood(grade: 'again' | 'hard' | 'good' | 'easy'): PandaMood {
  if (grade === 'easy') return 'winning';
  if (grade === 'good') return 'cheering';
  if (grade === 'hard') return 'studying';
  return 'happy';
}
