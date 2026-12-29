/**
 * Tra từ: chỉ mục tìm kiếm nhẹ cho kho từ HSK 3.0 (cấp 1–9).
 *
 * Người học Việt Nam tra từ theo bốn cách, nên chỉ mục chuẩn hoá sẵn cả bốn:
 * chữ Hán, pinyin (có dấu hoặc không), âm Hán Việt (có dấu hoặc không) và
 * nghĩa tiếng Việt. Module này không nạp dữ liệu và không chạm vào DOM để
 * dùng được cả trên luồng chính, trong Web Worker và trong unit test.
 */

import { dictionaryPinyin, pinyinReadingKey } from './pinyinSyllables';
export { pinyinReadingKey } from './pinyinSyllables';

/** Một dòng trong hskDictionary.json, theo thứ tự cột của `fields`. */
export type RawDictRow = [
  hanzi: string,
  pinyin: string,
  hanViet: string,
  level: number,
  meaning: string,
  pos: string,
  radical: string,
  frequency: number,
  traditional: string,
];

export interface DictEntry {
  hanzi: string;
  /** Pinyin có dấu thanh, các âm tiết cách nhau bằng khoảng trắng. */
  pinyin: string;
  hanViet: string;
  /** 1–6 là cấp đang dạy; 7 là từ mở rộng ngoài chương trình; 0 là từ ngoài danh mục HSK. */
  level: number;
  meaning: string;
  /** Mã từ loại, xem POS_LABELS. */
  pos: string[];
  radical: string;
  /** Hạng độ phổ biến, càng nhỏ càng thông dụng (0 = không rõ). */
  frequency: number;
  /** Chữ phồn thể, rỗng khi trùng chữ giản thể. */
  traditional: string;
  /** Khóa ổn định dùng chung với Flashcard/SRS: `${giản thể}|${pinyin số}`. */
  wordId?: string;
  /** Pinyin số chuẩn hóa (vd: `dian4 nao3`). */
  numericPinyin?: string;
  /** Danh sách nghĩa tiếng Việt đã tách theo từng nghĩa (CVDICT). */
  meaningsVi?: string[];
  /** Danh sách nghĩa tiếng Anh (CC-CEDICT). */
  meaningsEn?: string[];
  /** Lượng từ từ thẻ `CL:` của CC-CEDICT. */
  classifiers?: Array<{ hanzi: string; pinyin: string }>;
  /** Biến thể / từ tham chiếu (`see also` / `variant of`). */
  seeAlso?: string[];
  /** Cấp HSK 2.0 (1–6) nếu có. */
  hsk2?: number;
  /** Cấp HSK 3.0 (1–7, với 7 = bậc 7–9) nếu có. */
  hsk3?: number;
  /** Nguồn mục từ (ưu tiên `lesson` > `hsk` > `v2`). */
  source?: 'lesson' | 'hsk' | 'v2';
}

export interface DictSearchHit {
  entry: DictEntry;
  /** Cao hơn = khớp sát hơn. */
  score: number;
  matchedOn: 'hanzi' | 'pinyin' | 'hanViet' | 'meaning';
}

export interface DictionaryPayload {
  format?: string;
  entries: RawDictRow[];
  sources?: Record<string, string>;
  license?: string;
}

import { dictionaryLevelLabel } from './hskLevels';

const HANZI_RE = /[㐀-鿿豈-﫿]/;

export function hasHanzi(text: string): boolean {
  return HANZI_RE.test(text || '');
}

/** Bỏ dấu (pinyin, tiếng Việt) và chuyển về chữ thường: "ôn hòa" → "on hoa". */
export function stripDiacritics(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, (d) => (d === 'Đ' ? 'D' : 'd'))
    .toLowerCase();
}

const TRADITIONAL_TO_SIMPLIFIED_MAP: Record<string, string> = {
  詞: '词',
  溫: '温',
  銀: '银',
  漢: '汉',
  語: '语',
  學: '学',
  習: '习',
  電: '电',
  腦: '脑',
  機: '机',
  場: '场',
  車: '车',
  書: '书',
  長: '长',
  門: '门',
  開: '开',
  關: '关',
  見: '见',
  詞典: '词典',
  溫暖: '温暖',
  銀行: '银行',
  堅持: '坚持',
  融會貫通: '融会贯通',
};

export function normalizeTraditionalToSimplified(input: string): string {
  if (!input) return '';
  if (TRADITIONAL_TO_SIMPLIFIED_MAP[input]) {
    return TRADITIONAL_TO_SIMPLIFIED_MAP[input];
  }
  let out = '';
  for (const ch of input) {
    out += TRADITIONAL_TO_SIMPLIFIED_MAP[ch] || ch;
  }
  return out;
}

/**
 * Người gõ pinyin trên bàn phím thường thay "ü" bằng "v" ("nv" = nǚ, "lv" = lǜ)
 * hoặc gõ số thanh điệu ("ci2dian3", "wen1 nuan3").
 * Chỉ mục giữ dạng không dấu ("nu", "cidian"), nên đưa truy vấn về cùng dạng đó.
 */
export function normalizePinyinQuery(text: string): string {
  const withoutTones = stripDiacritics(text)
    .replace(/u:/gi, 'u')
    .replace(/([nljqxy]|^)v/g, '$1u');
  // Strip tone numbers 1-5 when attached to Latin letters (e.g. "ci2dian3" -> "cidian")
  if (/[a-z][1-5]/i.test(withoutTones)) {
    return withoutTones.replace(/([a-z])[1-5]/gi, '$1');
  }
  return withoutTones;
}

/** A tone is a ranking preference, not a reason to discard Vietnamese matches. */
export function explicitPinyinReading(input: string): string {
  const raw = input.toLowerCase().normalize('NFC');
  if (!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]|[a-zü:][1-5](?!\d)/.test(raw) ||
      /[^a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ1-5:\s'’·-]/.test(raw)) return '';
  // A final y, t, etc. rules out pinyin in common queries such as “máy tính”.
  if (!stripDiacritics(raw).trim().split(/\s+/).every(part => /(?:[aeiouüvnr1-5]|ng)$/.test(part))) return '';
  return pinyinReadingKey(raw);
}

export function levelLabel(level: number): string {
  return dictionaryLevelLabel(level);
}

/** Keep the dictionary's references readable in the results and on the full card. */
export function formatDefinition(value: string): string {
  const display = value
    .replace(/(\p{Script=Han}{1,32})\|(\p{Script=Han}{1,32})/gu, '$2 / $1')
    .replace(/\s?\[([a-zü:]+[1-5](?:\s+[a-zü:]+[1-5])*)\]/gi,
      (_, reading: string) => ' (' + dictionaryPinyin(reading) + ')')
    .trim();
  return /^LT:/i.test(display)
    ? display.replace(/^LT:\s*/i, 'Lượng từ ').replace(/[,，]\s*/g, ', ')
    : display.replace(/\bLT:\s*/gi, 'lượng từ ');
}

export const POS_LABELS: Record<string, string> = {
  a: 'tính từ',
  ad: 'tính từ làm trạng ngữ',
  ag: 'tố tính từ',
  an: 'tính từ làm danh từ',
  b: 'tính từ phi vị ngữ',
  c: 'liên từ',
  d: 'phó từ',
  f: 'từ chỉ phương vị',
  h: 'tiền tố',
  i: 'thành ngữ',
  intj: 'thán từ',
  j: 'từ viết tắt',
  k: 'hậu tố',
  l: 'quán ngữ',
  m: 'số từ',
  mq: 'số lượng từ',
  n: 'danh từ',
  nr: 'tên người',
  ns: 'địa danh',
  nt: 'tên tổ chức',
  nx: 'chuỗi ký tự',
  nz: 'danh từ riêng',
  o: 'từ tượng thanh',
  p: 'giới từ',
  pron: 'đại từ',
  q: 'lượng từ',
  r: 'đại từ',
  s: 'từ chỉ nơi chốn',
  t: 'từ chỉ thời gian',
  u: 'trợ từ',
  v: 'động từ',
  vd: 'động từ làm trạng ngữ',
  vn: 'động từ làm danh từ',
  w: 'dấu câu',
  x: 'từ chưa phân loại',
  y: 'ngữ khí từ',
  z: 'trạng thái từ',
};

export function posLabels(pos: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  pos.forEach((code) => {
    const label = POS_LABELS[code] || POS_LABELS[code.replace(/\d+$/, '')] || '';
    if (label && !seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  });
  return out;
}

/**
 * Bảng chuẩn hóa sư phạm đã kiểm chứng cho các chữ đơn đa âm / chữ biến thể ở HSK 1–2
 * khi dữ liệu thô CC-CEDICT xếp âm đọc cổ / họ người / chữ dị thể lên trước.
 * Giữ nguyên file gốc `hskDictionary.json` (bảo toàn giấy phép CC BY-SA 4.0 / MIT)
 * và chuẩn hóa có kiểm soát ở tầng đọc runtime.
 */
export const VERIFIED_HSK_PEDAGOGICAL_OVERRIDES: Record<
  string,
  Partial<Pick<DictEntry, 'pinyin' | 'hanViet' | 'meaning'>>
> = {
  听: { pinyin: 'tīng', hanViet: 'thính', meaning: 'nghe, lắng nghe' },
  说: { pinyin: 'shuō', hanViet: 'thuyết', meaning: 'nói, trò chuyện, giải thích' },
  看: { pinyin: 'kàn', hanViet: 'khán', meaning: 'nhìn, xem, đọc, thăm' },
  最: { pinyin: 'zuì', hanViet: 'tối', meaning: 'nhất, hơn cả (phó từ chỉ mức độ cao nhất)' },
  拿: { pinyin: 'ná', hanViet: 'nã', meaning: 'cầm, nắm, lấy, mang' },
  家: { pinyin: 'jiā', hanViet: 'gia', meaning: 'nhà, gia đình' },
  好: { pinyin: 'hǎo', hanViet: 'hảo', meaning: 'tốt, đẹp, khỏe, hay' },
  妈: { pinyin: 'mā', meaning: 'mẹ, má' },
  麻: { pinyin: 'má', meaning: 'cây gai; tê, tê rần' },
  马: { pinyin: 'mǎ', meaning: 'ngựa; họ Mã' },
  骂: { pinyin: 'mà', meaning: 'mắng, chửi' },
  吗: { pinyin: 'ma', meaning: 'trợ từ cuối câu hỏi có hoặc không' },
  嘛: { pinyin: 'ma', meaning: 'trợ từ nhấn mạnh điều hiển nhiên hoặc dùng để thuyết phục' },
  路: { pinyin: 'lù', meaning: 'đường, lối đi' },
  区: { pinyin: 'qū', hanViet: 'khu', meaning: 'khu vực, vùng, quận' },
  闻: { pinyin: 'wén', meaning: 'nghe, nghe thấy; tin tức; ngửi' },
  青: { pinyin: 'qīng', meaning: 'màu xanh; tuổi trẻ' },
  绿: { pinyin: 'lǜ', meaning: 'màu xanh lá cây' },
  乐: { pinyin: 'lè', meaning: 'vui, vui vẻ' },
  要: { pinyin: 'yào', hanViet: 'yếu', meaning: 'muốn, cần, phải, sắp' },
  还: { pinyin: 'hái', hanViet: 'hoàn', meaning: 'vẫn, còn, hơn nữa; trả lại (huán)' },
  少: { pinyin: 'shǎo', hanViet: 'thiểu', meaning: 'ít, thiếu; trẻ tuổi (shào)' },
  干: { pinyin: 'gàn', hanViet: 'can', meaning: 'làm, thực hiện; khô, sạch (gān)' },
  教: { pinyin: 'jiāo', hanViet: 'giáo', meaning: 'dạy, hướng dẫn; giáo dục (jiào)' },
  只: { pinyin: 'zhǐ', hanViet: 'chỉ', meaning: 'chỉ, chỉ có; lượng từ con/chiếc (zhī)' },
  着: { pinyin: 'zhe', hanViet: 'trước', meaning: 'trợ từ động thái (đang); chạm vào (zháo)' },
  真: { pinyin: 'zhēn', hanViet: 'chân', meaning: 'thật, chân thật, quả thật' },
  歌: { pinyin: 'gē', hanViet: 'ca', meaning: 'bài hát, ca khúc' },
  里: { pinyin: 'lǐ', hanViet: 'lý', meaning: 'bên trong, ở trong; dặm' },
  花: { pinyin: 'huā', hanViet: 'hoa', meaning: 'bông hoa; tiêu xài, tốn (thời gian/tiền bạc)' },
  帮: { pinyin: 'bāng', hanViet: 'bang', meaning: 'giúp, giúp đỡ' },
  起: { pinyin: 'qǐ', hanViet: 'khởi', meaning: 'dậy, đứng dậy, bắt đầu' },
};

export function rowToEntry(row: RawDictRow): DictEntry {
  const hanzi = row[0];
  const override = VERIFIED_HSK_PEDAGOGICAL_OVERRIDES[hanzi];
  return {
    hanzi,
    pinyin: override?.pinyin ?? dictionaryPinyin(row[1]),
    hanViet: override?.hanViet ?? row[2],
    level: row[3],
    meaning: override?.meaning ?? row[4],
    pos: row[5] ? row[5].split(',').filter(Boolean) : [],
    radical: row[6],
    frequency: row[7],
    traditional: row[8],
  };
}

interface IndexedEntry {
  entry: DictEntry;
  /** Pinyin không dấu, không khoảng trắng: "aihao". */
  py: string;
  /** Pinyin không dấu, giữ khoảng trắng: "ai hao". */
  pySpaced: string;
  /** Chữ đầu mỗi âm tiết: "ah" (gõ tắt). */
  pyInitials: string;
  hv: string;
  meaning: string;
}

export interface DictionaryIndex {
  entries: DictEntry[];
  byHanzi: Map<string, DictEntry>;
  /** @internal */
  indexed: IndexedEntry[];
}

export function buildDictionaryIndex(rows: RawDictRow[]): DictionaryIndex {
  const entries: DictEntry[] = [];
  const indexed: IndexedEntry[] = [];
  const byHanzi = new Map<string, DictEntry>();

  rows.forEach((row) => {
    if (!row || !row[0]) return;
    const entry = rowToEntry(row);
    entries.push(entry);
    if (!byHanzi.has(entry.hanzi)) byHanzi.set(entry.hanzi, entry);
    if (entry.traditional && !byHanzi.has(entry.traditional)) {
      byHanzi.set(entry.traditional, entry);
    }
    const pySpaced = stripDiacritics(entry.pinyin).replace(/\s+/g, ' ').trim();
    indexed.push({
      entry,
      py: pySpaced.replace(/\s+/g, ''),
      pySpaced,
      pyInitials: pySpaced
        .split(' ')
        .map((s) => s[0] || '')
        .join(''),
      hv: stripDiacritics(entry.hanViet),
      meaning: stripDiacritics(entry.meaning),
    });
  });

  return { entries, byHanzi, indexed };
}

/** Từ thông dụng và cấp thấp được ưu tiên khi điểm khớp bằng nhau. */
function commonnessBonus(entry: DictEntry): number {
  const levelBonus = (8 - Math.min(7, entry.level)) * 2;
  const freq = entry.frequency || 100000;
  const freqBonus = freq <= 500 ? 12 : freq <= 2000 ? 8 : freq <= 6000 ? 4 : 0;
  return levelBonus + freqBonus;
}

function scoreEntry(item: IndexedEntry, queryRaw: string, queryPlain: string): DictSearchHit | null {
  const { entry } = item;

  if (hasHanzi(queryRaw)) {
    const simplifiedQuery = normalizeTraditionalToSimplified(queryRaw);
    if (entry.hanzi === queryRaw || entry.hanzi === simplifiedQuery) {
      return { entry, score: 1000, matchedOn: 'hanzi' };
    }
    if (entry.traditional && entry.traditional === queryRaw) {
      return { entry, score: 990, matchedOn: 'hanzi' };
    }
    if (entry.hanzi.startsWith(queryRaw) || entry.hanzi.startsWith(simplifiedQuery)) {
      return { entry, score: 800, matchedOn: 'hanzi' };
    }
    if (entry.traditional && entry.traditional.startsWith(queryRaw)) {
      return { entry, score: 780, matchedOn: 'hanzi' };
    }
    if (entry.hanzi.includes(queryRaw) || entry.hanzi.includes(simplifiedQuery)) {
      return { entry, score: 600, matchedOn: 'hanzi' };
    }
    if (entry.traditional && entry.traditional.includes(queryRaw)) {
      return { entry, score: 560, matchedOn: 'hanzi' };
    }
    return null;
  }

  if (!queryPlain) return null;
  const noSpace = queryPlain.replace(/\s+/g, '');

  if (item.py === noSpace) return { entry, score: 900, matchedOn: 'pinyin' };
  if (item.hv === queryPlain) return { entry, score: 880, matchedOn: 'hanViet' };
  if (item.py.startsWith(noSpace) || item.pySpaced.startsWith(queryPlain)) {
    return { entry, score: 700, matchedOn: 'pinyin' };
  }
  if (item.hv.startsWith(queryPlain)) return { entry, score: 660, matchedOn: 'hanViet' };
  if (noSpace.length >= 2 && item.pyInitials === noSpace) {
    return { entry, score: 520, matchedOn: 'pinyin' };
  }
  if (item.meaning === queryPlain) return { entry, score: 500, matchedOn: 'meaning' };
  if (noSpace.length >= 2 && item.py.includes(noSpace)) {
    return { entry, score: 320, matchedOn: 'pinyin' };
  }
  if (item.hv.includes(queryPlain)) return { entry, score: 300, matchedOn: 'hanViet' };
  if (queryPlain.length >= 2) {
    // Khớp cả cụm, rồi mới tới khớp từng tiếng, để "nước nóng" không nhảy
    // lên trước những từ có đúng cụm đó.
    if (item.meaning.includes(queryPlain)) return { entry, score: 260, matchedOn: 'meaning' };
    const words = queryPlain.split(/\s+/).filter((w) => w.length >= 2);
    if (words.length > 1 && words.every((w) => item.meaning.includes(w))) {
      return { entry, score: 180, matchedOn: 'meaning' };
    }
  }
  return null;
}

export interface SegmentedSentenceToken {
  text: string;
  isWord: boolean;
  entry?: DictEntry;
}

/**
 * Tách câu tiếng Trung dài thành các từ vựng theo thuật toán Forward Maximum Matching (正向最大匹配)
 * để người học bấm vào từng từ trong câu tra ngay lập tức.
 */
export function segmentChineseSentenceWithIndex(
  index: DictionaryIndex | null | undefined,
  sentence: string
): SegmentedSentenceToken[] {
  const clean = normalizeTraditionalToSimplified((sentence || '').trim());
  if (!clean) return [];

  const chars = Array.from(clean);
  const tokens: SegmentedSentenceToken[] = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (!hasHanzi(ch)) {
      tokens.push({ text: ch, isWord: false });
      i++;
      continue;
    }

    let matchedEntry: DictEntry | undefined;
    let matchedLen = 1;

    if (index) {
      for (let len = Math.min(4, chars.length - i); len >= 2; len--) {
        const candidate = chars.slice(i, i + len).join('');
        const found = index.byHanzi.get(candidate);
        if (found) {
          matchedEntry = found;
          matchedLen = len;
          break;
        }
      }
      if (!matchedEntry) {
        matchedEntry = index.byHanzi.get(ch);
      }
    }

    tokens.push({
      text: chars.slice(i, i + matchedLen).join(''),
      isWord: true,
      entry: matchedEntry,
    });
    i += matchedLen;
  }

  return tokens;
}

export interface SearchOptions {
  limit?: number;
  /** Chỉ lấy từ thuộc các cấp này (1–7); rỗng = mọi cấp. */
  levels?: number[];
}

export function searchDictionary(
  index: DictionaryIndex,
  query: string,
  options: SearchOptions = {}
): DictSearchHit[] {
  const limit = options.limit ?? 30;
  const levels = options.levels && options.levels.length > 0 ? new Set(options.levels) : null;
  const raw = (query || '').trim();
  if (!raw) return [];
  const plain = normalizePinyinQuery(raw).replace(/\s+/g, ' ').trim();
  const reading = explicitPinyinReading(raw);

  const hits: DictSearchHit[] = [];
  for (const item of index.indexed) {
    if (levels && !levels.has(item.entry.level)) continue;
    const hit = scoreEntry(item, raw, plain);
    if (hit?.matchedOn === 'pinyin' && reading && pinyinReadingKey(item.entry.pinyin) === reading) {
      // Preserve the learner-friendly order when the two dictionaries merge.
      hit.score = 1500 + commonnessBonus(item.entry);
    }
    if (hit) hits.push(hit);
  }

  // Cụm chữ Hán không có trong kho (ví dụ một câu dài): trả về từng chữ của nó,
  // theo đúng thứ tự, để người học vẫn tra được nghĩa từng chữ.
  if (hits.length === 0 && hasHanzi(raw)) {
    const seen = new Set<string>();
    const perChar: DictSearchHit[] = [];
    for (const ch of Array.from(raw)) {
      if (!hasHanzi(ch) || seen.has(ch)) continue;
      seen.add(ch);
      const entry = index.byHanzi.get(ch);
      if (entry && (!levels || levels.has(entry.level))) {
        perChar.push({ entry, score: 100, matchedOn: 'hanzi' });
      }
    }
    return perChar.slice(0, limit);
  }

  hits.sort((a, b) => {
    const byScore = b.score + commonnessBonus(b.entry) - (a.score + commonnessBonus(a.entry));
    if (byScore !== 0) return byScore;
    if (a.entry.hanzi.length !== b.entry.hanzi.length) {
      return a.entry.hanzi.length - b.entry.hanzi.length;
    }
    return a.entry.hanzi.localeCompare(b.entry.hanzi);
  });

  return hits.slice(0, limit);
}

/** Những từ cùng chứa một chữ với từ đang xem (gợi ý "từ ghép liên quan"). */
export function relatedWords(index: DictionaryIndex, hanzi: string, limit = 12): DictEntry[] {
  const chars = Array.from(hanzi || '').filter((c) => hasHanzi(c));
  if (chars.length === 0) return [];
  const out: DictEntry[] = [];
  for (const entry of index.entries) {
    if (entry.hanzi === hanzi) continue;
    if (!chars.some((c) => entry.hanzi.includes(c))) continue;
    out.push(entry);
  }
  out.sort((a, b) => {
    const byShare =
      chars.filter((c) => b.hanzi.includes(c)).length - chars.filter((c) => a.hanzi.includes(c)).length;
    if (byShare !== 0) return byShare;
    return (a.frequency || 100000) - (b.frequency || 100000);
  });
  return out.slice(0, limit);
}

/** Từ gợi ý khi ô tra từ còn trống: những từ thông dụng nhất của một cấp. */
export function frequentWords(index: DictionaryIndex, level: number, limit = 12): DictEntry[] {
  return index.entries
    .filter((e) => e.level === level && e.frequency > 0 && Array.from(e.hanzi).length >= 2)
    .sort((a, b) => a.frequency - b.frequency)
    .slice(0, limit);
}
