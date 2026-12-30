import { readingContexts } from '../../utils/readingContexts';
import { alternatives, conditions } from '../../utils/sentenceNotes';

type Reading = [text: string, pinyin: string, vi: string];
type Contrast = { keys: string[]; prompt: string; examples: [Reading, Reading]; more?: [Reading, Reading]; readings?: [string, string] };

// The audio for each example is a whole utterance. For neutral ma the
// full question, rather than a sustained isolated vowel, is essential.
export const listeningPairs: Contrast[] = [
  { keys: ['吗', '妈', '你好吗', '妈妈'], prompt: 'Nghe âm ma trong câu hỏi và khi gọi mẹ',
    examples: [['你好吗？', 'Nǐ hǎo ma?', 'Bạn khỏe không?'], ['妈妈', 'māma', 'mẹ']] },
  { keys: ['一', '一天', '一样'], prompt: '一 đổi thanh theo âm sau',
    examples: [['一天', 'yìtiān', 'một ngày'], ['一样', 'yíyàng', 'giống nhau']] },
  { keys: ['不', '不好', '不对', '不用', '不是'], prompt: '不 trước thanh 3 và thanh 4',
    examples: [['不好', 'bù hǎo', 'không tốt'], ['不对', 'bú duì', 'không đúng']] },
  ...readingContexts.map(row => ({
    keys: [row.word, ...row.examples.map(e => e[0]), ...(row.more?.map(e => e[0]) ?? []), ...(row.keys ?? [])],
    prompt: 'Hai cách đọc chữ ' + row.word + ' · ' + row.readings.join(' / '),
    examples: row.examples, more: row.more, readings: row.readings,
  })),
];

export const sentencePairs = [
  {
    words: ['还是', '或者'], examples: alternatives,
    tips: ['Hỏi người nghe chọn một trong hai.', 'Nêu hai khả năng đều chấp nhận được.'],
  },
  {
    words: ['只要', '只有'], examples: conditions,
    tips: ['Chỉ cần thỏa điều kiện này là đủ.', 'Đây là điều kiện bắt buộc.'],
  },
];
