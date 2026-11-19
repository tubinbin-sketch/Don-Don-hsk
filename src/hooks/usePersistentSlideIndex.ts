import { useCallback, useEffect, useRef, useState } from 'react';

export const STORAGE_KEY_ACTIVE_SLIDE_ID = 'hanmengyang_active_slide_id_v1';

export function buildScopedActiveSlideStorageKey(scope?: string): string {
  const cleanScope = String(scope || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleanScope ? `${STORAGE_KEY_ACTIVE_SLIDE_ID}_${cleanScope}` : STORAGE_KEY_ACTIVE_SLIDE_ID;
}

function readStoredId(scope?: string): string | null {
  try {
    const scopedKey = buildScopedActiveSlideStorageKey(scope);
    const scopedVal = localStorage.getItem(scopedKey);
    if (scopedVal) return scopedVal;
    // Giữ tương thích ngược: nếu tài khoản/lớp chưa có key riêng thì đọc key cũ để không mất tiến độ.
    if (scopedKey !== STORAGE_KEY_ACTIVE_SLIDE_ID) {
      return localStorage.getItem(STORAGE_KEY_ACTIVE_SLIDE_ID) || null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Vị trí từ đang học, nhớ theo mã từ (`activeSlideId`) và tách theo tài khoản / lớp học trong localStorage.
 * Tải lại trang vẫn mở đúng từ đang học, kể cả khi bộ từ của lớp tải về sau hoặc thứ tự từ thay đổi.
 */
export function usePersistentSlideIndex(
  slides: { id: string }[],
  defaultIndex: number,
  storageScope?: string
): [number, (index: number) => void] {
  const scopeKey = buildScopedActiveSlideStorageKey(storageScope);
  const lastScopeRef = useRef<string>(scopeKey);
  // Mã từ đã lưu, đang chờ bộ từ có từ đó để khôi phục.
  const pendingIdRef = useRef<string | null>(readStoredId(storageScope));
  const [index, setIndexState] = useState(() => {
    const idx = pendingIdRef.current ? slides.findIndex((s) => s.id === pendingIdRef.current) : -1;
    if (idx >= 0) pendingIdRef.current = null;
    return idx >= 0 ? idx : Math.min(defaultIndex, Math.max(0, slides.length - 1));
  });

  // Khi người học đổi tài khoản hoặc lớp học, nạp lại activeSlideId của ngữ cảnh mới.
  useEffect(() => {
    if (lastScopeRef.current === scopeKey) return;
    lastScopeRef.current = scopeKey;
    const storedForScope = readStoredId(storageScope);
    if (!storedForScope) return;
    const idx = slides.findIndex((s) => s.id === storedForScope);
    if (idx >= 0) {
      pendingIdRef.current = null;
      setIndexState(idx);
    } else {
      pendingIdRef.current = storedForScope;
    }
  }, [scopeKey, storageScope, slides]);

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
      localStorage.setItem(scopeKey, id);
      localStorage.setItem(STORAGE_KEY_ACTIVE_SLIDE_ID, id);
    } catch {
      // không lưu được thì chỉ nhớ trong phiên này
    }
  }, [index, slides, scopeKey]);

  return [index, setIndex];
}
