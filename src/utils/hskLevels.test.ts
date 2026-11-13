import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_HSK_LEVELS,
  EXTENDED_LEVEL_LABEL,
  clampToActiveHskLevel,
  dictionaryLevelLabel,
  dictionaryLevelShortLabel,
  isActiveHskLevel,
  normalizeStoredLevelLabel,
} from './hskLevels';

test('ứng dụng chỉ dạy HSK 1–6', () => {
  assert.deepEqual([...ACTIVE_HSK_LEVELS], [1, 2, 3, 4, 5, 6]);
  assert.ok(isActiveHskLevel(6));
  assert.ok(!isActiveHskLevel(7));
  assert.ok(!isActiveHskLevel(0));
});

test('người dùng cũ đang chọn HSK 7, 8, 9 được hạ về HSK 6', () => {
  for (const level of [7, 8, 9, 99]) assert.equal(clampToActiveHskLevel(level), 6, String(level));
  assert.equal(clampToActiveHskLevel(3), 3);
  assert.equal(clampToActiveHskLevel(0), 1);
  assert.equal(clampToActiveHskLevel(undefined), 1);
  assert.equal(clampToActiveHskLevel(Number.NaN), 1);
});

test('chuỗi cấp đã lưu được quy về cấp đang dạy', () => {
  assert.equal(normalizeStoredLevelLabel('HSK 7-9'), 'HSK 6');
  assert.equal(normalizeStoredLevelLabel('HSK 8'), 'HSK 6');
  assert.equal(normalizeStoredLevelLabel('HSK 3'), 'HSK 3');
  assert.equal(normalizeStoredLevelLabel('all'), 'all');
  assert.equal(normalizeStoredLevelLabel('linh tinh'), null);
});

test('kho Từ điển gọi từ trên HSK 6 là từ mở rộng, không gọi là HSK 7-9', () => {
  assert.equal(dictionaryLevelLabel(6), 'HSK 6');
  assert.equal(dictionaryLevelLabel(7), EXTENDED_LEVEL_LABEL);
  assert.equal(dictionaryLevelShortLabel(7), 'Mở rộng');
  assert.ok(!dictionaryLevelLabel(7).includes('7'));
});

test('bộ lọc cấp đã lưu của người dùng cũ được hạ cấp, không bị xoá về "all"', async () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = globalThis;
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as unknown as Storage;
  const { STORAGE_KEYS, getStoredHsk3FilterState } = await import('./storageService');

  store.set(STORAGE_KEYS.HSK3_LEVEL_FILTER, 'HSK 7-9');
  assert.equal(getStoredHsk3FilterState().level, 'HSK 6', 'HSK 7-9 phải hạ về HSK 6');

  store.set(STORAGE_KEYS.HSK3_LEVEL_FILTER, 'HSK 8');
  assert.equal(getStoredHsk3FilterState().level, 'HSK 6');

  store.set(STORAGE_KEYS.HSK3_LEVEL_FILTER, 'HSK 4');
  assert.equal(getStoredHsk3FilterState().level, 'HSK 4', 'cấp hợp lệ giữ nguyên');

  store.set(STORAGE_KEYS.HSK3_LEVEL_FILTER, 'bậy bạ');
  assert.equal(getStoredHsk3FilterState().level, 'all');
});
