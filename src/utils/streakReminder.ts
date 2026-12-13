import { progressKeys, learnerKey } from './learnerStorage';
/**
 * Nhắc giữ chuỗi bằng thông báo trình duyệt (Notification API).
 *
 * Chỉ gửi khi người học đã tự bật trong Cài đặt và đã cho phép thông báo, đã tới
 * giờ nhắc, hôm nay chưa học và chuỗi > 0 — đúng điều kiện của thẻ cảnh báo trên
 * kệ thành tích (`streakWarning`). Mỗi ngày gửi tối đa một lần, kể cả khi mở
 * nhiều tab.
 *
 * Giới hạn: không có máy chủ push, nên thông báo chỉ bật lên khi ứng dụng đang
 * mở (một tab hoặc bản PWA đã cài, kể cả đang chạy nền).
 */
import { freezeCardHint, streakWarning, timeLeftLabel } from './achievements';

/** Khoá localStorage ghi ngày (YYYY-MM-DD giờ máy) đã gửi nhắc gần nhất. */
export const STREAK_REMINDER_SENT_KEY = progressKeys.reminder;

/** Thẻ (tag) chung để thông báo mới thay thông báo cũ thay vì xếp chồng. */
export const STREAK_REMINDER_TAG = 'dondon-streak-reminder';

export type NotificationSupport = NotificationPermission | 'unsupported';

export interface StreakReminderInput {
  /** Người học đã bật nhắc bằng thông báo trong Cài đặt. */
  enabled: boolean;
  permission: NotificationSupport;
  streakDays: number;
  studiedToday: boolean;
  now: Date;
  reminderHour: number;
  /** Số thẻ đóng băng còn lại (để nói rõ trong thông báo). */
  freezeCards?: number;
  /** Ngày đã gửi gần nhất (YYYY-MM-DD), hoặc null nếu chưa gửi lần nào. */
  lastSentDateKey: string | null;
}

export interface StreakReminderContent {
  title: string;
  body: string;
}

/** Khoá ngày theo giờ máy, cùng dạng với tiến độ học hằng ngày. */
export function localDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Có nên gửi thông báo nhắc ngay lúc này không. */
export function shouldSendStreakReminder(input: StreakReminderInput): boolean {
  if (!input.enabled || input.permission !== 'granted') return false;
  if (input.lastSentDateKey === localDateKey(input.now)) return false;
  return streakWarning(input.streakDays, input.studiedToday, input.now, input.reminderHour) !== null;
}

/**
 * Nội dung thông báo, ví dụ "Học hôm nay để giữ chuỗi 5 ngày — hôm nay còn 4 giờ."
 * Còn thẻ đóng băng thì thêm một câu nói rõ, nhưng vẫn nhắc học.
 */
export function streakReminderContent(
  streakDays: number,
  now: Date,
  freezeCards = 0
): StreakReminderContent {
  const hint = freezeCardHint(freezeCards);
  return {
    title: `Giữ chuỗi ${streakDays} ngày học`,
    body:
      `Học hôm nay để giữ chuỗi ${streakDays} ngày — hôm nay ${timeLeftLabel(now)}.` +
      (hint ? ` ${hint}.` : ''),
  };
}

export interface StreakReminderDeps {
  readLastSent: () => string | null;
  writeLastSent: (dateKey: string) => void;
  notify: (content: StreakReminderContent) => Promise<boolean>;
}

/**
 * Kiểm tra và gửi nhắc nếu cần. Ghi "đã gửi hôm nay" *trước* khi gửi để tab khác
 * chạy cùng lúc không gửi trùng; gửi hỏng thì xoá dấu để lần kiểm tra sau thử lại.
 */
export async function maybeSendStreakReminder(
  input: Omit<StreakReminderInput, 'lastSentDateKey'>,
  deps: StreakReminderDeps
): Promise<boolean> {
  const lastSentDateKey = deps.readLastSent();
  if (!shouldSendStreakReminder({ ...input, lastSentDateKey })) return false;
  const today = localDateKey(input.now);
  deps.writeLastSent(today);
  const sent = await deps.notify(streakReminderContent(input.streakDays, input.now, input.freezeCards)).catch(() => false);
  if (!sent) deps.writeLastSent(lastSentDateKey ?? '');
  return sent;
}

/* ───────────────────────── Phần chạm vào trình duyệt ───────────────────────── */

export function notificationSupport(): NotificationSupport {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** Xin quyền thông báo — chỉ gọi từ thao tác của người học (bấm nút bật). */
export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (notificationSupport() === 'unsupported') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function readStreakReminderSent(): string | null {
  try {
    return localStorage.getItem(learnerKey(STREAK_REMINDER_SENT_KEY)) || null;
  } catch {
    return null;
  }
}

export function writeStreakReminderSent(dateKey: string): void {
  try {
    if (dateKey) localStorage.setItem(learnerKey(STREAK_REMINDER_SENT_KEY), dateKey);
    else localStorage.removeItem(learnerKey(STREAK_REMINDER_SENT_KEY));
  } catch {
    // Chế độ riêng tư chặn localStorage: có thể nhắc lại trong ngày, chấp nhận.
  }
}

/**
 * Hiện thông báo. Ưu tiên qua service worker của PWA (bắt buộc trên Android,
 * bấm vào thì mở lại ứng dụng — xem public/streak-reminder-sw.js); không có thì
 * dùng `new Notification` trực tiếp.
 */
export async function showStreakReminder(content: StreakReminderContent): Promise<boolean> {
  if (notificationSupport() !== 'granted') return false;
  const options: NotificationOptions = {
    body: content.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: STREAK_REMINDER_TAG,
    data: { url: '/' },
  };
  try {
    const registration =
      'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (registration) {
      await registration.showNotification(content.title, options);
      return true;
    }
  } catch {
    // Rơi xuống cách trực tiếp bên dưới.
  }
  try {
    const n = new Notification(content.title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
