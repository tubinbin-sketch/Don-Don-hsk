/**
 * Gemini Client Optimizer (Deduplication + IndexedDB/localStorage Cache + 800ms Debounce + 429 Exponential Backoff)
 *
 * Optimizes all client-side calls to Gemini AI backend routes (`/api/hanzi/enrich`,
 * `/api/hanzi/suggest`, `/api/binbin/chat`, `/api/youtube/lesson`, `/api/youtube/ai-speaking-eval`,
 * `/api/ai/grade-writing`):
 * 1. Two-tier persistent cache (IndexedDB + localStorage fallback) checked BEFORE calling the API.
 * 2. In-flight request deduplication so identical concurrent calls share a single network Promise.
 * 3. 800ms debounce for rapid lookup/typing actions.
 * 4. Automatic retry with exponential backoff when encountering HTTP 429 Quota Exceeded (or 503).
 */

export const DEFAULT_LOOKUP_DEBOUNCE_MS = 800;
export const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LOCAL_STORAGE_CACHE_PREFIX = 'hanu_ai_cache_v1:';
const IDB_DB_NAME = 'hanu_gemini_cache_db';
const IDB_STORE_NAME = 'responses';
const IDB_VERSION = 1;

interface CachedEntry<T = unknown> {
  key: string;
  value: T;
  createdAt: number;
  expiresAt: number;
}

const inFlightRequests = new Map<string, Promise<unknown>>();
const debounceTimers = new Map<
  string,
  { timer: ReturnType<typeof setTimeout>; rejectPrev: (reason?: unknown) => void }
>();
const memoryCache = new Map<string, CachedEntry>();

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheIndexedDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;

  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return idbPromise;
}

export function normalizeCacheKey(namespace: string, rawPayload: unknown): string {
  const serialized =
    typeof rawPayload === 'string'
      ? rawPayload.trim().toLowerCase()
      : JSON.stringify(rawPayload ?? '');
  return `${namespace}:${serialized}`;
}

export async function getCachedAiResponse<T>(
  key: string,
  now = Date.now()
): Promise<T | null> {
  // 1. Check in-memory L1 cache
  const mem = memoryCache.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.value as T;
    }
    memoryCache.delete(key);
  }

  // 2. Check localStorage L2 cache (synchronous & fast)
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(`${LOCAL_STORAGE_CACHE_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedEntry<T>;
        if (parsed && typeof parsed.expiresAt === 'number' && parsed.expiresAt > now) {
          memoryCache.set(key, parsed);
          return parsed.value;
        } else {
          localStorage.removeItem(`${LOCAL_STORAGE_CACHE_PREFIX}${key}`);
        }
      }
    } catch {
      // ignore localStorage read errors
    }
  }

  // 3. Check IndexedDB L3 cache
  const db = await openCacheIndexedDB();
  if (!db) return null;

  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const record = getReq.result as CachedEntry<T> | undefined;
        if (record && record.expiresAt > now) {
          memoryCache.set(key, record);
          resolve(record.value);
        } else {
          resolve(null);
        }
      };
      getReq.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedAiResponse<T>(
  key: string,
  value: T,
  ttlMs = DEFAULT_CACHE_TTL_MS,
  now = Date.now()
): Promise<void> {
  const entry: CachedEntry<T> = {
    key,
    value,
    createdAt: now,
    expiresAt: now + Math.max(1000, ttlMs),
  };

  memoryCache.set(key, entry);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`${LOCAL_STORAGE_CACHE_PREFIX}${key}`, JSON.stringify(entry));
    } catch {
      // ignore quota errors; IndexedDB still stores larger entries
    }
  }

  const db = await openCacheIndexedDB();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function clearAiCacheForTesting(): void {
  memoryCache.clear();
  inFlightRequests.clear();
  for (const [, item] of debounceTimers) {
    clearTimeout(item.timer);
  }
  debounceTimers.clear();
  if (typeof window !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LOCAL_STORAGE_CACHE_PREFIX)) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
  }
}

export const clearMemoryAiCache = clearAiCacheForTesting;

/**
 * Deduplicates concurrent in-flight requests with the same key.
 */
export function dedupeInFlightRequest<T>(
  key: string,
  fetcher: () => Promise<T>
): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fetcher().finally(() => {
    inFlightRequests.delete(key);
  });

  inFlightRequests.set(key, promise);
  return promise;
}

export function getInFlightRequestCount(): number {
  return inFlightRequests.size;
}

/**
 * Debounces rapid lookup actions by `delayMs` (default 800ms).
 * Earlier pending calls on the same `debounceGroupKey` are superseded.
 */
export function debounceLookup<T>(
  debounceGroupKey: string,
  task: () => Promise<T>,
  delayMs = DEFAULT_LOOKUP_DEBOUNCE_MS
): Promise<T> {
  if (delayMs <= 0) {
    return task();
  }

  const existing = debounceTimers.get(debounceGroupKey);
  if (existing) {
    clearTimeout(existing.timer);
    existing.rejectPrev(new DOMException('Superseded by newer lookup', 'AbortError'));
    debounceTimers.delete(debounceGroupKey);
  }

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      debounceTimers.delete(debounceGroupKey);
      task().then(resolve, reject);
    }, delayMs);

    debounceTimers.set(debounceGroupKey, {
      timer,
      rejectPrev: reject,
    });
  });
}

export interface RetryBackoffOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Executes a `fetch` request with automatic retry and exponential backoff
 * when encountering HTTP 429 (Quota Exceeded / Rate Limit) or 503 (Service Unavailable).
 */
export async function fetchWithGeminiRetryBackoff(
  url: string,
  init?: RequestInit,
  options: RetryBackoffOptions = {}
): Promise<Response> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 600;
  const maxDelayMs = options.maxDelayMs ?? 6000;
  const fetchFn = options.fetchImpl ?? fetch;

  let attempt = 0;

  while (true) {
    const response = await fetchFn(url, init);
    const isRetryableStatus = response.status === 429 || response.status === 503;

    if (!isRetryableStatus || attempt >= maxRetries) {
      return response;
    }

    if (init?.signal?.aborted) {
      return response;
    }

    // Parse Retry-After header if provided, otherwise exponential backoff + small jitter
    const retryAfterHeader = response.headers?.get?.('Retry-After');
    let delayMs = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
    if (retryAfterHeader) {
      const parsedSec = Number(retryAfterHeader);
      if (Number.isFinite(parsedSec) && parsedSec > 0) {
        delayMs = Math.min(maxDelayMs, parsedSec * 1000);
      }
    } else {
      delayMs = Math.min(maxDelayMs, delayMs + Math.floor(Math.random() * 120));
    }

    attempt += 1;

    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, delayMs);
      if (init?.signal) {
        init.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(t);
            resolve();
          },
          { once: true }
        );
      }
    });
  }
}

export interface OptimizedGeminiCallOptions<T> {
  cacheKey: string;
  ttlMs?: number;
  debounceGroupKey?: string;
  debounceMs?: number;
  shouldCacheResult?: (result: T) => boolean;
}

/**
 * Full pipeline:
 * 1. Check IndexedDB + localStorage cache (instant 0ms hit if cached)
 * 2. Optional 800ms debounce for rapid lookup actions
 * 3. Deduplicate concurrent in-flight requests with the same `cacheKey`
 * 4. Persist valid result to IndexedDB + localStorage
 */
export async function executeOptimizedGeminiCall<T>(
  optionsOrKey: OptimizedGeminiCallOptions<T> | string,
  networkCall: () => Promise<T>,
  extraOptions?: Partial<Omit<OptimizedGeminiCallOptions<T>, 'cacheKey'>>
): Promise<T> {
  const options: OptimizedGeminiCallOptions<T> =
    typeof optionsOrKey === 'string'
      ? { cacheKey: optionsOrKey, ...extraOptions }
      : optionsOrKey;

  const cached = await getCachedAiResponse<T>(options.cacheKey);
  if (cached !== null) {
    return cached;
  }

  const runDeduplicated = () =>
    dedupeInFlightRequest(options.cacheKey, async () => {
      const secondCacheCheck = await getCachedAiResponse<T>(options.cacheKey);
      if (secondCacheCheck !== null) {
        return secondCacheCheck;
      }
      const result = await networkCall();
      const shouldCache = options.shouldCacheResult ? options.shouldCacheResult(result) : Boolean(result);
      if (shouldCache) {
        await setCachedAiResponse(options.cacheKey, result, options.ttlMs ?? DEFAULT_CACHE_TTL_MS);
      }
      return result;
    });

  if (options.debounceGroupKey && (options.debounceMs ?? DEFAULT_LOOKUP_DEBOUNCE_MS) > 0) {
    return debounceLookup(
      options.debounceGroupKey,
      runDeduplicated,
      options.debounceMs ?? DEFAULT_LOOKUP_DEBOUNCE_MS
    );
  }

  return runDeduplicated();
}

