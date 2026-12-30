// Each scene has a non-visual path through the same vocabulary as its meshes.
const words = {
  hello: ['你好！', 'Nǐ hǎo!', 'Xin chào!'],
  sheep: ['羊', 'yáng', 'con cừu'],
  bag: ['书包', 'shūbāo', 'cặp sách'],
  tram: ['电车', 'diànchē', 'tàu điện'],
  kite: ['风筝', 'fēngzheng', 'con diều'],
  lantern: ['灯笼', 'dēnglong', 'đèn lồng'],
  tree: ['树', 'shù', 'cây'],
  flower: ['花', 'huā', 'hoa'],
  cloud: ['云', 'yún', 'mây'],
  grass: ['草地', 'cǎodì', 'bãi cỏ'],
  welcome: ['欢迎！', 'Huānyíng!', 'Hoan nghênh!'],
  cheer: ['加油！', 'Jiāyóu!', 'Cố lên!'],
  room: ['教室', 'jiàoshì', 'phòng học'],
  board: ['黑板', 'hēibǎn', 'bảng đen'],
  book: ['书', 'shū', 'sách'],
  pencil: ['铅笔', 'qiānbǐ', 'bút chì'],
  desk: ['课桌', 'kèzhuō', 'bàn học'],
  mug: ['杯子', 'bēizi', 'cái cốc'],
  window: ['窗户', 'chuānghu', 'cửa sổ'],
  friend: ['朋友', 'péngyou', 'bạn bè'],
  clock: ['钟', 'zhōng', 'đồng hồ'],
  plant: ['植物', 'zhíwù', 'thực vật'],
  noodles: ['面条', 'miàntiáo', 'mì sợi'],
  water: ['水', 'shuǐ', 'nước'],
  passport: ['护照', 'hùzhào', 'hộ chiếu'],
  suitcase: ['箱子', 'xiāngzi', 'vali'],
  plane: ['飞机', 'fēijī', 'máy bay'],
  apple: ['苹果', 'píngguǒ', 'táo'],
  basket: ['篮子', 'lánzi', 'giỏ hàng'],
  egg: ['鸡蛋', 'jīdàn', 'trứng gà'],
  classmate: ['同学', 'tóngxué', 'bạn cùng lớp'],
} as const;

export type SceneWord = keyof typeof words;
export const sceneWords = {
  welcome: ['hello', 'sheep', 'bag', 'tram', 'kite', 'lantern', 'tree', 'flower', 'cloud', 'grass', 'welcome', 'cheer'],
  classroom: ['room', 'board', 'book', 'pencil', 'desk', 'mug', 'window', 'clock', 'plant', 'lantern', 'classmate', 'friend'],
} satisfies Record<string, SceneWord[]>;

export function sceneWord(key: SceneWord) {
  const [hanzi, pinyin, meaning] = words[key];
  return { hanzi, pinyin, meaning };
}
