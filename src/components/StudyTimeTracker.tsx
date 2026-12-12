import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isStudyPath, recordStudyMs, STUDY_TICK_MS, studyMsForTick } from '../utils/studyTime';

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
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  const flushRef = useRef<() => void>(() => {});

  useEffect(() => {
    let lastTickAt = Date.now();
    let lastInteractionAt = lastTickAt;
    let wasVisible = document.visibilityState === 'visible';

    const flush = () => {
      const now = Date.now();
      const ms = studyMsForTick({
        lastTickAt,
        now,
        lastInteractionAt,
        visible: wasVisible,
        onStudyPath: isStudyPath(pathRef.current),
        mediaPlaying: isMediaPlaying(),
      });
      lastTickAt = now;
      if (ms >= 1000) recordStudyMs(ms, new Date(now));
    };
    flushRef.current = flush;

    const onInteract = () => {
      lastInteractionAt = Date.now();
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
    if (pathRef.current === pathname) return;
    flushRef.current();
    pathRef.current = pathname;
  }, [pathname]);

  return null;
}
