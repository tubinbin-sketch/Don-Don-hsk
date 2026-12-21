import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { currentFirebaseUid } from '../firebaseClient';
import { studyActivity, IDLE_LIMIT_MS, recordStudyMs, STUDY_TICK_MS, studyMsForTick } from '../utils/studyTime';

/** Có video/âm thanh nào đang phát không (nghe shadowing, xem video bài học). */
function isMediaPlaying(): boolean {
  return Array.from(document.querySelectorAll('video, audio')).some(
    (el) => !(el as HTMLMediaElement).paused && !(el as HTMLMediaElement).ended
  );
}

/**
 * Chạy ngầm khắp ứng dụng (không vẽ gì): đếm thời gian học thật trên các màn
 * học, dừng khi rời tab hoặc ngồi im quá lâu. Xem `utils/studyTime.ts`.
 */
export function StudyTimeTracker() {
  const { pathname, search } = useLocation();
  const activity = studyActivity(pathname, search);
  const active = useRef(activity);
  const flushRef = useRef<() => void>(() => {});

  useEffect(() => {
    let owner = currentFirebaseUid();
    let lastTickAt = Date.now();
    let lastInteractionAt = lastTickAt;
    let wasVisible = document.visibilityState === 'visible';

    const flush = () => {
      const now = Date.now();
      // Never credit time spent in another account during sign-in or sign-out.
      if (owner !== currentFirebaseUid()) {
        owner = currentFirebaseUid();
        lastInteractionAt = lastTickAt = now;
        return;
      }
      const mediaPlaying = isMediaPlaying();
      const ms = studyMsForTick({
        lastTickAt,
        now,
        lastInteractionAt,
        visible: wasVisible,
        onStudyPath: !!active.current,
        mediaPlaying,
      });
      lastTickAt = now;
      const end = mediaPlaying ? now : Math.min(now, lastInteractionAt + IDLE_LIMIT_MS);
      if (ms > 0 && active.current) recordStudyMs(ms, new Date(end), active.current);
    };
    flushRef.current = () => { flush(); lastInteractionAt = lastTickAt; };

    const onInteract = () => {
      const now = Date.now();
      if (now - lastInteractionAt > IDLE_LIMIT_MS) flush();
      lastInteractionAt = now;
    };
    const onVisibility = () => {
      // Rời tab: chốt phần đã học; quay lại: bắt đầu đếm từ lúc này.
      flush();
      wasVisible = document.visibilityState === 'visible';
      if (wasVisible) lastInteractionAt = lastTickAt;
    };

    const timer = window.setInterval(flush, STUDY_TICK_MS);
    const opts: AddEventListenerOptions = { passive: true, capture: true };
    const events = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'input'] as const;
    for (const e of events) window.addEventListener(e, onInteract, opts);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      flushRef.current = () => {};
      window.clearInterval(timer);
      for (const e of events) window.removeEventListener(e, onInteract, opts);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  // Đổi màn: chốt thời gian theo màn cũ, rồi mới tính tiếp theo màn mới.
  useEffect(() => {
    if (active.current === activity) return;
    flushRef.current();
    active.current = activity;
  }, [activity]);

  return null;
}
