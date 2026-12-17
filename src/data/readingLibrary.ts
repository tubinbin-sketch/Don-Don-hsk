import type { LiteratureWorkEntry } from '../utils/hskContentEngine';
import { EXTRA_LITERATURE_WORKS } from './literatureLibrary';
import { EVERYDAY_PASSAGES } from './readingEveryday';
/**
 * Kho bài đọc Shadowing, phân tầng theo năng lực HSK.
 *
 *  - Sơ cấp (HSK 1–2): hội thoại đời sống, câu ngắn, đọc chậm.
 *  - Trung cấp (HSK 3–4): đoạn văn văn hóa, tin tức đời sống.
 *  - Cao cấp & Văn thơ (HSK 5–6): Thơ Đường, Tống từ, thành ngữ và văn xuôi.
 *
 * Thơ Đường và Tống từ là tác phẩm cổ đã thuộc phạm vi công cộng; phần dịch
 * nghĩa và giải nghĩa ý thơ ở đây là bản dịch xuôi do nhóm 汉萌羊 HSK tự viết
 * để người học hiểu nghĩa từng câu, không lấy theo bản dịch thơ của dịch giả
 * nào. Truyện thành ngữ và đoạn văn xuôi cũng do nhóm tự viết lại.
 */

export type ReadingTier = 'so-cap' | 'trung-cap' | 'cao-cap';

export type ReadingGenre =
  | 'hoi-thoai'
  | 'doan-van'
  | 'tho-duong'
  | 'tong-tu'
  | 'thanh-ngu'
  | 'van-xuoi'
  | 'truyen-ngan';

export interface ReadingLine {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface ReadingPassage {
  id: string;
  title: string;
  /** Tên tiếng Việt hoặc nghĩa của tên bài. */
  titleVi: string;
  author?: string;
  tier: ReadingTier;
  genre: ReadingGenre;
  /** Cấp HSK mà bài này phù hợp (1–6). */
  levels: number[];
  lines: ReadingLine[];
  /** Giải nghĩa ý thơ / bối cảnh / điều cần chú ý khi đọc. */
  note: string;
}

export const TIER_LABELS: Record<ReadingTier, { label: string; hint: string }> = {
  'so-cap': { label: 'Sơ cấp', hint: 'HSK 1–2 · hội thoại ngắn, đọc chậm' },
  'trung-cap': { label: 'Trung cấp', hint: 'HSK 3–4 · đoạn văn, tin tức đời sống' },
  'cao-cap': { label: 'Cao cấp & Văn thơ', hint: 'HSK 5–6 · văn xuôi, thơ Đường, Tống từ, thành ngữ' },
};

export const GENRE_LABELS: Record<ReadingGenre, string> = {
  'hoi-thoai': 'Hội thoại',
  'doan-van': 'Đoạn văn',
  'tho-duong': 'Thơ Đường',
  'tong-tu': 'Tống từ',
  'thanh-ngu': 'Thành ngữ',
  'van-xuoi': 'Văn xuôi',
  'truyen-ngan': 'Truyện ngắn',
};

export const READING_PASSAGES: ReadingPassage[] = [
  /* ------------------------------------------------------- Truyện ngắn */
  {
    id: 'truyen-xiao-mao-mai-yu',
    title: '小猫买鱼',
    titleVi: 'Mèo con đi mua cá',
    tier: 'so-cap',
    genre: 'truyen-ngan',
    levels: [1, 2],
    note: 'Truyện ngắn HSK 1–2. Chú ý cấu trúc 想 + động từ (muốn làm gì) và 太…了 (quá…).',
    lines: [
      { hanzi: '小猫很饿，它想吃鱼。', pinyin: 'Xiǎo māo hěn è, tā xiǎng chī yú.', meaning: 'Mèo con rất đói, nó muốn ăn cá.' },
      { hanzi: '它去商店买鱼。', pinyin: 'Tā qù shāngdiàn mǎi yú.', meaning: 'Nó đến cửa hàng mua cá.' },
      { hanzi: '“一条鱼多少钱？”', pinyin: '“Yì tiáo yú duōshao qián?”', meaning: '“Một con cá bao nhiêu tiền?”' },
      { hanzi: '“十块钱。”', pinyin: '“Shí kuài qián.”', meaning: '“Mười tệ.”' },
      { hanzi: '小猫只有五块钱。', pinyin: 'Xiǎo māo zhǐ yǒu wǔ kuài qián.', meaning: 'Mèo con chỉ có năm tệ.' },
      { hanzi: '老板笑了：“没关系，今天你买一条，我送你一条小的！”', pinyin: 'Lǎobǎn xiào le: “Méi guānxi, jīntiān nǐ mǎi yì tiáo, wǒ sòng nǐ yì tiáo xiǎo de!”', meaning: 'Ông chủ cười: “Không sao, hôm nay con mua một con, ta tặng thêm một con nhỏ!”' },
      { hanzi: '小猫太高兴了。', pinyin: 'Xiǎo māo tài gāoxìng le.', meaning: 'Mèo con vui quá.' },
    ],
  },
  {
    id: 'truyen-mi-lu',
    title: '迷路',
    titleVi: 'Lạc đường',
    tier: 'trung-cap',
    genre: 'truyen-ngan',
    levels: [3, 4],
    note: 'Truyện ngắn HSK 3–4. Ôn cách hỏi đường: 怎么走, 往…拐, 一直走.',
    lines: [
      { hanzi: '第一次来北京的时候，我在胡同里迷路了。', pinyin: 'Dì-yī cì lái Běijīng de shíhou, wǒ zài hútòng lǐ mílù le.', meaning: 'Lần đầu đến Bắc Kinh, tôi bị lạc trong ngõ.' },
      { hanzi: '手机没电了，我只好问路。', pinyin: 'Shǒujī méi diàn le, wǒ zhǐhǎo wèn lù.', meaning: 'Điện thoại hết pin, tôi đành phải hỏi đường.' },
      { hanzi: '一位老奶奶告诉我：“一直往前走，到红绿灯往左拐。”', pinyin: 'Yí wèi lǎo nǎinai gàosu wǒ: “Yìzhí wǎng qián zǒu, dào hónglǜdēng wǎng zuǒ guǎi.”', meaning: 'Một bà cụ bảo tôi: “Cứ đi thẳng, đến đèn giao thông thì rẽ trái.”' },
      { hanzi: '她怕我听不懂，干脆陪我走了一段路。', pinyin: 'Tā pà wǒ tīng bu dǒng, gāncuì péi wǒ zǒu le yí duàn lù.', meaning: 'Bà sợ tôi nghe không hiểu nên dứt khoát đi cùng tôi một đoạn.' },
      { hanzi: '虽然迷路了，但是我认识了一位热情的北京人。', pinyin: 'Suīrán mílù le, dànshì wǒ rènshi le yí wèi rèqíng de Běijīng rén.', meaning: 'Tuy bị lạc, nhưng tôi quen được một người Bắc Kinh nhiệt tình.' },
    ],
  },
  /* ---------------------------------------------------------------- Sơ cấp */
  {
    id: 'hoi-thoai-lam-quen',
    title: '认识新朋友',
    titleVi: 'Làm quen bạn mới',
    tier: 'so-cap',
    genre: 'hoi-thoai',
    levels: [1],
    note: 'Bốn câu chào hỏi cơ bản nhất. Chú ý thanh 3 liền nhau trong “你好” đọc thành thanh 2 + thanh 3.',
    lines: [
      {
        hanzi: '你好！我叫小兰，你叫什么名字？',
        pinyin: 'Nǐ hǎo! Wǒ jiào Xiǎo Lán, nǐ jiào shénme míngzi?',
        meaning: 'Xin chào! Tôi tên là Tiểu Lan, bạn tên gì?',
      },
      {
        hanzi: '我叫明明，很高兴认识你。',
        pinyin: 'Wǒ jiào Míngming, hěn gāoxìng rènshi nǐ.',
        meaning: 'Tôi tên Minh Minh, rất vui được biết bạn.',
      },
      { hanzi: '你是哪国人？', pinyin: 'Nǐ shì nǎ guó rén?', meaning: 'Bạn là người nước nào?' },
      {
        hanzi: '我是越南人，现在在北京学汉语。',
        pinyin: 'Wǒ shì Yuènán rén, xiànzài zài Běijīng xué Hànyǔ.',
        meaning: 'Tôi là người Việt Nam, hiện đang học tiếng Trung ở Bắc Kinh.',
      },
    ],
  },
  {
    id: 'hoi-thoai-mua-trai-cay',
    title: '买水果',
    titleVi: 'Mua trái cây',
    tier: 'so-cap',
    genre: 'hoi-thoai',
    levels: [1, 2],
    note: 'Mẫu câu hỏi giá và trả giá. “多少钱” đọc liền, “少” ở đây là thanh nhẹ.',
    lines: [
      {
        hanzi: '请问，这个苹果多少钱一斤？',
        pinyin: 'Qǐngwèn, zhège píngguǒ duōshao qián yì jīn?',
        meaning: 'Xin hỏi, táo này bao nhiêu tiền một cân?',
      },
      { hanzi: '五块钱一斤，很甜。', pinyin: 'Wǔ kuài qián yì jīn, hěn tián.', meaning: 'Năm đồng một cân, ngọt lắm.' },
      { hanzi: '我要两斤，谢谢。', pinyin: 'Wǒ yào liǎng jīn, xièxie.', meaning: 'Tôi lấy hai cân, cảm ơn.' },
      { hanzi: '一共十块，给你。', pinyin: 'Yígòng shí kuài, gěi nǐ.', meaning: 'Tổng cộng mười đồng, đây ạ.' },
    ],
  },
  {
    id: 'hoi-thoai-goi-mon',
    title: '在饭馆点菜',
    titleVi: 'Gọi món ở quán ăn',
    tier: 'so-cap',
    genre: 'hoi-thoai',
    levels: [2],
    note: 'Câu dùng ngay khi đi ăn. “马上来” là mẫu nói quen dùng, nghĩa “ra ngay đây”.',
    lines: [
      {
        hanzi: '服务员，我们想点菜。',
        pinyin: 'Fúwùyuán, wǒmen xiǎng diǎn cài.',
        meaning: 'Bạn phục vụ ơi, chúng tôi muốn gọi món.',
      },
      {
        hanzi: '好的，你们要喝什么？',
        pinyin: 'Hǎo de, nǐmen yào hē shénme?',
        meaning: 'Vâng, các bạn muốn uống gì?',
      },
      {
        hanzi: '两杯茶，再要一个鸡蛋汤。',
        pinyin: 'Liǎng bēi chá, zài yào yí gè jīdàn tāng.',
        meaning: 'Hai cốc trà, thêm một bát canh trứng.',
      },
      { hanzi: '请稍等，菜马上来。', pinyin: 'Qǐng shāo děng, cài mǎshàng lái.', meaning: 'Xin đợi một chút, món ra ngay.' },
    ],
  },

  /* ------------------------------------------------------------- Trung cấp */
  {
    id: 'doan-van-tet-nguyen-dan',
    title: '春节',
    titleVi: 'Tết Nguyên đán',
    tier: 'trung-cap',
    genre: 'doan-van',
    levels: [3],
    note: 'Đoạn giới thiệu phong tục Tết. Đọc chú ý ngắt sau mỗi vế để câu dài không bị hụt hơi.',
    lines: [
      {
        hanzi: '春节是中国最重要的节日。',
        pinyin: 'Chūnjié shì Zhōngguó zuì zhòngyào de jiérì.',
        meaning: 'Tết Nguyên đán là ngày lễ quan trọng nhất của Trung Quốc.',
      },
      {
        hanzi: '节前，家家户户都要打扫房子、买年货。',
        pinyin: 'Jié qián, jiājiā hùhù dōu yào dǎsǎo fángzi, mǎi niánhuò.',
        meaning: 'Trước Tết, nhà nào cũng dọn dẹp nhà cửa và mua sắm đồ Tết.',
      },
      {
        hanzi: '除夕晚上，全家人一起吃团圆饭。',
        pinyin: 'Chúxī wǎnshang, quán jiā rén yìqǐ chī tuányuánfàn.',
        meaning: 'Tối giao thừa, cả nhà cùng ăn bữa cơm đoàn viên.',
      },
      {
        hanzi: '孩子们最喜欢收到红包和放烟花。',
        pinyin: 'Háizimen zuì xǐhuan shōudào hóngbāo hé fàng yānhuā.',
        meaning: 'Trẻ con thích nhất là được nhận bao đỏ và đốt pháo hoa.',
      },
      {
        hanzi: '大年初一，人们互相拜年，说吉祥话。',
        pinyin: 'Dànián chūyī, rénmen hùxiāng bàinián, shuō jíxiáng huà.',
        meaning: 'Sáng mùng một, người ta chúc Tết nhau và nói những lời tốt lành.',
      },
    ],
  },
  {
    id: 'doan-van-di-xe-dap',
    title: '骑车上班的人多了',
    titleVi: 'Ngày càng nhiều người đạp xe đi làm',
    tier: 'trung-cap',
    genre: 'doan-van',
    levels: [4],
    note: 'Giọng tin tức đời sống. Chú ý cặp liên từ “一方面… 另一方面…”.',
    lines: [
      {
        hanzi: '最近几年，越来越多的人开始骑自行车上班。',
        pinyin: 'Zuìjìn jǐ nián, yuè lái yuè duō de rén kāishǐ qí zìxíngchē shàngbān.',
        meaning: 'Mấy năm gần đây, ngày càng nhiều người bắt đầu đạp xe đi làm.',
      },
      {
        hanzi: '一方面可以锻炼身体，另一方面也更环保。',
        pinyin: 'Yì fāngmiàn kěyǐ duànliàn shēntǐ, lìng yì fāngmiàn yě gèng huánbǎo.',
        meaning: 'Một mặt có thể rèn luyện sức khỏe, mặt khác cũng thân thiện với môi trường hơn.',
      },
      {
        hanzi: '不少城市增加了自行车道和公共自行车。',
        pinyin: 'Bùshǎo chéngshì zēngjiā le zìxíngchēdào hé gōnggòng zìxíngchē.',
        meaning: 'Không ít thành phố đã làm thêm đường dành cho xe đạp và xe đạp công cộng.',
      },
      {
        hanzi: '专家建议，骑车时一定要注意安全。',
        pinyin: 'Zhuānjiā jiànyì, qí chē shí yídìng yào zhùyì ānquán.',
        meaning: 'Chuyên gia khuyên khi đạp xe nhất định phải chú ý an toàn.',
      },
    ],
  },

  /* --------------------------------------------------- Cao cấp & Văn thơ */
  {
    id: 'tho-tinh-da-tu',
    title: '静夜思',
    titleVi: 'Cảm nghĩ trong đêm thanh tĩnh',
    author: '李白 (Lý Bạch, 701–762)',
    tier: 'cao-cap',
    genre: 'tho-duong',
    levels: [5],
    note: 'Bốn câu nổi tiếng nhất của thơ Đường. Nhà thơ ở xa quê, thấy ánh trăng sáng trên sàn tưởng là sương, ngẩng đầu nhìn trăng rồi cúi đầu nhớ quê. Đọc chậm, ngắt sau mỗi năm chữ, câu cuối hạ giọng.',
    lines: [
      { hanzi: '床前明月光，', pinyin: 'Chuáng qián míng yuè guāng,', meaning: 'Trước giường ánh trăng sáng,' },
      { hanzi: '疑是地上霜。', pinyin: 'yí shì dì shàng shuāng.', meaning: 'tưởng như sương trên mặt đất.' },
      { hanzi: '举头望明月，', pinyin: 'Jǔ tóu wàng míng yuè,', meaning: 'Ngẩng đầu ngắm vầng trăng sáng,' },
      { hanzi: '低头思故乡。', pinyin: 'dī tóu sī gù xiāng.', meaning: 'cúi đầu nhớ quê nhà.' },
    ],
  },
  {
    id: 'tho-xuan-hieu',
    title: '春晓',
    titleVi: 'Buổi sớm mùa xuân',
    author: '孟浩然 (Mạnh Hạo Nhiên, 689–740)',
    tier: 'cao-cap',
    genre: 'tho-duong',
    levels: [5],
    note: 'Ngủ say trong đêm xuân, tỉnh ra đã sáng, khắp nơi tiếng chim. Nhớ đêm qua có mưa gió, mới tự hỏi hoa đã rụng bao nhiêu. Giọng nhẹ, như đang còn ngái ngủ.',
    lines: [
      { hanzi: '春眠不觉晓，', pinyin: 'Chūn mián bù jué xiǎo,', meaning: 'Giấc xuân say không biết trời đã sáng,' },
      { hanzi: '处处闻啼鸟。', pinyin: 'chù chù wén tí niǎo.', meaning: 'khắp nơi nghe tiếng chim ca.' },
      { hanzi: '夜来风雨声，', pinyin: 'Yè lái fēng yǔ shēng,', meaning: 'Đêm qua có tiếng mưa gió,' },
      { hanzi: '花落知多少。', pinyin: 'huā luò zhī duō shǎo.', meaning: 'biết hoa đã rụng bao nhiêu.' },
    ],
  },
  {
    id: 'tho-dang-quan-tuoc-lau',
    title: '登鹳雀楼',
    titleVi: 'Lên lầu Quán Tước',
    author: '王之涣 (Vương Chi Hoán, 688–742)',
    tier: 'cao-cap',
    genre: 'tho-duong',
    levels: [5],
    note: 'Mặt trời lặn sau núi, Hoàng Hà chảy ra biển. Muốn nhìn xa ngàn dặm thì phải lên thêm một tầng lầu — hai câu sau thành câu nói quen dùng để khuyên người cố gắng thêm.',
    lines: [
      { hanzi: '白日依山尽，', pinyin: 'Bái rì yī shān jìn,', meaning: 'Mặt trời trắng tắt dần sau núi,' },
      { hanzi: '黄河入海流。', pinyin: 'huáng hé rù hǎi liú.', meaning: 'sông Hoàng Hà chảy vào biển.' },
      { hanzi: '欲穷千里目，', pinyin: 'Yù qióng qiān lǐ mù,', meaning: 'Muốn nhìn hết ngàn dặm,' },
      { hanzi: '更上一层楼。', pinyin: 'gèng shàng yī céng lóu.', meaning: 'hãy lên thêm một tầng lầu.' },
    ],
  },
  {
    id: 'tho-man-nong',
    title: '悯农',
    titleVi: 'Thương người làm ruộng',
    author: '李绅 (Lý Thân, 772–846)',
    tier: 'cao-cap',
    genre: 'tho-duong',
    levels: [5],
    note: 'Giữa trưa nắng, người nông dân cuốc lúa, mồ hôi nhỏ xuống đất. Bài thơ nhắc người ăn cơm hãy nhớ từng hạt gạo đều là công khổ.',
    lines: [
      { hanzi: '锄禾日当午，', pinyin: 'Chú hé rì dāng wǔ,', meaning: 'Cuốc lúa giữa trưa nắng,' },
      { hanzi: '汗滴禾下土。', pinyin: 'hàn dī hé xià tǔ.', meaning: 'mồ hôi nhỏ xuống đất dưới gốc lúa.' },
      { hanzi: '谁知盘中餐，', pinyin: 'Shuí zhī pán zhōng cān,', meaning: 'Ai biết bữa cơm trong mâm,' },
      { hanzi: '粒粒皆辛苦。', pinyin: 'lì lì jiē xīn kǔ.', meaning: 'từng hạt đều là khổ nhọc.' },
    ],
  },
  {
    id: 'tho-tuyet-cu-do-phu',
    title: '绝句',
    titleVi: 'Tuyệt cú (Hai con hoàng anh)',
    author: '杜甫 (Đỗ Phủ, 712–770)',
    tier: 'cao-cap',
    genre: 'tho-duong',
    levels: [6],
    note: 'Bốn câu tả cảnh mùa xuân nhìn từ cửa nhà: chim hoàng anh trên liễu, đàn bạch lộ bay lên trời, tuyết núi Tây Lĩnh ngoài cửa sổ, thuyền Đông Ngô đậu trước cửa. Chú ý 一行 ở đây đọc “yì háng” (một hàng).',
    lines: [
      {
        hanzi: '两个黄鹂鸣翠柳，',
        pinyin: 'Liǎng gè huáng lí míng cuì liǔ,',
        meaning: 'Hai con hoàng anh ca trên cành liễu biếc,',
      },
      {
        hanzi: '一行白鹭上青天。',
        pinyin: 'yì háng bái lù shàng qīng tiān.',
        meaning: 'một hàng bạch lộ bay lên trời xanh.',
      },
      {
        hanzi: '窗含西岭千秋雪，',
        pinyin: 'Chuāng hán xī lǐng qiān qiū xuě,',
        meaning: 'Cửa sổ ôm tuyết ngàn năm của núi Tây Lĩnh,',
      },
      {
        hanzi: '门泊东吴万里船。',
        pinyin: 'mén bó dōng wú wàn lǐ chuán.',
        meaning: 'trước cửa đậu thuyền Đông Ngô vượt vạn dặm.',
      },
    ],
  },
  {
    id: 'tu-bo-toan-tu-truong-giang',
    title: '卜算子·我住长江头',
    titleVi: 'Bốc toán tử — Ta ở đầu Trường Giang',
    author: '李之仪 (Lý Chi Nghi, 1038–1117)',
    tier: 'cao-cap',
    genre: 'tong-tu',
    levels: [6],
    note: 'Tống từ nói chuyện xa cách: hai người ở hai đầu một dòng sông, ngày ngày nhớ mà không gặp, nhưng vẫn cùng uống nước một dòng. Đọc đều, hơi kéo dài cuối câu như hát.',
    lines: [
      { hanzi: '我住长江头，', pinyin: 'Wǒ zhù Cháng Jiāng tóu,', meaning: 'Ta ở đầu Trường Giang,' },
      { hanzi: '君住长江尾。', pinyin: 'jūn zhù Cháng Jiāng wěi.', meaning: 'chàng ở cuối Trường Giang.' },
      {
        hanzi: '日日思君不见君，',
        pinyin: 'Rì rì sī jūn bù jiàn jūn,',
        meaning: 'Ngày ngày nhớ chàng mà chẳng thấy chàng,',
      },
      { hanzi: '共饮长江水。', pinyin: 'gòng yǐn Cháng Jiāng shuǐ.', meaning: 'cùng uống nước Trường Giang.' },
    ],
  },
  {
    id: 'tu-thuy-dieu-ca-dau',
    title: '水调歌头（节选）',
    titleVi: 'Thủy điệu ca đầu (trích)',
    author: '苏轼 (Tô Thức, 1037–1101)',
    tier: 'cao-cap',
    genre: 'tong-tu',
    levels: [6],
    note: 'Đoạn kết bài từ Trung thu nổi tiếng nhất: người có buồn vui tan hợp như trăng có khuyết có tròn; chỉ mong người bình an lâu dài, dù xa ngàn dặm vẫn cùng ngắm một vầng trăng.',
    lines: [
      { hanzi: '人有悲欢离合，', pinyin: 'Rén yǒu bēi huān lí hé,', meaning: 'Người có buồn vui, chia ly và gặp lại,' },
      { hanzi: '月有阴晴圆缺。', pinyin: 'yuè yǒu yīn qíng yuán quē.', meaning: 'trăng có mờ sáng, tròn khuyết.' },
      { hanzi: '但愿人长久，', pinyin: 'Dàn yuàn rén cháng jiǔ,', meaning: 'Chỉ mong người được dài lâu,' },
      { hanzi: '千里共婵娟。', pinyin: 'qiān lǐ gòng chán juān.', meaning: 'ngàn dặm cùng chung vầng trăng đẹp.' },
    ],
  },
  {
    id: 'thanh-ngu-thu-chu-dai-tu',
    title: '守株待兔',
    titleVi: 'Giữ gốc cây đợi thỏ',
    tier: 'cao-cap',
    genre: 'thanh-ngu',
    levels: [5],
    note: 'Thành ngữ chê người gặp may một lần rồi cứ ngồi đợi may mắn lặp lại, không chịu làm. Bản kể lại ngắn để luyện đọc.',
    lines: [
      {
        hanzi: '古时候，有个农民在田里干活。',
        pinyin: 'Gǔ shíhou, yǒu gè nóngmín zài tián lǐ gàn huó.',
        meaning: 'Thời xưa, có một người nông dân đang làm việc trong ruộng.',
      },
      {
        hanzi: '一只兔子撞到树桩上，死了。',
        pinyin: 'Yì zhī tùzi zhuàng dào shùzhuāng shàng, sǐ le.',
        meaning: 'Một con thỏ đâm vào gốc cây rồi chết.',
      },
      {
        hanzi: '他白白得到一只兔子，非常高兴。',
        pinyin: 'Tā báibái dédào yì zhī tùzi, fēicháng gāoxìng.',
        meaning: 'Anh ta tự dưng được một con thỏ, vui lắm.',
      },
      {
        hanzi: '从那天起，他天天守着树桩等兔子。',
        pinyin: 'Cóng nà tiān qǐ, tā tiāntiān shǒu zhe shùzhuāng děng tùzi.',
        meaning: 'Từ hôm đó, ngày nào anh ta cũng ngồi canh gốc cây đợi thỏ.',
      },
      {
        hanzi: '结果田里的庄稼荒了，兔子也没再来。',
        pinyin: 'Jiéguǒ tián lǐ de zhuāngjia huāng le, tùzi yě méi zài lái.',
        meaning: 'Kết quả là lúa trong ruộng bỏ hoang, mà thỏ cũng chẳng đến nữa.',
      },
    ],
  },
  {
    id: 'thanh-ngu-khac-chu-cau-kiem',
    title: '刻舟求剑',
    titleVi: 'Khắc thuyền tìm kiếm',
    tier: 'cao-cap',
    genre: 'thanh-ngu',
    levels: [5, 6],
    note: 'Thành ngữ chê cách làm cứng nhắc, không tính đến việc hoàn cảnh đã thay đổi.',
    lines: [
      {
        hanzi: '一个人坐船过江，剑掉进了水里。',
        pinyin: 'Yí gè rén zuò chuán guò jiāng, jiàn diào jìn le shuǐ lǐ.',
        meaning: 'Một người đi thuyền qua sông, thanh kiếm rơi xuống nước.',
      },
      {
        hanzi: '他不着急，只在船边刻了一个记号。',
        pinyin: 'Tā bù zháojí, zhǐ zài chuán biān kè le yí gè jìhào.',
        meaning: 'Anh ta không vội, chỉ khắc một dấu lên mạn thuyền.',
      },
      {
        hanzi: '他说：等船到岸，我从这里下去找。',
        pinyin: 'Tā shuō: děng chuán dào àn, wǒ cóng zhèlǐ xià qù zhǎo.',
        meaning: 'Anh ta nói: đợi thuyền tới bờ, tôi theo chỗ này xuống tìm.',
      },
      {
        hanzi: '可是船一直在走，剑还留在原来的地方。',
        pinyin: 'Kěshì chuán yìzhí zài zǒu, jiàn hái liú zài yuánlái de dìfang.',
        meaning: 'Nhưng thuyền vẫn đi, thanh kiếm còn ở chỗ cũ.',
      },
      {
        hanzi: '做事不看变化，就像刻舟求剑一样。',
        pinyin: 'Zuò shì bù kàn biànhuà, jiù xiàng kè zhōu qiú jiàn yíyàng.',
        meaning: 'Làm việc mà không nhìn thay đổi thì giống như khắc thuyền tìm kiếm.',
      },
    ],
  },
  {
    id: 'van-xuoi-sang-mua-thu',
    title: '秋天的早晨',
    titleVi: 'Buổi sớm mùa thu',
    tier: 'cao-cap',
    genre: 'van-xuoi',
    levels: [6],
    note: 'Đoạn văn xuôi nhẹ do nhóm 汉萌羊 HSK viết, dùng để luyện ngắt câu dài và giữ hơi đều.',
    lines: [
      {
        hanzi: '秋天的早晨，窗外的树叶慢慢变黄了。',
        pinyin: 'Qiūtiān de zǎochen, chuāng wài de shùyè mànmàn biàn huáng le.',
        meaning: 'Buổi sớm mùa thu, lá cây ngoài cửa sổ dần vàng đi.',
      },
      {
        hanzi: '我端着一杯热茶，看雨点打在玻璃上。',
        pinyin: 'Wǒ duān zhe yì bēi rè chá, kàn yǔdiǎn dǎ zài bōli shàng.',
        meaning: 'Tôi bưng một cốc trà nóng, nhìn hạt mưa đập vào tấm kính.',
      },
      {
        hanzi: '城市的声音像被雨水洗过，又轻又远。',
        pinyin: 'Chéngshì de shēngyīn xiàng bèi yǔshuǐ xǐ guò, yòu qīng yòu yuǎn.',
        meaning: 'Âm thanh thành phố như được nước mưa gội qua, vừa nhẹ vừa xa.',
      },
      {
        hanzi: '那一刻我忽然明白，安静也是一种收获。',
        pinyin: 'Nà yí kè wǒ hūrán míngbai, ānjìng yě shì yì zhǒng shōuhuò.',
        meaning: 'Khoảnh khắc đó tôi chợt hiểu, yên tĩnh cũng là một thu hoạch.',
      },
    ],
  },
];

export function passagesForTier(tier: ReadingTier): ReadingPassage[] {
  return READING_PASSAGES.filter((passage) => passage.tier === tier);
}

export function tierForLevel(level: number): ReadingTier {
  if (level <= 2) return 'so-cap';
  if (level <= 4) return 'trung-cap';
  return 'cao-cap';
}

const LITERATURE_GENRE: Record<LiteratureWorkEntry['kind'], ReadingGenre> = {
  poem: 'tho-duong',
  idiom: 'thanh-ngu',
  essay: 'van-xuoi',
};

/** Works from the Văn học library that are not passages here yet, so Shadowing can read them aloud. */
const ALREADY_IN_READING = new Set(['lit-deng-guan-que-lou', 'lit-min-nong', 'lit-shou-zhu-dai-tu']);
READING_PASSAGES.push(
  ...EXTRA_LITERATURE_WORKS.filter((work) => !ALREADY_IN_READING.has(work.id)).map(
    (work): ReadingPassage => ({
      id: work.id,
      title: work.titleHanzi,
      titleVi: work.titleVi,
      author: work.author,
      tier: work.hskLevel <= 2 ? 'so-cap' : work.hskLevel <= 4 ? 'trung-cap' : 'cao-cap',
      genre: LITERATURE_GENRE[work.kind],
      levels: [work.hskLevel],
      lines: work.lines.map((line) => ({ hanzi: line.hanzi, pinyin: line.pinyin, meaning: line.vi })),
      note: work.culturalNoteVi,
    })
  ),
  ...EVERYDAY_PASSAGES,
);

export function passagesForLevel(level: number): ReadingPassage[] {
  return READING_PASSAGES.filter((passage) => passage.levels.includes(level));
}
