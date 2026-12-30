import { currentFirebaseUid } from '../firebaseClient';

// Existing unscoped records stay with the guest. Do not claim them on sign-in.
export const progressKeys = {
  daily: 'hanu_daily_study_progress_v1',
  quests: 'hanu_daily_quests_v1',
  time: 'dondon_study_time_v1',
  timeByActivity: 'dondon_today_activity_v1',
  reminder: 'dondon_streak_reminder_sent',
  profile: 'dondon_learning_profile_v1',
  tutor: 'dondon_tutor_progress_v1',
  session: 'dondon_daily_session_v1',
} as const;
export const dailyKeys = Object.values(progressKeys);

export function learnerKey(base: string, uid = currentFirebaseUid()) {
  return uid ? 'dondon.progress.' + JSON.stringify([uid, base]) : base;
}

export function ownsDailyRecord(key: string, uid: string | null): boolean | undefined {
  if (!key.startsWith('dondon.progress.') && !dailyKeys.some(base => key === base)) return;
  return dailyKeys.some(base => learnerKey(base, uid) === key);
}
