/**
 * Tầng đọc tải lười dữ liệu Chiết tự, Bộ thủ và Số nét từ Make Me a Hanzi (LGPL-3.0-or-later).
 *
 * - Dữ liệu nguồn: `skishore/makemeahanzi` (`dictionary.txt`, dẫn xuất từ Unicode Unihan & CJKlib).
 * - Tải theo từng shard nhỏ (< 30 KB gzip) và cache trên IndexedDB.
 * - Hỗ trợ tra cứu chữ Hán theo Bộ thủ + Tổng số nét.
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

export interface HanziDecompManifest {
  format: 'dondon-hanzi-v1';
  version: string;
  generatedAt: string;
  charCount: number;
  radicalCount: number;
  checksum: string;
  hashAlgo: 'fnv1a32';
  shards: {
    chars: DictV2ShardSpec;
    radicals: string;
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
    version: string;
    date: string;
    license: string;
    licenseUrl: string;
    url: string;
    derivedFrom: string;
  };
  files: Record<string, { b: number; gz: number; sha: string }>;
}

export interface RawHanziCharEntry {
  /** Bộ thủ chính. */
  r?: string;
  /** Tổng số nét chuẩn (từ `matches.length`). */
  s?: number;
  /** Chuỗi cấu trúc chiết tự IDS (vd: `⿰亻尔`). */
  d?: string;
  /** Pinyin. */
  p?: string[];
  /** Nghĩa tiếng Anh gốc Unihan. */
  m?: string;
  /** Thông tin Lục thư (pictographic / ideographic / pictophonetic). */
  e?: {
    t?: string;
    sem?: string;
    pho?: string;
    h?: string;
  };
}

export interface HanziCharInfo {
  char: string;
  radical: string;
  strokeCount: number;
  decomposition: string;
  pinyin: string[];
  definition: string;
  etymologyTypeVi: string;
  semanticPart?: string;
  phoneticPart?: string;
  hint?: string;
}

export interface RadicalIndexItem {
  /** Ký tự bộ thủ (vd: `氵`, `口`, `心`). */
  r: string;
  /** Số nét của chính bộ thủ đó. */
  rs: number;
  /** Tổng số chữ Hán thuộc bộ thủ này. */
  n: number;
  /** Bản đồ `số nét của chữ` -> chuỗi các chữ Hán ghép liền. */
  g: Record<string, string>;
}

const DEFAULT_BASE_URL = '/dict/v2/hanzi';

const ETYMOLOGY_VI_MAP: Record<string, string> = {
  pictographic: 'tượng hình',
  ideographic: 'hội ý',
  pictophonetic: 'hình thanh',
};

const IDS_LABEL_MAP: Record<string, string> = {
  '⿰': 'Trái – Phải (⿰)',
  '⿱': 'Trên – Dưới (⿱)',
  '⿲': 'Trái – Giữa – Phải (⿲)',
  '⿳': 'Trên – Giữa – Dưới (⿳)',
  '⿴': 'Bao quanh toàn phần (⿴)',
  '⿵': 'Bao trên (⿵)',
  '⿶': 'Bao dưới (⿶)',
  '⿷': 'Bao trái (⿷)',
  '⿸': 'Bao trên-trái (⿸)',
  '⿹': 'Bao trên-phải (⿹)',
  '⿺': 'Bao dưới-trái (⿺)',
  '⿻': 'Lồng nhau (⿻)',
};

export function describeIdsStructure(decomposition: string): string {
  const first = Array.from(decomposition || '')[0] || '';
  return IDS_LABEL_MAP[first] || decomposition || 'Đơn thể';
}

function createBrowserHanziFetcher(baseUrl = DEFAULT_BASE_URL): DictV2Fetcher {
  return async (relPath: string) => {
    const clean = relPath.replace(/^\/+/, '');
    const res = await fetch(`${baseUrl}/${clean}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Không tải được dữ liệu chiết tự ${clean} (HTTP ${res.status})`);
    }
    return res.json();
  };
}

export class HanziDecompClient {
  private readonly fetcher: DictV2Fetcher;
  private readonly cache: DictV2CacheStore;
  private readonly memCache = new Map<string, unknown>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private manifest: HanziDecompManifest | null = null;
  private manifestPromise: Promise<HanziDecompManifest | null> | null = null;

  constructor(options: { fetcher?: DictV2Fetcher; cache?: DictV2CacheStore } = {}) {
    this.fetcher = options.fetcher || createBrowserHanziFetcher();
    this.cache =
      options.cache ||
      (typeof indexedDB !== 'undefined' ? new IndexedDbDictV2Cache() : new MemoryDictV2Cache());
  }

  async getManifest(): Promise<HanziDecompManifest | null> {
    if (this.manifest) return this.manifest;
    if (!this.manifestPromise) {
      this.manifestPromise = (async () => {
        try {
          const fresh = (await this.fetcher('manifest.json')) as HanziDecompManifest;
          if (!fresh || fresh.format !== 'dondon-hanzi-v1') return null;
          this.manifest = fresh;
          void this.cache.set('hanzi:manifest', fresh).catch(() => undefined);
          return fresh;
        } catch {
          const cached = await this.cache
            .get<HanziDecompManifest>('hanzi:manifest')
            .catch(() => undefined);
          if (cached && cached.format === 'dondon-hanzi-v1') {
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
    const cacheKey = `hanzi:${manifest.version}:${relPath}`;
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

  /** Lấy thông tin chiết tự, bộ thủ, số nét chuẩn của một chữ Hán. */
  async getCharInfo(char: string): Promise<HanziCharInfo | null> {
    const ch = Array.from((char || '').trim())[0];
    if (!ch) return null;
    const manifest = await this.getManifest();
    if (!manifest) return null;

    const bucket = fnv1a32Utf8(ch) % manifest.shards.chars.count;
    const shard = await this.loadShard<Record<string, RawHanziCharEntry>>(
      resolveShardPath(manifest.shards.chars, bucket)
    );
    const raw = shard?.[ch];
    if (!raw) return null;

    return {
      char: ch,
      radical: raw.r || '',
      strokeCount: raw.s || 0,
      decomposition: /[?？]/u.test(raw.d || '') ? '' : raw.d || '',
      pinyin: raw.p || [],
      definition: raw.m || '',
      etymologyTypeVi: ETYMOLOGY_VI_MAP[raw.e?.t || ''] || '',
      semanticPart: raw.e?.sem,
      phoneticPart: raw.e?.pho,
      hint: raw.e?.h,
    };
  }

  /** Nạp thông tin chiết tự cho nhiều chữ Hán trong cùng một từ. */
  async getCharsInfo(word: string): Promise<Map<string, HanziCharInfo>> {
    const chars = Array.from(new Set(Array.from(word || '').filter((c) => /[\u3400-\u9fff]/.test(c))));
    const out = new Map<string, HanziCharInfo>();
    await Promise.all(
      chars.map(async (ch) => {
        const info = await this.getCharInfo(ch);
        if (info) out.set(ch, info);
      })
    );
    return out;
  }

  /** Nạp bảng tra cứu Bộ thủ → Chữ Hán theo số nét (`radicals.json`, < 35 KB gzip). */
  async getRadicals(): Promise<RadicalIndexItem[]> {
    const manifest = await this.getManifest();
    if (!manifest) return [];
    const data = await this.loadShard<{ radicals: RadicalIndexItem[] }>(manifest.shards.radicals);
    return data?.radicals || [];
  }
}

/** Lọc danh sách chữ Hán thuộc một bộ thủ (và tùy chọn lọc theo tổng số nét). */
export function getCharsForRadical(
  item: RadicalIndexItem,
  strokeFilter?: number | null
): Array<{ strokeCount: number; chars: string[] }> {
  const entries = Object.entries(item.g)
    .map(([sc, str]) => ({ strokeCount: Number(sc), chars: Array.from(str) }))
    .filter((group) => group.chars.length > 0 && (!strokeFilter || group.strokeCount === strokeFilter))
    .sort((a, b) => a.strokeCount - b.strokeCount);
  return entries;
}

let singletonHanzi: HanziDecompClient | null = null;

export function getHanziDecompClient(): HanziDecompClient {
  if (!singletonHanzi) {
    singletonHanzi = new HanziDecompClient();
  }
  return singletonHanzi;
}
