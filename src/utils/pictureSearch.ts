import { PICTURE_TOPICS, type PictureWord } from '../data/pictureWords';
import { normalizeFoldedSearchText } from './hskStudyHelpers';
import { pinyinReadingKey } from './pinyinSyllables';

// Only the variants present in the picture deck. Don't download the full
// dictionary or change the display spelling of a learner's search.
const simplified = new Map(Object.entries({
  電:'电', 車:'车', 飛:'飞', 機:'机', 鐵:'铁', 圖:'图', 蘋:'苹', 飯:'饭', 麵:'面', 條:'条', 雞:'鸡',
  書:'书', 學:'学', 習:'习', 師:'师', 筆:'笔', 課:'课', 會:'会', 貫:'贯', 溫:'温', 園:'园', 陽:'阳',
  樹:'树', 媽:'妈', 爺:'爷', 醫:'医', 護:'护', 廚:'厨', 農:'农', 記:'记', 畫:'画', 務:'务', 員:'员',
  調:'调', 視:'视', 門:'门', 戶:'户', 燈:'灯', 發:'发', 貓:'猫', 龍:'龙', 鳥:'鸟', 馬:'马', 魚:'鱼',
  覺:'觉', 寫:'写', 籃:'篮', 腦:'脑', 傘:'伞', 錶:'表', 鏡:'镜', 鑰:'钥', 檸:'柠', 櫻:'樱', 蘿:'萝',
}));

const compact = (text: string) => normalizeFoldedSearchText(text).replace(/[\s'’·-]/g, '');
const index = PICTURE_TOPICS.flatMap(({ name, cards }) => cards.map(card => ({
  card, topic: name, reading: pinyinReadingKey(card.pinyin),
  spelling: compact(card.pinyin), gloss: compact(card.meaning),
})));
export type PictureMatch = { card: PictureWord; topic: string };

export function searchPictures(query: string, topic = ''): PictureMatch[] {
  const text = query.trim().normalize('NFC');
  const pool = topic ? index.filter(row => row.topic === topic) : index;
  if (!text) return pool;
  const key = compact([...text].map(ch => simplified.get(ch) ?? ch).join(''));
  if (!key) return [];
  const spelling = key.replace(/([nljqxy])(?:v|u:)/g, '$1u');
  const reading = pinyinReadingKey(text);
  const numbered = /\d/.test(text);
  if (numbered && (!/^(?:[a-züv:]+[1-5][\s'’-]*)+$/i.test(text) || !reading)) return [];

  // Preserve lesson order within each rank. A full word beats a substring.
  const matches: PictureMatch[][] = [[], [], []];
  for (const row of pool) {
    const { card, gloss } = row;
    if (card.word === key || gloss === key || row.reading === reading) matches[0].push(row);
    else if (!numbered && row.spelling === spelling) matches[1].push(row);
    else if (numbered ? row.reading.includes(reading)
      : card.word.includes(key) || gloss.includes(key) || row.spelling.includes(spelling)) matches[2].push(row);
  }
  return matches.flat();
}
