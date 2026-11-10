/** Những từ vừa tra, nhớ trong máy để mở lại nhanh. */
const KEY = 'hanu_dictionary_recent_v1';
const MAX = 12;

export function loadRecentLookups(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function rememberLookup(hanzi: string): string[] {
  const word = (hanzi || '').trim();
  if (!word) return loadRecentLookups();
  const next = [word, ...loadRecentLookups().filter((item) => item !== word)].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // không nhớ được thì vẫn tra bình thường
  }
  return next;
}

export function clearRecentLookups(): string[] {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  return [];
}
