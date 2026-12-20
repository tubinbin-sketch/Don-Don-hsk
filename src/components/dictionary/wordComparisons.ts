import { alternatives, conditions } from '../../utils/sentenceNotes';

type Reading = [text: string, pinyin: string, vi: string];
type Contrast = { keys: string[]; prompt: string; examples: [Reading, Reading] };

// The audio for each example is a whole utterance. For neutral ma the
// full question, rather than a sustained isolated vowel, is essential.
export const listeningPairs: Contrast[] = [
  { keys: ['吗', '妈', '你好吗', '妈妈'], prompt: 'Nghe âm ma trong câu hỏi và khi gọi mẹ',
    examples: [['你好吗？', 'Nǐ hǎo ma?', 'Bạn khỏe không?'], ['妈妈', 'māma', 'mẹ']] },
  { keys: ['一', '一天', '一样'], prompt: '一 đổi thanh theo âm sau',
    examples: [['一天', 'yìtiān', 'một ngày'], ['一样', 'yíyàng', 'giống nhau']] },
  { keys: ['不', '不好', '不对', '不用', '不是'], prompt: '不 trước thanh 3 và thanh 4',
    examples: [['不好', 'bù hǎo', 'không tốt'], ['不对', 'bú duì', 'không đúng']] },
  { keys: ['行', '银行', '行人', '行业'], prompt: 'Hai cách đọc chữ 行',
    examples: [['银行', 'yínháng', 'ngân hàng'], ['行人', 'xíngrén', 'người đi bộ']] },
  { keys: ['长', '长城', '长大', '校长'], prompt: 'Hai cách đọc chữ 长',
    examples: [['长城', 'Chángchéng', 'Vạn Lý Trường Thành'], ['长大', 'zhǎngdà', 'lớn lên']] },
  { keys: ['还', '还有', '还书'], prompt: 'Hai cách đọc chữ 还',
    examples: [['还有', 'hái yǒu', 'vẫn còn'], ['还书', 'huán shū', 'trả sách']] },
  { keys: ['乐', '快乐', '音乐'], prompt: 'Hai cách đọc chữ 乐',
    examples: [['快乐', 'kuàilè', 'vui vẻ'], ['音乐', 'yīnyuè', 'âm nhạc']] },
  { keys: ['觉', '感觉', '睡觉', '觉得'], prompt: 'Hai cách đọc chữ 觉',
    examples: [['感觉', 'gǎnjué', 'cảm giác'], ['睡觉', 'shuìjiào', 'ngủ']] },
  { keys: ['重', '重要', '重新'], prompt: 'Hai cách đọc chữ 重',
    examples: [['重要', 'zhòngyào', 'quan trọng'], ['重新', 'chóngxīn', 'lại từ đầu']] },
  { keys: ['着', '看着', '着急', '穿着', '睡着'], prompt: 'Thanh nhẹ và thanh 2 của 着',
    examples: [['看着', 'kànzhe', 'đang nhìn'], ['着急', 'zháojí', 'sốt ruột']] },
  { keys: ['得', '记得', '得到'], prompt: 'Thanh nhẹ và thanh 2 của 得',
    examples: [['记得', 'jìde', 'nhớ'], ['得到', 'dédào', 'nhận được']] },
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
