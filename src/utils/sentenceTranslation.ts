import { PICTURE_WORDS } from '../data/pictureWords';
import { exchanges } from '../data/wordUsage';
import { HSK_GRAMMAR_LIBRARY } from '../data/grammarLibrary';
import { READING_PASSAGES } from '../data/readingLibrary';
import { SHADOWING_LIBRARY } from './shadowing';
import type { VocabSlide } from '../data/chineseData';
import { lookupEntry, lookupSearch } from './dictionaryClient';
import { getAuthBearerHeaders, hasAiCredentials } from './chineseEngine';
import type { DictEntry } from './dictionarySearch';

export type TranslationDirection = 'zh-vi' | 'vi-zh';
export interface Translation {
  chinese: string;
  pinyin: string;
  vietnamese: string;
  source: 'Bài học' | 'Từ điển' | 'AI';
  structure?: string;
  note?: string;
}

const examples = [
  ...PICTURE_WORDS.map(card => card.example),
  ...exchanges.flatMap(exchange => exchange.lines),
  ...HSK_GRAMMAR_LIBRARY.flatMap(point => point.examples.map(({ zh, pinyin, vi }) => ({ hanzi: zh, pinyin, meaning: vi }))),
  { hanzi: '这是一本很好的汉越词典。', pinyin: 'Zhè shì yì běn hěn hǎo de Hàn-Yuè cídiǎn.', meaning: 'Đây là một cuốn từ điển Hán - Việt rất hay.' },
  ...SHADOWING_LIBRARY,
  ...READING_PASSAGES.flatMap(passage => passage.lines),
];

function normalize(text: string) {
  return text.normalize('NFC').trim().toLocaleLowerCase('vi')
    .replace(/[。！？.!?]+$/u, '').replace(/\s+/gu, ' ')
    .replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '');
}

export function findLessonTranslation(text: string, direction: TranslationDirection, slides: VocabSlide[]): Translation | null {
  const query = normalize(text);
  if (!query) return null;
  const entries = [
    ...slides.flatMap(s => [s, { hanzi: s.exampleHanzi, pinyin: s.examplePinyin, meaning: s.exampleMeaning }]),
    ...examples,
  ];
  const entry = entries.find(e => e.hanzi && e.meaning && normalize(direction === 'zh-vi' ? e.hanzi : e.meaning) === query);
  return entry ? { chinese: entry.hanzi, pinyin: entry.pinyin, vietnamese: entry.meaning, source: 'Bài học' } : null;
}

function vietnameseGlosses(entry: DictEntry): string[] {
  return entry.source === 'v2' ? entry.meaningsVi ?? [] : [entry.meaning, ...(entry.meaningsVi ?? [])].filter(Boolean);
}

export async function translateSentence(text: string, direction: TranslationDirection, slides: VocabSlide[], signal: AbortSignal): Promise<Translation> {
  const local = findLessonTranslation(text, direction, slides);
  if (local) return local;
  let entry;
  try {
    if (direction === 'zh-vi') {
      entry = await lookupEntry(text);
    } else {
      const hits = await lookupSearch(text, { limit: 12 });
      entry = hits.map(hit => hit.entry).find(e => vietnameseGlosses(e)
        .some(gloss => gloss.split(/[;,]/).some(v => normalize(v) === normalize(text))));
    }
  } catch { /* The online service can still translate when a dictionary shard is unavailable. */ }
  signal.throwIfAborted();
  const gloss = entry && vietnameseGlosses(entry)[0];
  if (entry && gloss) {
    return { chinese: entry.hanzi, pinyin: entry.pinyin, vietnamese: gloss, source: 'Từ điển' };
  }
  const headers = await getAuthBearerHeaders();
  if (!hasAiCredentials(headers)) throw new Error('Câu này chưa có trong bài học và từ điển. Đăng nhập để dùng bản dịch AI.');
  const response = await fetch('/api/ai/translate-analyze', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sentence: text, direction }), signal,
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'Đã đạt giới hạn dịch AI. Vui lòng thử lại sau.' : 'Dịch AI tạm thời chưa khả dụng. Hãy thử lại hoặc chọn câu mẫu.');
  const data = await response.json();
  if (typeof data.translatedText !== 'string' || !data.translatedText.trim()) throw new Error('Chưa nhận được bản dịch. Hãy thử lại.');
  return {
    chinese: direction === 'zh-vi' ? text : data.translatedText,
    vietnamese: direction === 'zh-vi' ? data.translatedText : text,
    pinyin: typeof data.pinyin === 'string' ? data.pinyin : '',
    structure: typeof data.literalVi === 'string' ? data.literalVi : undefined,
    note: typeof data.grammarCorrection === 'string' ? data.grammarCorrection : undefined,
    source: 'AI',
  };
}
