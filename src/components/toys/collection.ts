import { PICTURE_WORDS } from '../../data/pictureWords';

// Load just the shared starter set or the topic of the selected word.
export const wordPacks = {
  objects: {
  旅行: 'suitcase', 电车: 'tram', 咖啡: 'coffee', 苹果: 'apple', 茶: 'tea', 米饭: 'rice',
  鸡蛋: 'egg', 水: 'water', 书: 'book', 笔: 'pen', 书包: 'bag', 课桌: 'desk', 太阳: 'sun',
  星星: 'star', 树: 'tree', 花: 'flower', 电视: 'tv', 椅子: 'chair', 灯: 'lamp', 手机: 'phone',
  电脑: 'computer', 相机: 'camera', 杯子: 'cup',
  },
  transit: { 飞机: 'plane', 自行车: 'bike', 出租车: 'taxi', 公共汽车: 'bus', 地铁: 'metro', 船: 'boat', 车站: 'station', 地图: 'map' },
  kitchen: { 面条: 'noodles', 包子: 'bun', 牛奶: 'milk', 香蕉: 'banana' },
  campus: { 学习: 'study', 老师: 'teacher', 黑板: 'board', 教室: 'classroomdesk', 学生: 'student', 融会贯通: 'mastery' },
  nature: { 温暖: 'warm', 山水: 'mountains', 花园: 'garden', 月亮: 'moon', 雨: 'rain', 雪: 'snow' },
  relatives: { 家庭: 'family', 朋友: 'friends', 爸爸: 'dad', 妈妈: 'mom', 弟弟: 'boy', 妹妹: 'girl', 爷爷: 'grandpa', 奶奶: 'granny', 哥哥: 'brother', 姐姐: 'sister' },
  jobs: { 医生: 'doctor', 护士: 'nurse', 厨师: 'cook', 司机: 'pilot', 警察: 'police', 农民: 'farmer', 记者: 'journalist', 画家: 'artist', 服务员: 'waiter', 歌手: 'singer' },
  furniture: { 冰箱: 'fridge', 空调: 'ac', 洗衣机: 'washer', 床: 'bed', 门: 'door', 窗户: 'window', 沙发: 'sofa' },
  animals: { 熊猫: 'panda', 龙: 'dragon', 狗: 'dog', 猫: 'cat', 鸟: 'bird', 兔子: 'rabbit', 大象: 'elephant', 马: 'horse', 鱼: 'fish', 羊: 'sheep' },
  play: { 跑步: 'run', 游泳: 'swim', 看书: 'read', 睡觉: 'sleep', 吃饭: 'eat', 喝水: 'drink', 跳舞: 'dance', 唱歌: 'sing', 写字: 'write', 打篮球: 'hoops' },
  belongings: { 雨伞: 'umbrella', 手表: 'watch', 眼镜: 'glasses', 钥匙: 'key', 帽子: 'hat', 鞋: 'shoes' },
  fruit: { 西瓜: 'watermelon', 葡萄: 'grapes', 梨: 'pear', 橙子: 'orange', 草莓: 'strawberry', 芒果: 'mango', 桃子: 'peach', 柠檬: 'lemon', 樱桃: 'cherry', 菠萝: 'pineapple' },
};

export type WordPack = keyof typeof wordPacks;
const models = new Map<string, { file: WordPack; model: string }>();
for (const file of Object.keys(wordPacks) as WordPack[]) {
  for (const [word, model] of Object.entries(wordPacks[file])) models.set(word, { file, model });
}

export const objects = PICTURE_WORDS.flatMap(card => {
  const info = models.get(card.word);
  return info ? [{ ...card, ...info }] : [];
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
