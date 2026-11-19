/**
 * Bộ máy tìm kiếm và liên kết 2 chiều cho Thư viện Ngữ pháp HSK 1–6.
 */
import {
  HSK_GRAMMAR_LIBRARY,
  type GrammarCategory,
  type GrammarPoint,
} from '../data/grammarLibrary';
import { stripDiacritics } from './dictionarySearch';

export interface GrammarFilterOptions {
  query?: string;
  level?: number | null;
  category?: GrammarCategory | 'all';
}

/** Lọc và tìm kiếm điểm ngữ pháp theo cấp HSK, nhóm loại, chữ Hán, pinyin hoặc tiếng Việt. */
export function searchGrammarLibrary(options: GrammarFilterOptions = {}): GrammarPoint[] {
  const { query = '', level = null, category = 'all' } = options;
  const raw = query.trim();
  const plain = stripDiacritics(raw).replace(/\s+/g, ' ').trim();

  return HSK_GRAMMAR_LIBRARY.filter((point) => {
    if (level && point.level !== level) return false;
    if (category && category !== 'all' && point.category !== category) return false;
    if (!raw) return true;

    if (
      point.keywords.some((kw) => kw.includes(raw) || raw.includes(kw)) ||
      point.pattern.includes(raw) ||
      point.title.includes(raw)
    ) {
      return true;
    }

    const haystack = stripDiacritics(
      [
        point.title,
        point.pattern,
        point.explanationVi,
        point.category,
        ...point.examples.map((ex) => `${ex.zh} ${ex.pinyin} ${ex.vi}`),
      ].join(' ')
    );
    return plain.split(' ').every((tok) => tok.length === 0 || haystack.includes(tok));
  });
}

/**
 * Liên kết 2 chiều Từ điển → Ngữ pháp:
 * Tìm các điểm ngữ pháp HSK 1–6 có liên quan trực tiếp đến từ Hán đang tra.
 */
export function findGrammarForWord(hanzi: string, limit = 4): GrammarPoint[] {
  const clean = (hanzi || '').trim();
  if (!clean) return [];

  const exact: GrammarPoint[] = [];
  const related: GrammarPoint[] = [];

  for (const point of HSK_GRAMMAR_LIBRARY) {
    if (point.keywords.includes(clean)) {
      exact.push(point);
    } else if (
      clean.length >= 2 &&
      point.keywords.some((kw) => kw.length >= 2 && (kw.includes(clean) || clean.includes(kw)))
    ) {
      related.push(point);
    }
  }

  return [...exact, ...related].slice(0, limit);
}
