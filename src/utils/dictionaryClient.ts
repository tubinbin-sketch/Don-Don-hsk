/**
 * Cầu nối giữa giao diện Tra từ và kho từ HSK.
 *
 * Ưu tiên chạy chỉ mục trong Web Worker để gõ không giật; nếu không tạo được
 * worker (trình duyệt cũ, bản build không hỗ trợ) thì tự nạp kho và tra ngay
 * trên luồng chính. Kho được nạp động nên không nằm trong bundle đầu tiên.
 */
import { COMMON_PHRASE_ROWS } from '../data/dictionary/commonPhrases';
import {
  buildDictionaryIndex,
  frequentWords,
  relatedWords,
  searchDictionary,
  type DictEntry,
  type DictionaryIndex,
  type DictSearchHit,
  type RawDictRow,
} from './dictionarySearch';

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;
const pending = new Map<number, Pending>();

let localIndex: DictionaryIndex | null = null;
let localLoading: Promise<DictionaryIndex> | null = null;
let entryCount = 0;

/** Bỏ hẳn worker và trả lời mọi yêu cầu đang chờ bằng lỗi để chúng tự tra lại. */
function disableWorker(): void {
  workerBroken = true;
  pending.forEach((slot) => slot.reject(new Error('worker-failed')));
  pending.clear();
  try {
    worker?.terminate();
  } catch {
    // worker có thể đã chết
  }
  worker = null;
}

function ensureWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../workers/dictionaryWorker.ts', import.meta.url), {
      type: 'module',
      name: 'dondon-dictionary',
    });
    worker.addEventListener('message', (event: MessageEvent) => {
      const { id, result, error, total } = (event.data || {}) as {
        id?: number;
        result?: unknown;
        error?: string;
        total?: number;
      };
      if (typeof total === 'number' && total > 0) entryCount = total;
      if (typeof id !== 'number') return;
      const slot = pending.get(id);
      if (!slot) return;
      pending.delete(id);
      if (error) slot.reject(new Error(error));
      else slot.resolve(result);
    });
    worker.addEventListener('error', () => {
      // Worker chết giữa đường: chuyển hẳn sang luồng chính.
      disableWorker();
    });
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

function askWorker<T>(message: Record<string, unknown>): Promise<T> {
  const instance = ensureWorker();
  if (!instance) return Promise.reject(new Error('no-worker'));
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    try {
      instance.postMessage({ ...message, id });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('postMessage-failed'));
    }
    // Worker không trả lời (tập lệnh không tải được, trình duyệt chặn…) thì bỏ
    // hẳn worker và tra trên luồng chính, để lần sau không phải chờ lại.
    setTimeout(() => {
      if (!pending.has(id)) return;
      pending.delete(id);
      disableWorker();
      reject(new Error('worker-timeout'));
    }, 4000);
  });
}

async function getLocalIndex(): Promise<DictionaryIndex> {
  if (localIndex) return localIndex;
  if (!localLoading) {
    localLoading = import('../data/dictionary/hskDictionary.json').then((mod) => {
      const payload = (mod.default ?? mod) as unknown as { entries: RawDictRow[] };
      localIndex = buildDictionaryIndex([...(payload.entries || []), ...COMMON_PHRASE_ROWS]);
      entryCount = localIndex.entries.length;
      return localIndex;
    });
  }
  return localLoading;
}

/** Nạp sẵn kho từ (gọi khi người học sắp tra, ví dụ lúc focus ô tìm kiếm). */
export function prefetchDictionary(): void {
  const instance = ensureWorker();
  if (instance) {
    void askWorker({ kind: 'frequent', level: 1, limit: 1 }).catch(() => {
      void getLocalIndex().catch(() => undefined);
    });
    return;
  }
  void getLocalIndex().catch(() => undefined);
}

/** Số từ đã nạp (0 khi chưa nạp xong). */
export function dictionarySize(): number {
  return entryCount;
}

export async function lookupSearch(
  query: string,
  options: { levels?: number[]; limit?: number } = {}
): Promise<DictSearchHit[]> {
  try {
    return await askWorker<DictSearchHit[]>({ kind: 'search', query, ...options });
  } catch {
    const index = await getLocalIndex();
    return searchDictionary(index, query, options);
  }
}

export async function lookupEntry(hanzi: string): Promise<DictEntry | null> {
  try {
    return await askWorker<DictEntry | null>({ kind: 'entry', hanzi });
  } catch {
    const index = await getLocalIndex();
    return index.byHanzi.get(hanzi) || null;
  }
}

export async function lookupRelated(hanzi: string, limit = 12): Promise<DictEntry[]> {
  try {
    return await askWorker<DictEntry[]>({ kind: 'related', hanzi, limit });
  } catch {
    const index = await getLocalIndex();
    return relatedWords(index, hanzi, limit);
  }
}

export async function lookupFrequent(level: number, limit = 12): Promise<DictEntry[]> {
  try {
    return await askWorker<DictEntry[]>({ kind: 'frequent', level, limit });
  } catch {
    const index = await getLocalIndex();
    return frequentWords(index, level, limit);
  }
}

/**
 * Trả về toàn bộ danh sách từ vựng HSK 1–6 từ kho từ điển đã được cache trên bộ nhớ.
 */
export async function loadHsk1To6DictionaryEntries(): Promise<DictEntry[]> {
  const index = await getLocalIndex();
  return index.entries.filter((entry) => entry.level >= 1 && entry.level <= 6);
}

