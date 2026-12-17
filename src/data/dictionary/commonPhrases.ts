/**
 * Câu giao tiếp thường ngày không nằm trong danh sách từ HSK 3.0.
 *
 * Danh sách HSK chỉ có từ đơn lẻ ("你", "好") nên tra "你好" hay "ni hao" trước
 * đây không ra gì. Các cụm dưới đây do nhóm 汉萌羊 HSK soạn (pinyin, âm Hán
 * Việt, nghĩa) và được gộp vào chỉ mục tra từ cùng kho HSK.
 * Thứ tự cột giống hskDictionary.json.
 */
import type { RawDictRow } from '../../utils/dictionarySearch';

const phrase = (hanzi: string, pinyin: string, hanViet: string, meaning: string): RawDictRow => [
  hanzi,
  pinyin,
  hanViet,
  1,
  meaning,
  'l',
  '',
  0,
  '',
];

export const COMMON_PHRASE_ROWS: RawDictRow[] = [
  // Illustrated words missing from the compact dictionary. Level 0 means ungraded.
  ['面条', 'miàn tiáo', 'diện điều', 0, 'mì sợi', 'n', '', 0, '麵條'],
  ['课桌', 'kè zhuō', 'khóa trác', 0, 'bàn học', 'n', '', 0, '課桌'],
  ['融会贯通', 'róng huì guàn tōng', 'dung hội quán thông', 0, 'hiểu thấu và vận dụng linh hoạt', 'i', '', 0, '融會貫通'],
  ['山水', 'shān shuǐ', 'sơn thủy', 0, 'non nước, sơn thủy', 'n', '', 0, ''],
  ['熊猫', 'xióng māo', 'hùng miêu', 0, 'gấu trúc', 'n', '', 0, '熊貓'],
  ['兔子', 'tù zi', 'thố tử', 0, 'thỏ', 'n', '', 0, ''],
  ['看书', 'kàn shū', 'khán thư', 0, 'đọc sách', 'v', '', 0, '看書'],
  ['喝水', 'hē shuǐ', 'hát thủy', 0, 'uống nước', 'v', '', 0, ''],
  ['写字', 'xiě zì', 'tả tự', 0, 'viết chữ', 'v', '', 0, '寫字'],
  ['打篮球', 'dǎ lán qiú', 'đả lam cầu', 0, 'chơi bóng rổ', 'v', '', 0, '打籃球'],
  ['雨伞', 'yǔ sǎn', 'vũ tản', 0, 'ô che mưa', 'n', '', 0, '雨傘'],
  ['橙子', 'chéng zi', 'tranh tử', 0, 'quả cam', 'n', '', 0, ''],
  ['草莓', 'cǎo méi', 'thảo môi', 0, 'dâu tây', 'n', '', 0, ''],
  ['芒果', 'máng guǒ', 'mang quả', 0, 'quả xoài', 'n', '', 0, ''],
  ['桃子', 'táo zi', 'đào tử', 0, 'quả đào', 'n', '', 0, ''],
  ['柠檬', 'níng méng', 'ninh mông', 0, 'chanh vàng', 'n', '', 0, '檸檬'],
  ['樱桃', 'yīng táo', 'anh đào', 0, 'quả anh đào', 'n', '', 0, '櫻桃'],
  ['菠萝', 'bō luó', 'ba la', 0, 'quả dứa, thơm', 'n', '', 0, '菠蘿'],

  phrase('你好', 'nǐ hǎo', 'nhĩ hảo', 'xin chào'),
  phrase('您好', 'nín hǎo', 'nâm hảo', 'xin chào (kính trọng)'),
  phrase('你好吗', 'nǐ hǎo ma', 'nhĩ hảo ma', 'bạn khỏe không?'),
  phrase('我很好', 'wǒ hěn hǎo', 'ngã ngận hảo', 'tôi rất khỏe'),
  phrase('早上好', 'zǎo shang hǎo', 'tảo thượng hảo', 'chào buổi sáng'),
  phrase('晚上好', 'wǎn shang hǎo', 'vãn thượng hảo', 'chào buổi tối'),
  phrase('明天见', 'míng tiān jiàn', 'minh thiên kiến', 'mai gặp lại'),
  phrase('好久不见', 'hǎo jiǔ bú jiàn', 'hảo cửu bất kiến', 'lâu rồi không gặp'),
  phrase('认识你很高兴', 'rèn shi nǐ hěn gāo xìng', 'nhận thức nhĩ ngận cao hứng', 'rất vui được biết bạn'),
  phrase('不用谢', 'bú yòng xiè', 'bất dụng tạ', 'không cần cảm ơn; không có gì'),
  phrase('辛苦了', 'xīn kǔ le', 'tân khổ liễu', 'bạn vất vả rồi'),
  phrase('麻烦你', 'má fan nǐ', 'ma phiền nhĩ', 'làm phiền bạn'),
  phrase('打扰一下', 'dǎ rǎo yí xià', 'đả nhiễu nhất hạ', 'xin làm phiền một chút'),
  phrase('多少钱', 'duō shao qián', 'đa thiểu tiền', 'bao nhiêu tiền?'),
  phrase('没问题', 'méi wèn tí', 'một vấn đề', 'không vấn đề gì'),
  phrase('是的', 'shì de', 'thị đích', 'đúng vậy; vâng'),
  phrase('不是', 'bú shì', 'bất thị', 'không phải'),
  phrase('好的', 'hǎo de', 'hảo đích', 'được; vâng'),
  phrase('不知道', 'bù zhī dào', 'bất tri đạo', 'không biết'),
  phrase('听不懂', 'tīng bu dǒng', 'thính bất đổng', 'nghe không hiểu'),
  phrase('慢一点', 'màn yì diǎn', 'mạn nhất điểm', 'chậm một chút'),
  phrase('再说一遍', 'zài shuō yí biàn', 'tái thuyết nhất biến', 'nói lại một lần nữa'),
  phrase('慢走', 'màn zǒu', 'mạn tẩu', 'đi thong thả nhé (lời tiễn khách)'),
  phrase('生日快乐', 'shēng rì kuài lè', 'sinh nhật khoái lạc', 'chúc mừng sinh nhật'),
  phrase('新年快乐', 'xīn nián kuài lè', 'tân niên khoái lạc', 'chúc mừng năm mới'),
  phrase('我爱你', 'wǒ ài nǐ', 'ngã ái nhĩ', 'anh yêu em; tôi yêu bạn'),
  // Từ vựng của hai bài đọc cổ văn, thuộc phần tra cứu mở rộng.
  ['以捕鱼为生', 'yǐ bǔ yú wéi shēng', 'dĩ bộ ngư vi sinh', 0, 'sống bằng nghề đánh cá', 'l', '', 0, '以捕魚為生'],
  ['沿着小溪走', 'yán zhe xiǎo xī zǒu', 'duyên trứ tiểu khê tẩu', 0, 'đi men theo con suối', 'l', '', 0, '沿著小溪走'],
  ['上山采药', 'shàng shān cǎi yào', 'thượng sơn thải dược', 0, 'lên núi hái thuốc', 'l', '', 0, '上山採藥'],
  ['落英缤纷', 'luò yīng bīn fēn', 'lạc anh tân phân', 0, 'cánh hoa rơi lả tả', 'i', '', 0, '落英繽紛'],
  ['缘溪', 'yuán xī', 'duyên khê', 0, 'men theo dòng suối (văn cổ)', 'l', '', 0, '緣溪'],
  ['落英', 'luò yīng', 'lạc anh', 0, 'hoa rụng, cánh hoa rơi', 'n', '', 0, ''],
  ['隐者', 'yǐn zhě', 'ẩn giả', 0, 'người ở ẩn', 'n', '', 0, '隱者'],
  ['采药', 'cǎi yào', 'thải dược', 0, 'hái cây thuốc', 'v', '', 0, '採藥'],
];
