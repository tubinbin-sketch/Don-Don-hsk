import { useCallback, useEffect, useRef, useState } from 'react';

export const STORAGE_KEY_ACTIVE_SLIDE_ID = 'hanmengyang_active_slide_id_v1';

function readStoredId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY_ACTIVE_SLIDE_ID) || null;
  } catch {
    return null;
  }
}

/**
 * Vị trí từ đang học, nhớ theo mã từ (không theo vị trí) trong localStorage.
 * Tải lại trang vẫn mở đúng từ, kể cả khi bộ từ của lớp tải về sau hoặc thứ tự từ thay đổi.
 */
export function usePersistentSlideIndex(
  slides: { id: string }[],
  defaultIndex: number
): [number, (index: number) => void] {
  // Mã từ đã lưu, đang chờ bộ từ có từ đó để khôi phục.
  const pendingIdRef = useRef<string | null>(readStoredId());
  const [index, setIndexState] = useState(() => {
    const idx = pendingIdRef.current ? slides.findIndex((s) => s.id === pendingIdRef.current) : -1;
    if (idx >= 0) pendingIdRef.current = null;
    return idx >= 0 ? idx : defaultIndex;
  });

  // Người dùng hoặc ứng dụng chọn từ khác: bỏ việc chờ khôi phục.
  const setIndex = useCallback((next: number) => {
    pendingIdRef.current = null;
    setIndexState(next);
  }, []);

  useEffect(() => {
    const pending = pendingIdRef.current;
    if (!pending) return;
    const idx = slides.findIndex((s) => s.id === pending);
    if (idx >= 0) {
      pendingIdRef.current = null;
      setIndexState(idx);
    }
  }, [slides]);

  useEffect(() => {
    // Chưa khôi phục xong thì không ghi đè mã từ đã lưu bằng từ mặc định.
    if (pendingIdRef.current) return;
    const id = slides[index]?.id;
    if (!id) return;
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE_SLIDE_ID, id);
    } catch {
      // không lưu được thì chỉ nhớ trong phiên này
    }
  }, [index, slides]);

  return [index, setIndex];
}
