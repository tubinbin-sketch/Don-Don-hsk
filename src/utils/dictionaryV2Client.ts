/**
 * Tầng truy xuất tải lười (lazy-load) cho kho Từ điển lớn v2 (>120.000 mục từ).
 *
 * Nguyên tắc hiệu năng:
 * - Không bao giờ nạp toàn bộ 120k mục từ vào JS bundle hay RAM.
 * - Chỉ tải `manifest.json` một lần, sau đó chỉ tải đúng 1–3 shard chỉ mục và
 *   các shard mục từ cần thiết cho truy vấn hiện tại (mỗi file < 100 KB gzip).
 * - Lưu cache vào IndexedDB theo `manifest.version`; tự động xóa cache phiên bản cũ
 *   khi phiên bản từ điển thay đổi.
 * - Kiến trúc tách fetcher + cache store để unit test chạy trực tiếp bằng `node:test`.
 */
import {
  explicitPinyinReading,
  hasHanzi,
  normalizeTraditionalToSimplified,
  pinyinReadingKey,
  stripDiacritics,
  type DictEntry,
  type DictSearchHit,
} from './dictionarySearch';
import {
  fnv1a32Utf8,
  getEntryShardPath,
  pinyinNoSpaceKey,
  resolveShardPath,
  v2EntryToDictEntry,
  type CompactIndexRef,
  type DictV2Manifest,
  type InvertedPosting,
  type RawV2Entry,
} from './dictionaryV2Types';

export interface DictV2CacheStore {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  purgeOtherVersions(activePrefix: string): Promise<void>;
}

export type DictV2Fetcher = (relativePath: string) => Promise<unknown>;

export interface DictV2SearchOptions {
  /** Per lookup, including concurrent searches sharing a failed shard. */
  onIncomplete?: () => void;
  levels?: number[];
  limit?: number;
}

const IDB_NAME = 'dondon_dict_v2_cache';
const IDB_VERSION = 1;
const IDB_STORE = 'shards';
const DEFAULT_BASE_URL = '/dict/v2';

/** Bộ nhớ đệm trong RAM (phục vụ fallback khi trình duyệt không hỗ trợ IDB và cho unit test). */
export class MemoryDictV2Cache implements DictV2CacheStore {
  private map = new Map<string, unknown>();

  async get<T = unknown>(key: string): Promise<T | undefined> {
    return this.map.get(key) as T | undefined;
  }

  async set(key: string, value: unknown): Promise<void> {
    this.map.set(key, value);
  }

  async purgeOtherVersions(activePrefix: string): Promise<void> {
    for (const key of Array.from(this.map.keys())) {
      if (key !== 'manifest' && !key.startsWith(activePrefix)) {
        this.map.delete(key);
      }
    }
  }
}

/** Bộ nhớ đệm bền vững trên IndexedDB gắn phiên bản manifest. */
export class IndexedDbDictV2Cache implements DictV2CacheStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }
    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async get<T = unknown>(key: string): Promise<T | undefined> {
    const db = await this.openDb();
    if (!db) return undefined;
    return new Promise<T | undefined>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  }

  async set(key: string, value: unknown): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async purgeOtherVersions(activePrefix: string): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const k = String(cursor.key);
          if (k !== 'manifest' && !k.startsWith(activePrefix)) {
            cursor.delete();
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export function createBrowserDictV2Fetcher(baseUrl = DEFAULT_BASE_URL): DictV2Fetcher {
  return async (relativePath: string) => {
    const cleanPath = relativePath.replace(/^\/+/, '');
    const res = await fetch(`${baseUrl}/${cleanPath}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Không tải được shard từ điển ${cleanPath} (HTTP ${res.status})`);
    }
    return res.json();
  };
}

interface CandidateScore {
  wordId: string;
  score: number;
  matchedOn: DictSearchHit['matchedOn'];
}

const TOKEN_RE = /[a-z0-9]+/g;
const RECENT_QUERIES = 24;
const RANKS_PER_QUERY = 160; // up to 40 results with the 4× reserve for HSK filters

function tokenizePlain(text: string): string[] {
  return stripDiacritics(text).match(TOKEN_RE) || [];
}

function matchesLevelFilter(hsk3: number, hsk2: number, levelSet: Set<number> | null): boolean {
  if (!levelSet) return true;
  if (hsk3 > 0 && levelSet.has(hsk3)) return true;
  if (hsk2 > 0 && levelSet.has(hsk2)) return true;
  return false;
}

export class DictionaryV2Client {
  private readonly fetcher: DictV2Fetcher;
  private readonly cache: DictV2CacheStore;
  private readonly memCache = new Map<string, unknown>();
  // Only short, complete rankings live in this tab. Never cache a partial lookup
  // or a mutable result object returned to a caller.
  private readonly recentRanks = new Map<string, CandidateScore[]>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private manifest: DictV2Manifest | null = null;
  private manifestPromise: Promise<DictV2Manifest | null> | null = null;
  private purgedVersion: string | null = null;

  constructor(options: { fetcher?: DictV2Fetcher; cache?: DictV2CacheStore } = {}) {
    this.fetcher = options.fetcher || createBrowserDictV2Fetcher();
    this.cache =
      options.cache ||
      (typeof indexedDB !== 'undefined' ? new IndexedDbDictV2Cache() : new MemoryDictV2Cache());
  }

  /** Tải và lưu cache `manifest.json` (có dọn cache phiên bản cũ tự động). */
  async getManifest(): Promise<DictV2Manifest | null> {
    if (this.manifest) return this.manifest;
    if (!this.manifestPromise) {
      this.manifestPromise = (async () => {
        try {
          const fresh = (await this.fetcher('manifest.json')) as DictV2Manifest;
          if (!fresh || fresh.format !== 'dondon-dict-v2' || !fresh.version) {
            return null;
          }
          this.manifest = fresh;
          const activePrefix = `${fresh.version}:`;
          if (this.purgedVersion !== fresh.version) {
            this.purgedVersion = fresh.version;
            void this.cache.purgeOtherVersions(activePrefix).catch(() => undefined);
          }
          void this.cache.set('manifest', fresh).catch(() => undefined);
          return fresh;
        } catch {
          // Offline fallback: dùng manifest đã cache trong IndexedDB nếu có
          const cached = await this.cache.get<DictV2Manifest>('manifest').catch(() => undefined);
          if (cached && cached.format === 'dondon-dict-v2') {
            this.manifest = cached;
            return cached;
          }
          return null;
        }
      })().finally(() => {
        // Only share in-flight work. A failed first load must be retryable.
        this.manifestPromise = null;
      });
    }
    return this.manifestPromise;
  }

  private async loadShard<T>(relPath: string): Promise<T | null> {
    const manifest = await this.getManifest();
    if (!manifest) return null;
    const cacheKey = `${manifest.version}:${relPath}`;

    if (this.memCache.has(cacheKey)) {
      return this.memCache.get(cacheKey) as T;
    }

    const existingPromise = this.inflight.get(cacheKey);
    if (existingPromise) {
      return (await existingPromise) as T | null;
    }

    const loadTask = (async () => {
      try {
        const fromIdb = await this.cache.get<T>(cacheKey).catch(() => undefined);
        if (fromIdb !== undefined) {
          this.memCache.set(cacheKey, fromIdb);
          return fromIdb;
        }
        const fetched = (await this.fetcher(relPath)) as T;
        this.memCache.set(cacheKey, fetched);
        void this.cache.set(cacheKey, fetched).catch(() => undefined);
        return fetched;
      } catch {
        return null;
      } finally {
        this.inflight.delete(cacheKey);
      }
    })();

    this.inflight.set(cacheKey, loadTask);
    return loadTask;
  }

  /** Lấy trực tiếp 1 mục từ bằng khóa ổn định `wordId = "${giản thể}|${pinyin số}"`. */
  async getEntryByWordId(wordId: string): Promise<DictEntry | null> {
    const manifest = await this.getManifest();
    if (!manifest || !wordId) return null;
    const relPath = getEntryShardPath(wordId, manifest.shards.entries);
    const shard = await this.loadShard<Record<string, RawV2Entry>>(relPath);
    const raw = shard?.[wordId];
    return raw ? v2EntryToDictEntry(raw) : null;
  }

  /** Nạp song song nhiều mục từ theo danh sách `wordId` (gom theo shard để tối thiểu số request). */
  async getEntriesByWordIds(wordIds: string[]): Promise<Map<string, DictEntry>> {
    const result = new Map<string, DictEntry>();
    const manifest = await this.getManifest();
    if (!manifest || wordIds.length === 0) return result;

    const byShard = new Map<string, string[]>();
    for (const wid of wordIds) {
      if (!wid) continue;
      const relPath = getEntryShardPath(wid, manifest.shards.entries);
      let list = byShard.get(relPath);
      if (!list) {
        list = [];
        byShard.set(relPath, list);
      }
      list.push(wid);
    }

    await Promise.all(
      Array.from(byShard.entries()).map(async ([relPath, ids]) => {
        const shard = await this.loadShard<Record<string, RawV2Entry>>(relPath);
        if (!shard) return;
        for (const wid of ids) {
          const raw = shard[wid];
          if (raw) result.set(wid, v2EntryToDictEntry(raw));
        }
      })
    );
    return result;
  }

  /** Tra chính xác một từ theo chữ Hán (giản thể hoặc phồn thể), trả về bản tốt nhất. */
  async lookupExactByHanzi(hanzi: string, pinyin?: string): Promise<DictEntry | null> {
    const manifest = await this.getManifest();
    if (!manifest) return null;
    const raw = (hanzi || '').trim();
    if (!raw || !hasHanzi(raw)) return null;
    const simplified = normalizeTraditionalToSimplified(raw);

    const firstChars = Array.from(new Set([Array.from(raw)[0], Array.from(simplified)[0]])).filter(
      Boolean
    );
    const buckets = await Promise.all(
      firstChars.map((ch) => {
        const bIdx = fnv1a32Utf8(ch) % manifest.shards.hz.count;
        return this.loadShard<Record<string, CompactIndexRef[]>>(
          resolveShardPath(manifest.shards.hz, bIdx)
        );
      })
    );

    const refs: CompactIndexRef[] = [];
    for (const bucket of buckets) {
      if (!bucket) continue;
      if (bucket[raw]) refs.push(...bucket[raw]);
      if (simplified !== raw && bucket[simplified]) refs.push(...bucket[simplified]);
    }
    if (refs.length === 0) return null;
    refs.sort((a, b) => b[1] - a[1]);
    const reading = pinyinReadingKey(pinyin || '');
    const preferred = reading && refs.find(([id]) => pinyinReadingKey(id.split('|')[1] || '') === reading);
    return this.getEntryByWordId((preferred || refs[0])[0]);
  }

  /**
   * Tìm kiếm toàn diện trên kho >120.000 mục từ:
   * - Chữ Hán (giản thể & phồn thể, khớp chính xác / tiền tố / chứa chuỗi)
   * - Pinyin (có dấu, không dấu, pinyin số, không khoảng trắng)
   * - Nghĩa tiếng Việt (tra ngược Việt → Trung, hỗ trợ cụm từ & đa từ khóa)
   * - Nghĩa tiếng Anh (tra ngược Anh → Trung)
   * - Âm Hán Việt
   */
  async search(query: string, options: DictV2SearchOptions = {}): Promise<DictSearchHit[]> {
    const manifest = await this.getManifest();
    if (!manifest) { options.onIncomplete?.(); return []; }
    const raw = (query || '').trim();
    if (!raw) return [];

    const limit = options.limit ?? 30;
    const levelSet =
      options.levels && options.levels.length > 0 ? new Set(options.levels) : null;

    if (limit <= 0) return [];
    const budget = levelSet ? Math.max(limit * 4, 80) : limit + 10;
    const ranked = await this.rankCandidates(manifest, raw, levelSet, budget, options.onIncomplete);
    const hits: DictSearchHit[] = [];
    // A word can live in its own file. Fetch just the visible results first.
    // Read reserves only to replace missing entries or apply the HSK filter.
    for (const [start, end] of [[0, limit], [limit, budget]]) {
      if (start >= ranked.length) break;
      const batch = ranked.slice(start, end);
      const entries = await this.getEntriesByWordIds(batch.map(item => item.wordId));
      for (const item of batch) {
        const entry = entries.get(item.wordId);
        if (!entry) { options.onIncomplete?.(); continue; }
        if (!matchesLevelFilter(entry.hsk3 || 0, entry.hsk2 || 0, levelSet)) continue;
        hits.push({ entry, score: item.score, matchedOn: item.matchedOn });
        if (hits.length >= limit) return hits;
      }
    }
    return hits;
  }

  private async rankCandidates(
    manifest: DictV2Manifest, raw: string, levelSet: Set<number> | null, budget: number,
    notifyIncomplete?: () => void
  ): Promise<CandidateScore[]> {
    const key = raw.length <= 64 && (levelSet?.size ?? 0) <= 9 && budget <= RANKS_PER_QUERY
      ? JSON.stringify([raw, levelSet && [...levelSet].sort()]) : null;
    const cached = key && this.recentRanks.get(key);
    if (cached) return cached;

    let incomplete = false;
    const onIncomplete = () => { incomplete = true; notifyIncomplete?.(); };
    const candidates = new Map<string, CandidateScore>();
    const addCandidate = (
      wordId: string,
      score: number,
      matchedOn: DictSearchHit['matchedOn']
    ) => {
      const prev = candidates.get(wordId);
      if (!prev || score > prev.score) {
        candidates.set(wordId, { wordId, score, matchedOn });
      }
    };

    if (hasHanzi(raw)) {
      await this.collectHanziCandidates(manifest, raw, levelSet, addCandidate, onIncomplete);
    } else {
      await this.collectLatinCandidates(manifest, raw, levelSet, addCandidate, onIncomplete);
    }

    // Match order must not depend on which language index reached the browser first.
    const ranked = Array.from(candidates.values()).sort((a, b) =>
      b.score - a.score || (a.wordId < b.wordId ? -1 : a.wordId > b.wordId ? 1 : 0));
    if (key && !incomplete && ranked.length) {
      if (this.recentRanks.size >= RECENT_QUERIES) this.recentRanks.delete(this.recentRanks.keys().next().value!);
      this.recentRanks.set(key, ranked.slice(0, RANKS_PER_QUERY));
    }
    return ranked;
  }

  private async collectHanziCandidates(
    manifest: DictV2Manifest,
    raw: string,
    levelSet: Set<number> | null,
    addCandidate: (wordId: string, score: number, matchedOn: DictSearchHit['matchedOn']) => void,
    onIncomplete?: () => void
  ): Promise<void> {
    const simplified = normalizeTraditionalToSimplified(raw);
    const charsRaw = Array.from(raw);
    const charsSimp = Array.from(simplified);
    const firstChars = Array.from(new Set([charsRaw[0], charsSimp[0]])).filter(
      (ch) => ch && hasHanzi(ch)
    );

    const buckets = await Promise.all(
      firstChars.map((ch) => {
        const bIdx = fnv1a32Utf8(ch) % manifest.shards.hz.count;
        return this.loadShard<Record<string, CompactIndexRef[]>>(
          resolveShardPath(manifest.shards.hz, bIdx)
        );
      })
    );

    let matchedAny = false;
    for (const bucket of buckets) {
      if (!bucket) { onIncomplete?.(); continue; }
      for (const key of Object.keys(bucket)) {
        let baseScore = 0;
        if (key === raw || key === simplified) {
          baseScore = 12000;
        } else if (key.startsWith(raw) || key.startsWith(simplified)) {
          baseScore = 8500 - Math.min(400, (key.length - raw.length) * 35);
        } else if (raw.length >= 2 && (key.includes(raw) || key.includes(simplified))) {
          baseScore = 5200 - Math.min(300, key.length * 20);
        }
        if (baseScore === 0) continue;
        matchedAny = true;
        for (const [wid, rank, h3, h2] of bucket[key]) {
          if (!matchesLevelFilter(h3, h2, levelSet)) continue;
          addCandidate(wid, baseScore + rank, 'hanzi');
        }
      }
    }

    // Nếu người dùng dán câu dài không có mục từ nguyên câu: trả từng chữ Hán trong câu
    if (!matchedAny && charsRaw.length >= 2) {
      const uniqueChars = Array.from(new Set(charsSimp.filter((c) => hasHanzi(c)))).slice(0, 12);
      const charBuckets = await Promise.all(
        uniqueChars.map(async (ch) => {
          const bIdx = fnv1a32Utf8(ch) % manifest.shards.hz.count;
          const bucket = await this.loadShard<Record<string, CompactIndexRef[]>>(
            resolveShardPath(manifest.shards.hz, bIdx)
          );
          if (!bucket) onIncomplete?.();
          return { ch, refs: bucket?.[ch] || [] };
        })
      );
      charBuckets.forEach(({ refs }, idx) => {
        for (const [wid, rank, h3, h2] of refs.slice(0, 2)) {
          if (!matchesLevelFilter(h3, h2, levelSet)) continue;
          addCandidate(wid, 2000 - idx * 50 + rank, 'hanzi');
        }
      });
    }
  }

  private async collectLatinCandidates(
    manifest: DictV2Manifest,
    raw: string,
    levelSet: Set<number> | null,
    addCandidate: (wordId: string, score: number, matchedOn: DictSearchHit['matchedOn']) => void,
    onIncomplete?: () => void
  ): Promise<void> {
    const plain = stripDiacritics(raw).replace(/\s+/g, ' ').trim();
    if (!plain) return;
    const pyKey = pinyinNoSpaceKey(raw);
    const reading = explicitPinyinReading(raw);
    const words = tokenizePlain(plain);
    const phrase = words.join(' ');
    const hasDiacriticsVi = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(
      raw
    );

    const tasks: Promise<void>[] = [];

    // Acute and grave accents can be either Vietnamese or Mandarin tones.
    if ((!hasDiacriticsVi || reading) && pyKey.length >= 1) {
      const p3 = pyKey.slice(0, 3);
      const bIdx = fnv1a32Utf8(p3) % manifest.shards.py.count;
      tasks.push(
        this.loadShard<Record<string, CompactIndexRef[]>>(
          resolveShardPath(manifest.shards.py, bIdx)
        ).then((bucket) => {
          if (!bucket) { onIncomplete?.(); return; }
          const exact = bucket[pyKey];
          if (exact) {
            for (const [wid, rank, h3, h2] of exact) {
              if (!matchesLevelFilter(h3, h2, levelSet)) continue;
              const toneMatch = reading && pinyinReadingKey(wid.slice(wid.indexOf('|') + 1)) === reading;
              addCandidate(wid, (toneMatch ? 12500 : 9500) + rank, 'pinyin');
            }
          }
          if (pyKey.length >= 2) {
            let prefixCount = 0;
            for (const [k, refs] of Object.entries(bucket)) {
              if (k === pyKey || !k.startsWith(pyKey)) continue;
              for (const [wid, rank, h3, h2] of refs) {
                if (!matchesLevelFilter(h3, h2, levelSet)) continue;
                addCandidate(wid, 7200 + rank - (k.length - pyKey.length) * 15, 'pinyin');
                prefixCount++;
              }
              if (prefixCount > 120) break;
            }
          }
        })
      );
    }

    // 2. Han-Viet channel
    if (words.length >= 1 && words[0].length >= 2) {
      const bIdx = fnv1a32Utf8(words[0]) % manifest.shards.hv.count;
      tasks.push(
        this.loadShard<Record<string, CompactIndexRef[]>>(
          resolveShardPath(manifest.shards.hv, bIdx)
        ).then((bucket) => {
          if (!bucket) { onIncomplete?.(); return; }
          const exact = bucket[phrase];
          if (exact) {
            for (const [wid, rank, h3, h2] of exact) {
              if (!matchesLevelFilter(h3, h2, levelSet)) continue;
              addCandidate(wid, 8800 + rank, 'hanViet');
            }
          }
          if (phrase.length >= 3) {
            for (const [k, refs] of Object.entries(bucket)) {
              if (k === phrase || !k.startsWith(phrase)) continue;
              for (const [wid, rank, h3, h2] of refs) {
                if (!matchesLevelFilter(h3, h2, levelSet)) continue;
                addCandidate(wid, 6600 + rank, 'hanViet');
              }
            }
          }
        })
      );
    }

    // 3. Vietnamese reverse lookup channel (exact phrase + bigram + multi-word intersection)
    if (words.length >= 1 && phrase.length >= 2) {
      tasks.push(this.collectInvertedChannel(manifest, 'vi', phrase, words, hasDiacriticsVi ? 1200 : 0, addCandidate, onIncomplete));
    }

    // 4. English reverse lookup channel (skip if query has explicit Vietnamese diacritics)
    if (!hasDiacriticsVi && words.length >= 1 && phrase.length >= 2) {
      tasks.push(this.collectInvertedChannel(manifest, 'en', phrase, words, -150, addCandidate, onIncomplete));
    }

    await Promise.all(tasks);
  }

  private async collectInvertedChannel(
    manifest: DictV2Manifest,
    kind: 'vi' | 'en',
    phrase: string,
    words: string[],
    channelBoost: number,
    addCandidate: (wordId: string, score: number, matchedOn: DictSearchHit['matchedOn']) => void,
    onIncomplete?: () => void
  ): Promise<void> {
    const spec = manifest.shards[kind];
    const lookupKeys: string[] = [phrase];

    // Thêm bigram và các từ đơn độ dài >= 2 để giao nhau khi tra cụm dài
    const significantWords = words.filter((w) => w.length >= 2);
    if (significantWords.length >= 2) {
      for (let i = 0; i < significantWords.length - 1; i++) {
        const bg = `${significantWords[i]} ${significantWords[i + 1]}`;
        if (!lookupKeys.includes(bg)) lookupKeys.push(bg);
      }
      for (const w of significantWords.slice(0, 4)) {
        if (!lookupKeys.includes(w)) lookupKeys.push(w);
      }
    }

    // Gom theo bucket để tránh fetch trùng file
    const bucketIds = Array.from(
      new Set(lookupKeys.map((k) => fnv1a32Utf8(k) % spec.count))
    );
    const loadedBuckets = new Map<number, Record<string, InvertedPosting[]> | null>();
    await Promise.all(
      bucketIds.map(async (bIdx) => {
        const data = await this.loadShard<Record<string, InvertedPosting[]>>(
          resolveShardPath(spec, bIdx)
        );
        if (!data) onIncomplete?.();
        loadedBuckets.set(bIdx, data);
      })
    );

    const getPostings = (key: string): InvertedPosting[] => {
      const bIdx = fnv1a32Utf8(key) % spec.count;
      return loadedBuckets.get(bIdx)?.[key] || [];
    };

    // 1. Khớp đúng cụm từ (vd: "may tinh" -> 电脑)
    const exactPostings = getPostings(phrase);
    for (const [wid, rawScore] of exactPostings) {
      addCandidate(wid, 7800 + channelBoost + Math.min(3500, rawScore / 2), 'meaning');
    }

    // 2. Nếu có nhiều từ, ưu tiên giao (intersection) của các từ khóa / bigram
    if (significantWords.length >= 2) {
      const perWordPostings = significantWords
        .slice(0, 4)
        .map((w) => new Map<string, number>(getPostings(w)));
      const nonEmpty = perWordPostings.filter((m) => m.size > 0);
      if (nonEmpty.length >= 2) {
        const firstMap = nonEmpty[0];
        for (const [wid, score0] of firstMap.entries()) {
          let sum = score0;
          let matchedAll = true;
          for (let i = 1; i < nonEmpty.length; i++) {
            const s = nonEmpty[i].get(wid);
            if (s === undefined) {
              matchedAll = false;
              break;
            }
            sum += s;
          }
          if (matchedAll) {
            addCandidate(
              wid,
              6400 + channelBoost + Math.min(2500, sum / (nonEmpty.length * 2)),
              'meaning'
            );
          }
        }
      }

      // Bigram bonus cho cụm >= 3 từ
      if (significantWords.length >= 3) {
        for (let i = 0; i < significantWords.length - 1; i++) {
          const bg = `${significantWords[i]} ${significantWords[i + 1]}`;
          for (const [wid, rawScore] of getPostings(bg)) {
            addCandidate(wid, 5600 + channelBoost + Math.min(2000, rawScore / 3), 'meaning');
          }
        }
      }
    }
  }
}

let singletonClient: DictionaryV2Client | null = null;

export function getDictionaryV2Client(): DictionaryV2Client {
  if (!singletonClient) {
    singletonClient = new DictionaryV2Client();
  }
  return singletonClient;
}
