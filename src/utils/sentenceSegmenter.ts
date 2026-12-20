/**
 * Bộ tách từ & phân tích đoạn văn tiếng Trung chạy trên kho Từ điển v2 (>127.000 mục từ).
 *
 * Dùng thuật toán Forward Maximum Matching (正向最大匹配, cửa sổ 4 chữ) để tách chính xác
 * từng từ ghép / thành ngữ / từ đơn kèm Pinyin, âm Hán Việt, nghĩa tiếng Việt và cấp HSK.
 * Hoạt động hoàn toàn offline trên dữ liệu shard tải lười, không phụ thuộc server AI.
 */
import { contextualGloss } from './contextualGloss';
import { hasHanzi, levelLabel, normalizeTraditionalToSimplified, type DictEntry } from './dictionarySearch';
import { getDictionaryV2Client, type DictionaryV2Client } from './dictionaryV2Client';

export interface SegmentedWordToken {
  text: string;
  isHanziWord: boolean;
  entry: DictEntry | null;
  pinyin: string;
  hanViet: string;
  meaning: string;
  levelBadge: string;
  wordId?: string;
}

export interface SegmentedParagraphResult {
  originalText: string;
  tokens: SegmentedWordToken[];
  pinyinLine: string;
  wordCount: number;
  knownWordCount: number;
  hskDistribution: Record<string, number>;
}

const MAX_WORD_LEN = 4;

/**
 * Tách một câu hoặc đoạn văn tiếng Trung bằng thuật toán Forward Maximum Matching
 * đối chiếu trực tiếp kho Từ điển v2 (>127.000 mục từ).
 */
export async function segmentChineseParagraph(
  input: string,
  client: DictionaryV2Client = getDictionaryV2Client()
): Promise<SegmentedParagraphResult> {
  const clean = (input || '').trim();
  if (!clean) {
    return {
      originalText: '',
      tokens: [],
      pinyinLine: '',
      wordCount: 0,
      knownWordCount: 0,
      hskDistribution: {},
    };
  }

  const chars = Array.from(clean);
  // 1. Thu thập tất cả chuỗi ứng viên độ dài 1..4 trong các đoạn chữ Hán liên tiếp
  const candidateSet = new Set<string>();
  for (let i = 0; i < chars.length; i++) {
    if (!hasHanzi(chars[i])) continue;
    for (let len = 1; len <= MAX_WORD_LEN && i + len <= chars.length; len++) {
      const sub = chars.slice(i, i + len).join('');
      if (!Array.from(sub).every((c) => hasHanzi(c))) break;
      candidateSet.add(sub);
    }
  }

  // 2. Tra song song tất cả ứng viên (tận dụng cache shard trong RAM / IndexedDB)
  const entryByText = new Map<string, DictEntry>();
  await Promise.all(
    Array.from(candidateSet).map(async (cand) => {
      const entry = await client.lookupExactByHanzi(cand);
      if (entry) {
        entryByText.set(cand, entry);
      } else {
        const simp = normalizeTraditionalToSimplified(cand);
        if (simp !== cand) {
          const simpEntry = await client.lookupExactByHanzi(simp);
          if (simpEntry) entryByText.set(cand, simpEntry);
        }
      }
    })
  );

  // 3. Chạy Forward Maximum Matching (ưu tiên từ dài nhất có trong từ điển)
  const tokens: SegmentedWordToken[] = [];
  const hskDistribution: Record<string, number> = {};
  let wordCount = 0;
  let knownWordCount = 0;

  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!hasHanzi(ch)) {
      // Gom các ký tự không phải Hán tự liên tiếp (dấu câu, số, khoảng trắng)
      let j = i + 1;
      while (j < chars.length && !hasHanzi(chars[j])) j++;
      const nonHanzi = chars.slice(i, j).join('');
      tokens.push({
        text: nonHanzi,
        isHanziWord: false,
        entry: null,
        pinyin: '',
        hanViet: '',
        meaning: '',
        levelBadge: '',
      });
      i = j;
      continue;
    }

    let matchedText = ch;
    let matchedEntry: DictEntry | null = null;
    for (let len = Math.min(MAX_WORD_LEN, chars.length - i); len >= 1; len--) {
      const cand = chars.slice(i, i + len).join('');
      if (!Array.from(cand).every((c) => hasHanzi(c))) continue;
      const found = entryByText.get(cand);
      if (found) {
        matchedText = cand;
        matchedEntry = found;
        break;
      }
    }

    wordCount++;
    if (matchedEntry) {
      knownWordCount++;
      const badge =
        matchedEntry.hsk3 && matchedEntry.hsk3 <= 6
          ? `HSK ${matchedEntry.hsk3}`
          : matchedEntry.hsk2 && matchedEntry.hsk2 <= 6
          ? `HSK ${matchedEntry.hsk2}`
          : matchedEntry.hsk3 === 7
          ? 'Mở rộng'
          : 'Ngoài HSK';
      hskDistribution[badge] = (hskDistribution[badge] || 0) + 1;
      tokens.push({
        text: matchedText,
        isHanziWord: true,
        entry: matchedEntry,
        pinyin: matchedEntry.pinyin,
        hanViet: matchedEntry.hanViet,
        meaning: (matchedEntry.meaningsVi?.[0] || matchedEntry.meaning || '').split(';')[0].trim(),
        levelBadge: matchedEntry.level > 0 ? levelLabel(matchedEntry.level) : 'Mở rộng',
        wordId: matchedEntry.wordId,
      });
    } else {
      hskDistribution['Khác'] = (hskDistribution['Khác'] || 0) + 1;
      tokens.push({
        text: matchedText,
        isHanziWord: true,
        entry: null,
        pinyin: '',
        hanViet: '',
        meaning: '',
        levelBadge: '',
      });
    }
    i += Array.from(matchedText).length;
  }

  // Limit context to the current clause, even when a paragraph contains
  // several occurrences with unrelated meanings.
  for (const [i, token] of tokens.entries()) {
    if (!token.entry || !/^(?:还是|還是|或者)$/u.test(token.text)) continue;
    const boundary = /[，。？！；,.?!;\n]/u;
    let start = i, end = i + 1;
    while (start && !boundary.test(tokens[start - 1].text)) start--;
    while (end < tokens.length && !boundary.test(tokens[end++].text)) { /* include punctuation */ }
    const context = (from: number, to: number) => tokens.slice(from, to).map(t => t.text).join('').replace(/\s/g, '');
    token.meaning = contextualGloss(token.text, context(start, i), context(i + 1, end)) ?? token.meaning;
  }

  const pinyinLine = tokens
    .map((tok) => (tok.isHanziWord ? tok.pinyin || tok.text : tok.text))
    .join(' ')
    .replace(/\s+([，。！？；：,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    originalText: clean,
    tokens,
    pinyinLine,
    wordCount,
    knownWordCount,
    hskDistribution,
  };
}
