/**
 * Cầu nối giữa giao diện Tra từ và kho từ HSK.
 *
 * Ưu tiên chạy chỉ mục trong Web Worker để gõ không giật; nếu không tạo được
 * worker (trình duyệt cũ, bản build không hỗ trợ) thì tự nạp kho và tra ngay
 * trên luồng chính. Kho được nạp động nên không nằm trong bundle đầu tiên.
 */
import { loadDictionary } from './loadDictionary';
import {
  frequentWords,
  relatedWords,
  searchDictionary,
  pinyinReadingKey,
  type DictEntry,
  type DictionaryIndex,
  type DictSearchHit,
} from './dictionarySearch';
import { getDictionaryV2Client } from './dictionaryV2Client';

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
    localLoading = loadDictionary().then((loaded) => {
      entryCount = loaded.entries.length;
      return localIndex = loaded;
    }).catch((error) => {
      localLoading = null;
      throw error;
    });
  }
  return localLoading;
}

// A common missing sense in the base list. Keep the same headword on
// result rows, the word card, quick lookup and newly made flashcards.
function withLearnerSenses(entry: DictEntry): DictEntry {
  if (entry.hanzi !== '还是' || entry.source === 'lesson') return entry;
  const meaningsVi = ['hay (hỏi lựa chọn)', 'vẫn, vẫn còn', 'nên … thì hơn (gợi ý)'];
  return { ...entry, meaningsVi, meaning: meaningsVi.join('; ') };
}

/** Hợp nhất metadata phong phú từ v2 (wordId, nghĩa Anh, lượng từ CL:, see also, HSK 2.0/3.0) vào mục từ HSK. */
function enrichEntryWithV2(primary: DictEntry, v2?: DictEntry | null): DictEntry {
  if (!v2 || pinyinReadingKey(primary.pinyin) !== pinyinReadingKey(v2.pinyin)) return primary;
  return {
    ...primary,
    traditional: primary.traditional || v2.traditional,
    hanViet: primary.hanViet || v2.hanViet,
    radical: primary.radical || v2.radical,
    wordId: primary.wordId || v2.wordId,
    numericPinyin: primary.numericPinyin || v2.numericPinyin,
    meaningsVi: primary.meaningsVi?.length ? primary.meaningsVi : v2.meaningsVi,
    meaningsEn: primary.meaningsEn?.length ? primary.meaningsEn : v2.meaningsEn,
    classifiers: primary.classifiers?.length ? primary.classifiers : v2.classifiers,
    seeAlso: primary.seeAlso?.length ? primary.seeAlso : v2.seeAlso,
    hsk2: primary.hsk2 ?? v2.hsk2,
    hsk3: primary.hsk3 ?? v2.hsk3,
  };
}

/**
 * Gộp kết quả từ kho HSK (nhanh, offline, ưu tiên chuẩn sư phạm) với kho v2 (>120.000 mục từ).
 * Chỉ gộp khi cùng chữ và cùng cách đọc. Ví dụ 好 (hǎo) và 好 (hào) có nghĩa khác nhau.
 */
export function mergeHskAndV2Hits(
  hskHits: DictSearchHit[],
  v2Hits: DictSearchHit[],
  limit = 30
): DictSearchHit[] {
  const byKey = new Map<string, DictSearchHit>();
  const keyOf = (e: DictEntry) => e.hanzi + '|' + pinyinReadingKey(e.pinyin);

  // Đưa v2 vào map trước để có thể làm giàu metadata cho bản HSK
  const v2ByKey = new Map<string, DictSearchHit>();
  for (const hit of v2Hits) {
    const k = keyOf(hit.entry);
    if (!v2ByKey.has(k)) v2ByKey.set(k, hit);
  }

  for (const hit of hskHits) {
    const k = keyOf(hit.entry);
    const matchedV2 = v2ByKey.get(k)?.entry;
    const enriched = enrichEntryWithV2({ ...hit.entry, source: hit.entry.source || 'hsk' }, matchedV2);
    // Nếu v2 có điểm khớp rất cao (vd khớp chính xác cụm Việt→Trung), giữ mức điểm tốt nhất
    const v2Score = v2ByKey.get(k)?.score ?? 0;
    const normalizedScore = Math.max(hit.score * 10, v2Score);
    byKey.set(k, {
      entry: enriched,
      score: normalizedScore,
      matchedOn: hit.matchedOn,
    });
  }

  for (const hit of v2Hits) {
    const k = keyOf(hit.entry);
    if (byKey.has(k)) continue;
    byKey.set(k, hit);
  }

  const sorted = Array.from(byKey.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.entry.hanzi.length !== b.entry.hanzi.length) {
        return a.entry.hanzi.length - b.entry.hanzi.length;
      }
      return a.entry.hanzi.localeCompare(b.entry.hanzi);
    });

  // Keep a search such as "ma" useful: show one result per character before
  // the less common readings of the same spelling. A Hanzi search keeps them together.
  const seen = new Set<string>();
  const primary: DictSearchHit[] = [], alternatives: DictSearchHit[] = [];
  for (const hit of sorted) {
    const secondary = hit.matchedOn === 'pinyin' && seen.has(hit.entry.hanzi);
    (secondary ? alternatives : primary).push(hit);
    seen.add(hit.entry.hanzi);
  }
  return primary.concat(alternatives).slice(0, limit);
}

/** Nạp sẵn kho từ (chỉ nạp worker HSK và manifest.json nhỏ gọn của v2, không tải shard). */
export function prefetchDictionary(): void {
  const instance = ensureWorker();
  if (instance) {
    void askWorker({ kind: 'frequent', level: 1, limit: 1 }).catch(() => {
      void getLocalIndex().catch(() => undefined);
    });
  } else {
    void getLocalIndex().catch(() => undefined);
  }
  void getDictionaryV2Client()
    .getManifest()
    .then((manifest) => {
      if (manifest && manifest.entryCount > entryCount) {
        entryCount = manifest.entryCount;
      }
    })
    .catch(() => undefined);
}

/** Số từ đã nạp (0 khi chưa nạp xong). */
export function dictionarySize(): number {
  return entryCount;
}

type SearchOptions = { levels?: number[]; limit?: number };

export async function lookupSearch(query: string, options: SearchOptions = {}): Promise<DictSearchHit[]> {
  const result = await searchSources(query, options);
  if (result.incomplete && !result.hits.length) throw new Error('Chưa tải đủ dữ liệu tra cứu.');
  return result.hits;
}

// Keep usable results from either source. An unavailable source is different
// from a successful search with zero matches, especially on a first visit.
export async function searchSources(
  query: string, options: SearchOptions, onHsk?: (hits: DictSearchHit[]) => void
) {
  const limit = options.limit ?? 30;
  const hsk = askWorker<DictSearchHit[]>({ kind: 'search', query, ...options })
    .catch(async () => searchDictionary(await getLocalIndex(), query, options))
    .catch(() => null);
  let missingData = false;
  const extended = getDictionaryV2Client().search(query, {
    levels: options.levels, limit, onIncomplete: () => { missingData = true; },
  }).catch(() => null);
  const hskHits = await hsk;
  if (hskHits?.length && onHsk) onHsk(hskHits.map(learnerHit));
  const v2Hits = await extended;
  const hits = !v2Hits?.length ? hskHits ?? [] : !hskHits?.length
    ? v2Hits.slice(0, limit) : mergeHskAndV2Hits(hskHits, v2Hits, limit);
  return { hits: hits.map(learnerHit), incomplete: missingData || hskHits === null || v2Hits === null };
}

function learnerHit(hit: DictSearchHit): DictSearchHit {
  const entry = withLearnerSenses(hit.entry);
  return entry === hit.entry ? hit : { ...hit, entry };
}

export async function lookupEntry(hanzi: string, onHsk?: (entry: DictEntry) => void, pinyin?: string): Promise<DictEntry | null> {
  const hskPromise = askWorker<DictEntry | null>({ kind: 'entry', hanzi })
    .catch(async () => (await getLocalIndex()).byHanzi.get(hanzi) || null);
  const v2Promise = getDictionaryV2Client().lookupExactByHanzi(hanzi, pinyin).catch(() => null);
  const hskEntry = await hskPromise.catch(() => null);
  const reading = pinyinReadingKey(pinyin || '');
  const matchesHsk = hskEntry && (!reading || pinyinReadingKey(hskEntry.pinyin) === reading);
  if (hskEntry && matchesHsk && onHsk) onHsk(withLearnerSenses({ ...hskEntry, source: 'hsk' }));
  const v2Entry = await v2Promise;
  if (!matchesHsk && v2Entry && pinyinReadingKey(v2Entry.pinyin) === reading) return withLearnerSenses(v2Entry);
  const entry = hskEntry ? enrichEntryWithV2({ ...hskEntry, source: 'hsk' }, v2Entry) : v2Entry;
  return entry ? withLearnerSenses(entry) : null;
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

