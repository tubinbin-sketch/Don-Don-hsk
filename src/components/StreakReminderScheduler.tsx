import type { VocabSlide } from '../data/chineseData';
import { useEffect } from 'react';
import { msUntilNextStreakCheck } from '../utils/achievements';
import { readJourney } from '../utils/journeyStore';
import { countDueReviewWords, getDailyStudyProgress, loadStoredSrsRecords } from '../utils/hskStudyHelpers';
import { loadUserLearningProfile } from '../utils/learningRecommendationEngine';
import { DAILY_QUESTS_EVENT } from '../utils/storageService';
import {
  maybeSendStreakReminder,
  notificationSupport,
  readStreakReminderSent,
  showStreakReminder,
  writeStreakReminderSent,
} from '../utils/streakReminder';

/**
 * Chạy ngầm khắp ứng dụng (không vẽ gì): tới giờ nhắc mà hôm nay chưa học thì
 * gửi một thông báo trình duyệt nhắc giữ chuỗi. Không làm gì khi người học chưa
 * bật nhắc trong Cài đặt hoặc chưa cho phép thông báo.
 */
export function StreakReminderScheduler({ slides }: { slides: VocabSlide[] }) {
  useEffect(() => {
    let timer: number | undefined;
    let disposed = false;

    const check = () => {
      if (disposed) return;
      window.clearTimeout(timer);
      const profile = loadUserLearningProfile();
      const now = new Date();
      if (profile.streakReminderNotify && notificationSupport() === 'granted') {
        const daily = getDailyStudyProgress();
        const streakDays = daily.streakDays;
        void maybeSendStreakReminder(
          {
            enabled: true,
            permission: 'granted',
            streakDays,
            studiedToday: (daily.activeDates ?? []).includes(daily.todayDate),
            now,
            reminderHour: profile.streakReminderHour,
            freezeCards: daily.freezeCards,
          },
          {
            readLastSent: readStreakReminderSent,
            writeLastSent: writeStreakReminderSent,
            notify: content => {
              const due = countDueReviewWords(slides, loadStoredSrsRecords(slides));
              const step = readJourney().position?.step;
              const body = due ? 'Bạn có ' + due + ' từ cần ôn. Thử ôn 5 phút để giữ chuỗi nhé!'
                : step !== undefined && step < 5 ? 'Bạn còn một bài đang học ở bước ' + (step + 1) + '/5. Cùng học tiếp nhé!'
                : content.body;
              return showStreakReminder({ ...content, body });
            },
          }
        );
      }
      // Máy ngủ thì setTimeout có thể trễ; các sự kiện bên dưới kiểm tra bù.
      timer = window.setTimeout(check, msUntilNextStreakCheck(now, profile.streakReminderHour));
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };

    check();
    window.addEventListener('dondon_learning_profile_updated', check);
    window.addEventListener('hanu_daily_progress_updated', check);
    window.addEventListener(DAILY_QUESTS_EVENT, check);
    window.addEventListener('storage', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.removeEventListener('dondon_learning_profile_updated', check);
      window.removeEventListener('hanu_daily_progress_updated', check);
      window.removeEventListener(DAILY_QUESTS_EVENT, check);
      window.removeEventListener('storage', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [slides]);

  return null;
}
