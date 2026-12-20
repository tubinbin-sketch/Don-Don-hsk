import { PICTURE_WORDS } from '../data/pictureWords';
import { exchanges } from '../data/wordUsage';
import { HSK_GRAMMAR_LIBRARY } from '../data/grammarLibrary';
import { READING_PASSAGES } from '../data/readingLibrary';
import { SHADOWING_LIBRARY } from './shadowing';
import type { VocabSlide } from '../data/chineseData';
import { lookupEntry, lookupSearch } from './dictionaryClient';
import { getAuthBearerHeaders, hasAiCredentials, SMART_HANZI_DICTIONARY } from './chineseEngine';
import { choiceTranslation } from './choiceTranslation';
import type { DictEntry } from './dictionarySearch';

export type TranslationDirection = 'zh-vi' | 'vi-zh';
export interface Translation {
  chinese: string;
  pinyin: string;
  vietnamese: string;
  source: 'Bài học' | 'Mẫu câu' | 'Từ điển' | 'AI';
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
  ...Object.values(SMART_HANZI_DICTIONARY).map(e => ({ hanzi: e.exampleHanzi, pinyin: e.examplePinyin, meaning: e.exampleMeaning })),
  { hanzi: '你还是早点睡吧。', pinyin: 'Nǐ háishi zǎodiǎn shuì ba.', meaning: 'Bạn nên đi ngủ sớm thì hơn.' },
  { hanzi: '他还是不明白。', pinyin: 'Tā háishi bù míngbai.', meaning: 'Anh ấy vẫn chưa hiểu.' },
  { hanzi: '我还是喜欢喝茶。', pinyin: 'Wǒ háishi xǐhuan hē chá.', meaning: 'Tôi vẫn thích uống trà.' },
  { hanzi: '你可以喝茶或者咖啡。', pinyin: 'Nǐ kěyǐ hē chá huòzhě kāfēi.', meaning: 'Bạn có thể uống trà hoặc cà phê.' },
  { hanzi: '只要你来，我就去。', pinyin: 'Zhǐyào nǐ lái, wǒ jiù qù.', meaning: 'Chỉ cần bạn đến là tôi sẽ đi.' },
  { hanzi: '只有你来，我才去。', pinyin: 'Zhǐyǒu nǐ lái, wǒ cái qù.', meaning: 'Chỉ khi bạn đến thì tôi mới đi.' },
  { hanzi: '我每天用电脑学习汉语，希望以后工作一帆风顺。', pinyin: 'Wǒ měitiān yòng diànnǎo xuéxí Hànyǔ, xīwàng yǐhòu gōngzuò yìfānfēngshùn.', meaning: 'Tôi dùng máy tính để học tiếng Trung mỗi ngày, mong sau này công việc thuận buồm xuôi gió.' },
  { hanzi: '虽然汉字有点儿难，但是只要每天坚持练习，就能越学越好。', pinyin: 'Suīrán Hànzì yǒudiǎnr nán, dànshì zhǐyào měitiān jiānchí liànxí, jiù néng yuè xué yuè hǎo.', meaning: 'Tuy chữ Hán hơi khó nhưng chỉ cần kiên trì luyện tập mỗi ngày là sẽ càng học càng giỏi.' },
  { hanzi: '今天天气很暖和，我们一边喝茶一边聊天吧。', pinyin: 'Jīntiān tiānqì hěn nuǎnhuo, wǒmen yìbiān hē chá yìbiān liáotiān ba.', meaning: 'Hôm nay trời ấm áp, chúng mình vừa uống trà vừa trò chuyện nhé.' },
];

function normalize(text: string) {
  return text.normalize('NFC').trim().toLocaleLowerCase('vi')
    .replace(/[。！？.!?]+$/u, '').trimEnd().replace(/\s+/gu, ' ')
    .replace(/\s*[,，]\s*/gu, '，')
    .replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '');
}

type Example = { hanzi: string; pinyin: string; meaning: string };

// Keep the first reviewed translation for each key, as in the lesson list.
// Build the index only when opening the translator.
function indexExamples(entries: Example[], direction: TranslationDirection) {
  const index = new Map<string, Example>();
  for (const e of entries) {
    if (!e.hanzi || !e.meaning) continue;
    const key = normalize(direction === 'zh-vi' ? e.hanzi : e.meaning);
    if (!index.has(key)) index.set(key, e);
  }
  return index;
}
const indexes: Partial<Record<TranslationDirection, Map<string, Example>>> = {};

export function findLessonTranslation(text: string, direction: TranslationDirection, slides: VocabSlide[]): Translation | null {
  const local = indexExamples(slides.flatMap(s => [s, { hanzi: s.exampleHanzi, pinyin: s.examplePinyin, meaning: s.exampleMeaning }]), direction);
  const library = indexes[direction] ??= indexExamples(examples, direction);
  function match(line: string): Translation | null {
    const query = normalize(line);
    if (!query) return null;
    const entry = local.get(query) ?? library.get(query);
    const choice = choiceTranslation(query, direction);
    if (!entry) return choice;
    return { chinese: entry.hanzi, pinyin: entry.pinyin, vietnamese: entry.meaning, source: 'Bài học', structure: choice?.structure };
  }
  const exact = match(text);
  if (exact) return exact;

  // A short dialogue can mix lesson examples with choice questions. Only
  // display a full translation when every sentence was recognized.
  const lines = text.split(/(?<=[。！？.!?])\s*|\n+/u).filter(line => line.trim());
  if (lines.length < 2) return null;
  const parts: Translation[] = [];
  for (const line of lines) {
    const part = match(line);
    if (!part || !/[。！？.!?]$/u.test(part.chinese)) return null;
    parts.push(part);
  }
  return {
    chinese: parts.map(part => part.chinese).join('\n'),
    pinyin: parts.map(part => part.pinyin).join('\n'),
    vietnamese: parts.map(part => part.vietnamese).join('\n'),
    source: parts.some(p => p.source === 'Mẫu câu') ? 'Mẫu câu' : 'Bài học',
    structure: parts.map(p => p.chinese + ' · ' + p.vietnamese).join('\n'),
  };
}

function vietnameseGlosses(entry: DictEntry): string[] {
  return entry.source === 'v2' ? entry.meaningsVi ?? [] : [entry.meaning, ...(entry.meaningsVi ?? [])].filter(Boolean);
}

export async function translateSentence(text: string, direction: TranslationDirection, slides: VocabSlide[], signal: AbortSignal): Promise<Translation> {
  signal.throwIfAborted();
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
  const gloss = entry && (direction === 'vi-zh' ? text : vietnameseGlosses(entry)[0]);
  if (entry && gloss) {
    return { chinese: entry.hanzi, pinyin: entry.pinyin, vietnamese: gloss, source: 'Từ điển' };
  }
  const headers = await getAuthBearerHeaders();
  signal.throwIfAborted();
  if (!hasAiCredentials(headers)) throw new Error('Câu này chưa có trong bài học và từ điển. Đăng nhập để dùng bản dịch AI.');
  const response = await fetch('/api/ai/translate-analyze', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sentence: text, direction }), signal,
  });
  if (response.status === 403) throw new Error('Tài khoản hiện chưa có quyền dịch bằng AI. Bạn vẫn có thể tra từng từ hoặc chọn câu mẫu.');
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
