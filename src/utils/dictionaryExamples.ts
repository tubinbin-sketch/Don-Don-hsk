/**
 * Câu ví dụ cho từ đang tra.
 *
 * Kho từ HSK không kèm câu ví dụ, nên ví dụ được lấy từ những gì ứng dụng đã
 * có và đã được soát: từ vựng bài học, từ điển giảng dạy và kho câu Shadowing.
 * Nhờ vậy ví dụ luôn là câu thật, có pinyin và nghĩa, chứ không phải câu máy
 * tự đặt.
 */
import type { VocabSlide } from '../data/chineseData';
import type { SmartDictEntry } from './chineseEngine';
import type { DictExample } from '../components/dictionary/WordDetailCard';

export interface ExampleSource {
  slides?: VocabSlide[];
  smartDict?: Record<string, SmartDictEntry>;
  sentences?: Array<{ hanzi: string; pinyin: string; meaning: string; sourceLabel?: string }>;
}

function tidy(text: string): string {
  return (text || '')
    .replace(/([㐀-鿿　-〿＀-￯])\s+(?=[㐀-鿿　-〿＀-￯])/g, '$1')
    .trim();
}

export function findExamplesForWord(
  hanzi: string,
  source: ExampleSource,
  limit = 3
): DictExample[] {
  const word = (hanzi || '').trim();
  if (!word) return [];
  const { slides = [], smartDict = {}, sentences = [] } = source;
  const out: DictExample[] = [];
  const seen = new Set<string>();

  const push = (example: DictExample) => {
    const hanziText = tidy(example.hanzi);
    if (!hanziText || !hanziText.includes(word) || seen.has(hanziText)) return;
    seen.add(hanziText);
    out.push({ ...example, hanzi: hanziText });
  };

  // 1. Từ vựng bài học: ví dụ do giáo viên soạn, sát bài nhất.
  slides.forEach((slide) => {
    if (!slide.exampleHanzi) return;
    push({
      hanzi: slide.exampleHanzi,
      pinyin: slide.examplePinyin || '',
      meaning: slide.exampleMeaning || '',
      source: `Bài học · ${slide.hanzi}`,
    });
  });

  // 2. Từ điển giảng dạy sẵn trong ứng dụng.
  const entry = smartDict[word];
  if (entry?.exampleHanzi) {
    push({
      hanzi: entry.exampleHanzi,
      pinyin: entry.examplePinyin || '',
      meaning: entry.exampleMeaning || '',
      source: 'Từ điển Don Don',
    });
  }
  Object.entries(smartDict).forEach(([key, item]) => {
    if (key === word || !item?.exampleHanzi) return;
    push({
      hanzi: item.exampleHanzi,
      pinyin: item.examplePinyin || '',
      meaning: item.exampleMeaning || '',
      source: `Từ điển Don Don · ${key}`,
    });
  });

  // 3. Kho câu Shadowing: câu đã phân cấp theo HSK.
  sentences.forEach((item) => {
    push({
      hanzi: item.hanzi,
      pinyin: item.pinyin || '',
      meaning: item.meaning || '',
      source: item.sourceLabel ? `Shadowing · ${item.sourceLabel}` : 'Kho câu Shadowing',
    });
  });

  return out.slice(0, limit);
}
