import type { SceneWord } from '../toys/sceneWords';

export type Place = 'restaurant' | 'airport' | 'market' | 'school';
export type Phrase = [hanzi: string, pinyin: string, meaning: string];
type Turn = { question: Phrase; response: Phrase };
type Scene = {
  id: Place; name: string; actor: 'waiter' | 'pilot' | 'farmer' | 'teacher';
  words: SceneWord[]; turns: Turn[];
};

// Display dictionary tones. Full phrases preserve neutral tones and connected speech.
export const dialogueScenes: Scene[] = [
  {
    id: 'restaurant', name: 'Gọi món ở nhà hàng', actor: 'waiter', words: ['noodles','water','lantern'],
    turns: [
      { question: ['您想吃什么？', 'Nín xiǎng chī shénme?', 'Quý khách muốn ăn gì ạ?'],
        response: ['我想吃面条。', 'Wǒ xiǎng chī miàntiáo.', 'Tôi muốn ăn mì.'] },
      { question: ['你想喝什么？', 'Nǐ xiǎng hē shénme?', 'Bạn muốn uống gì?'],
        response: ['我想喝一杯水。', 'Wǒ xiǎng hē yì bēi shuǐ.', 'Tôi muốn uống một cốc nước.'] },
    ],
  },
  {
    id: 'airport', name: 'Làm thủ tục ở sân bay', actor: 'pilot', words: ['passport','suitcase','plane'],
    turns: [
      { question: ['请出示您的护照。', 'Qǐng chūshì nín de hùzhào.', 'Xin cho xem hộ chiếu của quý khách.'],
        response: ['这是我的护照。', 'Zhè shì wǒ de hùzhào.', 'Đây là hộ chiếu của tôi.'] },
      { question: ['有行李要托运吗？', 'Yǒu xíngli yào tuōyùn ma?', 'Có hành lý cần ký gửi không?'],
        response: ['有，一个箱子。', 'Yǒu, yí ge xiāngzi.', 'Có, một chiếc vali.'] },
    ],
  },
  {
    id: 'market', name: 'Mua đồ ở siêu thị', actor: 'farmer', words: ['apple','egg','basket'],
    turns: [
      { question: ['你想买什么？', 'Nǐ xiǎng mǎi shénme?', 'Bạn muốn mua gì?'],
        response: ['我想买苹果。', 'Wǒ xiǎng mǎi píngguǒ.', 'Tôi muốn mua táo.'] },
      { question: ['你要几个？', 'Nǐ yào jǐ ge?', 'Bạn muốn lấy mấy quả?'],
        response: ['我要三个。', 'Wǒ yào sān ge.', 'Tôi lấy ba quả.'] },
    ],
  },
  {
    id: 'school', name: 'Làm quen ở trường', actor: 'teacher', words: ['book','board','clock'],
    turns: [
      { question: ['你在哪个班？', 'Nǐ zài nǎ ge bān?', 'Bạn ở lớp nào?'],
        response: ['我在三班。', 'Wǒ zài sān bān.', 'Mình ở lớp 3.'] },
      { question: ['谁是你的老师？', 'Shéi shì nǐ de lǎoshī?', 'Ai là giáo viên của bạn?'],
        response: ['王老师。', 'Wáng lǎoshī.', 'Giáo viên họ Vương.'] },
    ],
  },
];
