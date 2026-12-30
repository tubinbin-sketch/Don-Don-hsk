import { pinyinReadingKey } from './pinyinSyllables';

type Example = [hanzi: string, pinyin: string, vietnamese: string];
type Contrast = {
  word: string;
  readings: [string, string];
  examples: [Example, Example];
  more?: [Example, Example];
  keys?: string[];
};

// Use the same two senses in dictionary listening, tutor targeting and the
// server allowlist. Learner-entered text is never treated as a pronunciation.
export const readingContexts: Contrast[] = [
  { word: '好', readings: ['hǎo','hào'],
    examples: [['好吃','hǎochī','ngon'],['爱好','àihào','sở thích']],
    more: [['好人','hǎorén','người tốt'],['好奇','hàoqí','tò mò']] },
  { word: '行', readings: ['xíng','háng'],
    examples: [['行走','xíngzǒu','đi bộ'],['银行','yínháng','ngân hàng']],
    more: [['行为','xíngwéi','hành vi'],['行业','hángyè','ngành nghề']],
    keys: ['行人','行李'] },
  { word: '长', readings: ['cháng','zhǎng'],
    examples: [['长江','Cháng Jiāng','sông Trường Giang'],['长大','zhǎngdà','lớn lên']],
    keys: ['长城','校长'] },
  { word: '还', readings: ['hái','huán'],
    examples: [['还有','hái yǒu','vẫn còn'],['还书','huán shū','trả sách']] },
  { word: '乐', readings: ['lè','yuè'],
    examples: [['快乐','kuàilè','vui vẻ'],['音乐','yīnyuè','âm nhạc']] },
  { word: '觉', readings: ['jué','jiào'],
    examples: [['觉得','juéde','cảm thấy'],['睡觉','shuìjiào','ngủ']], keys: ['感觉'] },
  { word: '重', readings: ['zhòng','chóng'],
    examples: [['重要','zhòngyào','quan trọng'],['重新','chóngxīn','lại từ đầu']] },
  { word: '便', readings: ['biàn','pián'],
    examples: [['方便','fāngbiàn','thuận tiện'],['便宜','piányi','rẻ']] },
  { word: '着', readings: ['zhe','zháo'],
    examples: [['看着','kànzhe','đang nhìn'],['着急','zháojí','sốt ruột']], keys: ['穿着','睡着'] },
  { word: '得', readings: ['de','dé'],
    examples: [['记得','jìde','nhớ'],['得到','dédào','nhận được']] },
];

const byWord = new Map(readingContexts.map(row => [row.word, row]));
export function contextReading(word: string, pinyin: unknown) {
  const row = byWord.get(word);
  if (!row || typeof pinyin !== 'string' || pinyin.length > 14) return;
  const key = pinyinReadingKey(pinyin);
  return row.readings.find(reading => reading === key);
}

export function practiceKey(hanzi: string, pinyin?: string) {
  const reading = contextReading(hanzi, pinyin);
  return reading ? hanzi + ':' + reading : hanzi;
}
