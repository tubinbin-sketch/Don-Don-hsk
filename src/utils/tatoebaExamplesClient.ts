/**
 * Tầng đọc tải lười cho kho câu ví dụ song ngữ Trung – Việt từ Tatoeba (CC BY 2.0 FR).
 *
 * - Mỗi câu giữ nguyên mã gốc (`cmnId`, `vieId`) và liên kết về
 *   `https://tatoeba.org/en/sentences/show/<cmnId>` đúng điều khoản CC BY 2.0 FR.
 * - Chỉ tải `manifest.json` + đúng 1 shard chỉ mục và vài shard câu cần thiết (< 30 KB gzip).
 * - Lưu cache vào IndexedDB theo `manifest.version`, tự xóa phiên bản cũ khi cập nhật.
 */
import {
  IndexedDbDictV2Cache,
  MemoryDictV2Cache,
  type DictV2CacheStore,
  type DictV2Fetcher,
} from './dictionaryV2Client';
import {
  fnv1a32Utf8,
  resolveShardPath,
  type DictV2ShardSpec,
} from './dictionaryV2Types';

export interface TatoebaManifest {
  format: 'dondon-tatoeba-v1';
  version: string;
  generatedAt: string;
  sentenceCount: number;
  indexedTermCount: number;
  withPinyinCount: number;
  directLinkCount: number;
  checksum: string;
  hashAlgo: 'fnv1a32';
  shards: {
    sentences: DictV2ShardSpec;
    index: DictV2ShardSpec;
  };
  stats: {
    totalFiles: number;
    totalBytes: number;
    totalGzipBytes: number;
    maxFileGzipBytes: number;
    maxFile: string;
  };
  source: {
    name: string;
    exportDate: string;
    license: string;
    licenseUrl: string;
    url: string;
    sentenceUrlTemplate: string;
  };
  files: Record<string, { b: number; gz: number; sha: string }>;
}

export interface RawTatoebaSentence {
  id: number;
  vid: number;
  zh: string;
  vi: string;
  py?: string;
  d?: 1;
}

export interface TatoebaExample {
  tatoebaId: number;
  vieId: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  sourceUrl: string;
  source: string;
  isDirect: boolean;
}

const DEFAULT_BASE_URL = '/dict/v2/examples';

export function buildTatoebaSentenceUrl(tatoebaId: number): string {
  return `https://tatoeba.org/en/sentences/show/${tatoebaId}`;
}

function createBrowserTatoebaFetcher(baseUrl = DEFAULT_BASE_URL): DictV2Fetcher {
  return async (relPath: string) => {
    const clean = relPath.replace(/^\/+/, '');
    const res = await fetch(`${baseUrl}/${clean}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Không tải được kho ví dụ Tatoeba ${clean} (HTTP ${res.status})`);
    }
    return res.json();
  };
}

export class TatoebaExamplesClient {
  private readonly fetcher: DictV2Fetcher;
  private readonly cache: DictV2CacheStore;
  private readonly memCache = new Map<string, unknown>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private manifest: TatoebaManifest | null = null;
  private manifestPromise: Promise<TatoebaManifest | null> | null = null;

  constructor(options: { fetcher?: DictV2Fetcher; cache?: DictV2CacheStore } = {}) {
    this.fetcher = options.fetcher || createBrowserTatoebaFetcher();
    this.cache =
      options.cache ||
      (typeof indexedDB !== 'undefined' ? new IndexedDbDictV2Cache() : new MemoryDictV2Cache());
  }

  async getManifest(): Promise<TatoebaManifest | null> {
    if (this.manifest) return this.manifest;
    if (!this.manifestPromise) {
      this.manifestPromise = (async () => {
        try {
          const fresh = (await this.fetcher('manifest.json')) as TatoebaManifest;
          if (!fresh || fresh.format !== 'dondon-tatoeba-v1') return null;
          this.manifest = fresh;
          void this.cache.set('tatoeba:manifest', fresh).catch(() => undefined);
          return fresh;
        } catch {
          const cached = await this.cache
            .get<TatoebaManifest>('tatoeba:manifest')
            .catch(() => undefined);
          if (cached && cached.format === 'dondon-tatoeba-v1') {
            this.manifest = cached;
            return cached;
          }
          return null;
        }
      })();
    }
    return this.manifestPromise;
  }

  private async loadShard<T>(relPath: string): Promise<T | null> {
    const manifest = await this.getManifest();
    if (!manifest) return null;
    const cacheKey = `tatoeba:${manifest.version}:${relPath}`;
    if (this.memCache.has(cacheKey)) {
      return this.memCache.get(cacheKey) as T;
    }
    const existing = this.inflight.get(cacheKey);
    if (existing) return (await existing) as T | null;

    const task = (async () => {
      try {
        const cached = await this.cache.get<T>(cacheKey).catch(() => undefined);
        if (cached !== undefined) {
          this.memCache.set(cacheKey, cached);
          return cached;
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

    this.inflight.set(cacheKey, task);
    return task;
  }

  /** Tìm các câu ví dụ song ngữ Tatoeba chứa từ/chữ Hán đang tra (tối đa `limit` câu). */
  async findExamplesForTerm(hanzi: string, limit = 5): Promise<TatoebaExample[]> {
    const term = (hanzi || '').trim();
    if (!term) return [];
    const manifest = await this.getManifest();
    if (!manifest) return [];

    const idxBucket = fnv1a32Utf8(term) % manifest.shards.index.count;
    const idxShard = await this.loadShard<Record<string, number[]>>(
      resolveShardPath(manifest.shards.index, idxBucket)
    );
    const ids = idxShard?.[term];
    if (!ids || ids.length === 0) return [];

    const pickedIds = ids.slice(0, limit);
    const byShard = new Map<number, number[]>();
    for (const sid of pickedIds) {
      const sBucket = sid % manifest.shards.sentences.count;
      let list = byShard.get(sBucket);
      if (!list) {
        list = [];
        byShard.set(sBucket, list);
      }
      list.push(sid);
    }

    const foundMap = new Map<number, RawTatoebaSentence>();
    await Promise.all(
      Array.from(byShard.entries()).map(async ([sBucket, sids]) => {
        const shard = await this.loadShard<Record<string, RawTatoebaSentence>>(
          resolveShardPath(manifest.shards.sentences, sBucket)
        );
        if (!shard) return;
        for (const sid of sids) {
          const rec = shard[String(sid)];
          if (rec) foundMap.set(sid, rec);
        }
      })
    );

    const out: TatoebaExample[] = [];
    for (const sid of pickedIds) {
      const rec = foundMap.get(sid);
      if (!rec) continue;
      out.push({
        tatoebaId: rec.id,
        vieId: rec.vid,
        hanzi: rec.zh,
        pinyin: rec.py || '',
        meaning: rec.vi,
        sourceUrl: buildTatoebaSentenceUrl(rec.id),
        source: `Tatoeba #${rec.id} (CC BY 2.0 FR)`,
        isDirect: rec.d === 1,
      });
    }
    return out;
  }
}

let singletonTatoeba: TatoebaExamplesClient | null = null;

export function getTatoebaExamplesClient(): TatoebaExamplesClient {
  if (!singletonTatoeba) {
    singletonTatoeba = new TatoebaExamplesClient();
  }
  return singletonTatoeba;
}
