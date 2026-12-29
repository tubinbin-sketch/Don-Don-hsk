import { shuffle } from '../../utils/pictureQuiz';
import { changeSyllableTone, getPinyinTone, type ToneNumber } from '../../utils/pinyinSyllables';
import { analyzeToneSandhi } from '../../utils/toneSandhi';

export interface ToneWord {
  hanzi: string;
  reading: string;
  meaning: string;
  tip: string;
  citation?: string;
}

export const singleTones: ToneWord[] = [
  { hanzi: '书', reading: 'shū', meaning: 'sách', tip: 'Giữ giọng cao và đều từ đầu đến cuối.' },
  { hanzi: '茶', reading: 'chá', meaning: 'trà', tip: 'Từ mức vừa, đưa giọng lên cao dần.' },
  { hanzi: '水', reading: 'shuǐ', meaning: 'nước', tip: 'Khi đọc riêng, hạ giọng xuống thấp rồi nâng lên.' },
  { hanzi: '换', reading: 'huàn', meaning: 'đổi', tip: 'Bắt đầu cao, hạ giọng nhanh và dứt khoát.' },
];

// Compare one syllable at a time. Reference playback never changes the quiz.
export const toneReferences = [
  { label: 'Âm ma', words: [
    { hanzi: '妈', reading: 'mā', meaning: 'mẹ' },
    { hanzi: '麻', reading: 'má', meaning: 'cây gai' },
    { hanzi: '马', reading: 'mǎ', meaning: 'ngựa' },
    { hanzi: '骂', reading: 'mà', meaning: 'mắng' },
  ] },
  { label: 'Âm qing', words: [
    { hanzi: '青', reading: 'qīng', meaning: 'xanh' },
    { hanzi: '情', reading: 'qíng', meaning: 'tình cảm' },
    { hanzi: '请', reading: 'qǐng', meaning: 'mời' },
    { hanzi: '庆', reading: 'qìng', meaning: 'chúc mừng' },
  ] },
  { label: 'Âm wen', words: [
    { hanzi: '温', reading: 'wēn', meaning: 'ấm' },
    { hanzi: '闻', reading: 'wén', meaning: 'nghe thấy' },
    { hanzi: '吻', reading: 'wěn', meaning: 'hôn' },
    { hanzi: '问', reading: 'wèn', meaning: 'hỏi' },
  ] },
  { label: 'Từ quen thuộc', words: singleTones },
];

// Use complete recordings. Splicing isolated characters would lose light tones and phrasing.
export const pairedTones: ToneWord[] = [
  { hanzi: '温暖', reading: 'wēn nuǎn', meaning: 'ấm áp', tip: 'Giữ wēn ngang, rồi hạ giọng ở nuǎn.' },
  { hanzi: '明天', reading: 'míng tiān', meaning: 'ngày mai', tip: 'Nâng giọng ở míng rồi giữ cao ở tiān.' },
  { hanzi: '交通', reading: 'jiāo tōng', meaning: 'giao thông', tip: 'Cả hai âm đều mang thanh ngang.' },
  { hanzi: '努力', reading: 'nǔ lì', meaning: 'nỗ lực', tip: 'Nǔ đứng trước thanh 4 nên chỉ cần hạ thấp, rồi đọc lì dứt khoát.' },
  { hanzi: '考试', reading: 'kǎo shì', meaning: 'thi', tip: 'Hạ thấp giọng ở kǎo rồi chuyển lên cao để bắt đầu shì.' },
  { hanzi: '聪明', reading: 'cōng ming', meaning: 'thông minh', tip: 'Trong từ này, ming đọc ngắn và nhẹ hơn míng khi đứng riêng.' },
  { hanzi: '照顾', reading: 'zhào gù', meaning: 'chăm sóc', tip: 'Hai thanh 4 liền nhau. Âm đầu thường hạ ít hơn âm sau.' },
  { hanzi: '花园', reading: 'huā yuán', meaning: 'vườn hoa', tip: 'Giữ huā cao và ngang, sau đó nâng giọng ở yuán.' },
];

// Keep the same connected reading in the dictionary, in practice and in
// the answer key. Play the full word to preserve its actual intonation.
export const connectedTones: ToneWord[] = [
  ['你好', 'nǐ hǎo', 'xin chào'],
  ['可以', 'kě yǐ', 'có thể'],
  ['一天', 'yī tiān', 'một ngày'],
  ['一样', 'yī yàng', 'giống nhau'],
  ['不是', 'bù shì', 'không phải'],
  ['不对', 'bù duì', 'không đúng'],
  ['朋友', 'péng you', 'bạn bè'],
  ['咱们', 'zán men', 'chúng ta'],
].map(([hanzi, citation, meaning]) => {
  const { spokenPinyin, explanationVi } = analyzeToneSandhi(hanzi, citation);
  return { hanzi, citation, meaning, reading: spokenPinyin, tip: explanationVi };
});

const tones = ['1', '2', '3', '4'];
export function buildRound(words: readonly ToneWord[]) {
  return shuffle(words).map(word => {
    const [first, last] = word.reading.split(' ').map(s => String(getPinyinTone(s)));
    if (!last) return { word, answer: first, options: [...tones] };

    const answer = first + '-' + last;
    // Contrast connected speech with the citation tone when it differs.
    const base = word.citation && String(getPinyinTone(word.citation.split(' ')[0]));
    const otherFirst = base && base !== first ? base : shuffle(tones.filter(t => t !== first))[0];
    const otherLast = shuffle([...tones, '5'].filter(t => t !== last))[0];
    return { word, answer, options: shuffle([
      answer, first + '-' + otherLast, otherFirst + '-' + last, otherFirst + '-' + otherLast,
    ]) };
  });
}

export function optionReading(word: ToneWord, pattern: string) {
  const tones = pattern.split('-');
  return word.reading.split(' ').map((s, i) => changeSyllableTone(s, Number(tones[i]) as ToneNumber)).join(' ');
}
