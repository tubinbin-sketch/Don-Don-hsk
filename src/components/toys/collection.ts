import { PICTURE_WORDS } from '../../data/pictureWords';

const models = new Map(Object.entries({
  旅行: 'suitcase', 电车: 'tram', 咖啡: 'coffee', 苹果: 'apple', 茶: 'tea', 米饭: 'rice',
  鸡蛋: 'egg', 水: 'water', 书: 'book', 笔: 'pen', 书包: 'bag', 课桌: 'desk', 太阳: 'sun',
  星星: 'star', 树: 'tree', 花: 'flower', 电视: 'tv', 椅子: 'chair', 灯: 'lamp', 手机: 'phone',
  电脑: 'computer', 相机: 'camera', 杯子: 'cup',
}));

export const objects = PICTURE_WORDS.flatMap(card => {
  const model = models.get(card.word);
  return model ? [{ ...card, model }] : [];
});

export const cities = [
  { model: 'beijing', name: 'Bắc Kinh', hanzi: '北京', pinyin: 'Běijīng', stop: 'Thiên Đàn', word: '天坛', reading: 'Tiāntán' },
  { model: 'xian', name: 'Tây An', hanzi: '西安', pinyin: 'Xī’ān', stop: 'Tường thành cổ', word: '古城墙', reading: 'gǔ chéngqiáng' },
  { model: 'chengdu', name: 'Thành Đô', hanzi: '成都', pinyin: 'Chéngdū', stop: 'Gấu trúc', word: '大熊猫', reading: 'dà xióngmāo' },
  { model: 'guangzhou', name: 'Quảng Châu', hanzi: '广州', pinyin: 'Guǎngzhōu', stop: 'Tháp Quảng Châu', word: '广州塔', reading: 'Guǎngzhōu Tǎ' },
  { model: 'hangzhou', name: 'Hàng Châu', hanzi: '杭州', pinyin: 'Hángzhōu', stop: 'Tây Hồ', word: '西湖', reading: 'Xīhú' },
  { model: 'shanghai', name: 'Thượng Hải', hanzi: '上海', pinyin: 'Shànghǎi', stop: 'Tháp Đông Phương Minh Châu', word: '东方明珠塔', reading: 'Dōngfāng Míngzhū Tǎ' },
] as const;

export const medals = {
  'first-steps': 'badge0', 'daily-goal': 'badge1', 'all-quests': 'badge2',
  'streak-3': 'badge3', 'streak-7': 'badge4', 'streak-14': 'badge5', 'streak-30': 'badge6',
  'words-50': 'badge7', 'words-100': 'badge8', 'words-200': 'badge9', 'words-500': 'badge10',
} as const;
