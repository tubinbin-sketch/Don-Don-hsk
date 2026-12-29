/**
 * Kiểu dữ liệu và hàm chuẩn hóa dùng chung cho kho Từ điển lớn v2 (>120.000 mục từ).
 *
 * Khóa ổn định `wordId = "${giản thể}|${pinyin số}"` được dùng chung giữa:
 * - Pipeline build (`scripts/build-dictionary-v2.py`)
 * - Bộ đọc tải lười (`src/utils/dictionaryV2Client.ts`)
 * - Flashcard / SRS (`src/utils/unifiedVocab.ts`) để không tạo từ trùng.
 */
import type { DictEntry } from './dictionarySearch';
import { stripDiacritics } from './dictionarySearch';
import { dictionaryPinyin } from './pinyinSyllables';

export interface DictV2SourceMeta {
  name: string;
  version: string;
  date?: string;
  license: string;
  url: string;
  usage: string;
}

export interface DictV2ShardSpec {
  count: number;
  pattern: string;
  pad: number;
}

export interface DictV2Manifest {
  format: 'dondon-dict-v2';
  version: string;
  generatedAt: string;
  entryCount: number;
  checksum: string;
  hashAlgo: 'fnv1a32';
  shards: {
    entries: DictV2ShardSpec;
    hz: DictV2ShardSpec;
    py: DictV2ShardSpec;
    hv: DictV2ShardSpec;
    vi: DictV2ShardSpec;
    en: DictV2ShardSpec;
  };
  stats: {
    withVietnamese: number;
    withEnglish: number;
    withHanViet: number;
    withClassifiers: number;
    withHsk2: number;
    withHsk3: number;
    totalFiles: number;
    totalBytes: number;
    totalGzipBytes: number;
    maxFileGzipBytes: number;
    maxFile: string;
  };
  sources: DictV2SourceMeta[];
  license: string;
  files: Record<string, { b: number; gz: number; sha: string }>;
}

/** Cấu trúc mục từ nén lưu trong mỗi shard `public/dict/v2/shards/e-XXX.json`. */
export interface RawV2Entry {
  /** Khóa ổn định `${s}|${pyn}` (vd: `电脑|dian4 nao3`). */
  id: string;
  /** Chữ giản thể. */
  s: string;
  /** Chữ phồn thể (lược bỏ nếu trùng chữ giản thể). */
  t?: string;
  /** Pinyin có dấu thanh, cách nhau bởi dấu cách. */
  py: string;
  /** Pinyin số chuẩn hóa (chữ thường, `ü` -> `u:`). */
  pyn: string;
  /** Âm Hán Việt ghép theo từng chữ. */
  hv?: string;
  /** Các nghĩa tiếng Việt tách theo từng nghĩa (CVDICT). */
  vi?: string[];
  /** Các nghĩa tiếng Anh tách theo từng nghĩa (CC-CEDICT). */
  en?: string[];
  /** Lượng từ từ thẻ `CL:` của CC-CEDICT, dạng `台|tái` hoặc `台`. */
  cl?: string[];
  /** Biến thể / từ liên quan từ `see also` / `variant of`. */
  see?: string[];
  /** Cấp HSK 2.0 (1–6) nếu có. */
  h2?: number;
  /** Cấp HSK 3.0 (1–7, trong đó 7 = bậc 7–9) nếu có. */
  h3?: number;
  /** Từ loại (n, v, a, i...). */
  pos?: string[];
  /** Bộ thủ chính. */
  rad?: string;
  /** Hạng độ phổ biến (càng nhỏ càng thông dụng). */
  f?: number;
}

export interface DictV2Classifier {
  hanzi: string;
  pinyin: string;
}

/** Tham chiếu rút gọn trong chỉ mục chữ Hán / Pinyin / Hán Việt: [wordId, rank, hsk3, hsk2]. */
export type CompactIndexRef = [wordId: string, rank: number, hsk3: number, hsk2: number];

/** Danh sách đăng tải ngược trong chỉ mục tiếng Việt / tiếng Anh: [wordId, score]. */
export type InvertedPosting = [wordId: string, score: number];

const utf8Encoder = new TextEncoder();

/**
 * Băm FNV-1a 32-bit trên byte UTF-8.
 * Khớp tuyệt đối 100% với hàm `fnv1a32` trong `scripts/build-dictionary-v2.py`.
 */
export function fnv1a32Utf8(text: string): number {
  const bytes = utf8Encoder.encode(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Chuẩn hóa pinyin số về dạng ổn định chữ thường, một khoảng trắng giữa các âm tiết.
 * Ví dụ: `"Lü4  shi1"` -> `"lu:4 shi1"`, `"Ni3 hao3"` -> `"ni3 hao3"`.
 */
export function normalizeNumericPinyin(raw: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/ü/gi, 'u:')
    .replace(/v/gi, 'u:')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.toLowerCase())
    .join(' ');
}

/**
 * Tạo khóa ổn định `wordId = "${giản thể}|${pinyin số}"` dùng chung giữa từ điển và SRS.
 */
export function buildStableWordId(simplified: string, numericPinyin: string): string {
  const simp = (simplified || '').trim().replace(/\s+/g, '');
  const pyn = normalizeNumericPinyin(numericPinyin);
  if (!simp) return '';
  return pyn ? `${simp}|${pyn}` : simp;
}

/** Tách ngược `wordId` thành chữ giản thể và pinyin số (nếu có). */
export function parseStableWordId(
  wordId: string
): { simplified: string; numericPinyin: string } | null {
  const clean = (wordId || '').trim();
  if (!clean) return null;
  const sepIdx = clean.indexOf('|');
  if (sepIdx <= 0) {
    return { simplified: clean, numericPinyin: '' };
  }
  return {
    simplified: clean.slice(0, sepIdx),
    numericPinyin: clean.slice(sepIdx + 1),
  };
}

/** Chuyển pinyin bất kỳ (có dấu, có số thanh, có khoảng trắng) sang khóa không dấu liền nhau. */
export function pinyinNoSpaceKey(text: string): string {
  const plain = stripDiacritics(text || '')
    .replace(/u:/gi, 'u')
    .replace(/([nljqxy]|^)v/g, '$1u');
  return plain
    .replace(/([a-z])[1-5]/gi, '$1')
    .replace(/[^a-z0-9]/g, '');
}

export function padBucketIndex(index: number, pad = 3): string {
  return String(index).padStart(pad, '0');
}

export function resolveShardPath(spec: DictV2ShardSpec, bucketIndex: number): string {
  return spec.pattern.replace('{i}', padBucketIndex(bucketIndex, spec.pad));
}

export function getEntryShardPath(wordId: string, spec: DictV2ShardSpec): string {
  const bucket = fnv1a32Utf8(wordId) % spec.count;
  return resolveShardPath(spec, bucket);
}

/** Tách chuỗi lượng từ `"台|tái"` thành `{ hanzi, pinyin }`. */
export function parseV2Classifier(raw: string): DictV2Classifier {
  const [hanzi, pinyin = ''] = (raw || '').split('|');
  return { hanzi: hanzi.trim(), pinyin: pinyin.trim() };
}

/**
 * Chuyển một mục từ v2 sang `DictEntry` tương thích ngược hoàn toàn với UI hiện có,
 * đồng thời giữ đủ trường mở rộng (`wordId`, `numericPinyin`, `meaningsVi`, `meaningsEn`,
 * `classifiers`, `seeAlso`, `hsk2`, `hsk3`).
 */
export function v2EntryToDictEntry(raw: RawV2Entry): DictEntry {
  // Keep names, short forms, variants and classifiers after everyday meanings.
  const reference = /^(?:họ \[|LT:|lượng từ:|viết tắt của |biến thể (?:cổ )?của |surname |abbr\.? for |(?:old )?variant of |CL:)/i;
  const bySense = (a: string, b: string) => Number(reference.test(a)) - Number(reference.test(b));
  const viList = [...(raw.vi || [])].sort(bySense);
  const enList = [...(raw.en || [])].sort(bySense);
  const primaryMeaning =
    viList.length > 0 ? viList.slice(0, 4).join('; ') : enList.slice(0, 4).join('; ');

  return {
    hanzi: raw.s,
    pinyin: dictionaryPinyin(raw.py),
    hanViet: raw.hv || '',
    level: raw.h3 ?? raw.h2 ?? 0,
    meaning: primaryMeaning,
    pos: raw.pos || [],
    radical: raw.rad || '',
    frequency: raw.f || 0,
    traditional: raw.t || '',
    wordId: raw.id,
    numericPinyin: raw.pyn,
    meaningsVi: viList,
    meaningsEn: enList,
    classifiers: (raw.cl || []).map(parseV2Classifier).filter((c) => c.hanzi),
    seeAlso: raw.see || [],
    hsk2: raw.h2,
    hsk3: raw.h3,
    source: 'v2',
  };
}
