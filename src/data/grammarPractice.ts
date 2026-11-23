import {
  HSK_GRAMMAR_LIBRARY,
  type GrammarCategory,
  type GrammarExample,
  type GrammarMistakeNote,
  type GrammarPoint,
} from './grammarLibrary';

/**
 * Practice for the Ngữ pháp page: exercises and notes for the points in
 * HSK_GRAMMAR_LIBRARY, plus grammar points that the library does not have.
 * The text is written for this app.
 */

export interface GrammarExercise {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

export interface GrammarComparison {
  with: string;
  noteVi: string;
}

interface GrammarPracticeExtra {
  exercises: GrammarExercise[];
  comparison?: GrammarComparison;
  mistakes?: GrammarMistakeNote[];
}

/** One grammar lesson as the Ngữ pháp page shows it. */
export interface GrammarLesson {
  id: string;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  category: GrammarCategory;
  title: string;
  pattern: string;
  keywords: string[];
  explanationVi: string;
  examples: GrammarExample[];
  mistakes: GrammarMistakeNote[];
  comparison?: GrammarComparison;
  exercises: GrammarExercise[];
}

/** Grammar points that HSK_GRAMMAR_LIBRARY does not have. */
export const EXTRA_GRAMMAR_POINTS: GrammarPoint[] = [
  {
    id: 'hsk1-shi-de',
    level: 1,
    category: 'Câu đặc biệt',
    title: 'Nhấn mạnh chi tiết với 是……的',
    pattern: 'Chủ ngữ + 是 + Thời gian / Nơi chốn / Cách thức + Động từ + 的',
    keywords: ['是', '的'],
    explanationVi:
      'Dùng khi hành động đã xảy ra và người nghe đã biết việc đó, chỉ muốn nhấn mạnh khi nào, ở đâu, với ai hoặc bằng cách nào.',
    examples: [
      { zh: '我是坐飞机来北京的。', pinyin: 'Wǒ shì zuò fēijī lái Běijīng de.', vi: 'Tôi đến Bắc Kinh bằng máy bay.' },
      { zh: '他们是昨天认识的。', pinyin: 'Tāmen shì zuótiān rènshi de.', vi: 'Họ quen nhau hôm qua.' },
      { zh: '你是在哪儿学的汉语？', pinyin: 'Nǐ shì zài nǎr xué de Hànyǔ?', vi: 'Bạn học tiếng Trung ở đâu?' },
    ],
    mistake: {
      wrong: '我昨天来了坐飞机。',
      right: '我是昨天坐飞机来的。',
      note: 'Khi nhấn mạnh cách thức của việc đã xảy ra, dùng khung 是……的.',
    },
  },
  {
    id: 'hsk2-zhengzai',
    level: 2,
    category: 'Phó từ & Thời gian',
    title: 'Hành động đang diễn ra 正在……呢',
    pattern: 'Chủ ngữ + 正在 / 在 / 正 + Động từ + (呢)',
    keywords: ['正在', '在', '呢'],
    explanationVi:
      '正在, 在 hoặc 正 đặt trước động từ để nói hành động đang diễn ra. 呢 cuối câu làm câu tự nhiên hơn. Không dùng với động từ trạng thái như 是, 有, 知道.',
    examples: [
      { zh: '妈妈正在做饭呢。', pinyin: 'Māma zhèngzài zuò fàn ne.', vi: 'Mẹ đang nấu cơm.' },
      { zh: '你在干什么？', pinyin: 'Nǐ zài gàn shénme?', vi: 'Bạn đang làm gì thế?' },
      { zh: '我给他打电话的时候，他正在睡觉。', pinyin: 'Wǒ gěi tā dǎ diànhuà de shíhou, tā zhèngzài shuì jiào.', vi: 'Lúc tôi gọi điện, anh ấy đang ngủ.' },
    ],
    mistake: {
      wrong: '我正在知道这件事。',
      right: '我知道这件事。',
      note: 'Động từ trạng thái như 知道, 是, 有 không đi với 正在.',
    },
  },
  {
    id: 'hsk4-lian-dou',
    level: 4,
    category: 'Câu đặc biệt',
    title: 'Nhấn mạnh trường hợp cực đoan 连……都 / 也',
    pattern: '连 + Thành phần được nhấn mạnh + 都 / 也 + Động từ',
    keywords: ['连', '都', '也'],
    explanationVi:
      '“Ngay cả … cũng …”. Nêu một trường hợp cực đoan để suy ra các trường hợp khác. Sau 连 có thể là chủ ngữ, tân ngữ hoặc số lượng nhỏ nhất (一 + lượng từ).',
    examples: [
      { zh: '这个问题连孩子都知道。', pinyin: 'Zhège wèntí lián háizi dōu zhīdào.', vi: 'Vấn đề này ngay cả trẻ con cũng biết.' },
      { zh: '他忙得连饭都没吃。', pinyin: 'Tā máng de lián fàn dōu méi chī.', vi: 'Anh ấy bận đến mức cơm cũng chưa ăn.' },
      { zh: '教室里连一个人也没有。', pinyin: 'Jiàoshì lǐ lián yí gè rén yě méiyǒu.', vi: 'Trong lớp không có lấy một người.' },
    ],
    mistake: {
      wrong: '他连一句话没说。',
      right: '他连一句话都没说。',
      note: 'Câu 连 cần 都 hoặc 也 trước động từ.',
    },
  },
  {
    id: 'hsk5-suizhe',
    level: 5,
    category: 'Liên từ & Câu phức',
    title: 'Thay đổi đi kèm với 随着',
    pattern: '随着 + Danh từ chỉ quá trình, + Thay đổi đi kèm',
    keywords: ['随着'],
    explanationVi:
      '“Cùng với …”. Sau 随着 là cụm danh từ chỉ quá trình (发展, 提高, 增加, 变化). Vế sau nói thay đổi đi kèm, hay có 越来越. Không dùng 所以 ở vế sau.',
    examples: [
      { zh: '随着年龄的增长，他变得越来越成熟。', pinyin: 'Suízhe niánlíng de zēngzhǎng, tā biàn de yuè lái yuè chéngshú.', vi: 'Cùng với tuổi tác tăng lên, anh ấy ngày càng chín chắn.' },
      { zh: '随着经济的发展，城市变化很大。', pinyin: 'Suízhe jīngjì de fāzhǎn, chéngshì biànhuà hěn dà.', vi: 'Cùng với sự phát triển kinh tế, thành phố thay đổi rất nhiều.' },
    ],
    mistake: {
      wrong: '随着科技发展，所以生活方便了。',
      right: '随着科技的发展，生活越来越方便了。',
      note: '随着 không đi với 所以. Sau 随着 nên dùng cụm danh từ “科技的发展”.',
    },
  },
  {
    id: 'hsk6-yi-wei',
    level: 6,
    category: 'Câu đặc biệt',
    title: 'Văn viết trang trọng 以……为……',
    pattern: '以 + A + 为 + B',
    keywords: ['以', '为'],
    explanationVi:
      '“Lấy A làm B”. Hay gặp: 以……为主 (chủ yếu là), 以……为例 (lấy … làm ví dụ), 以……为荣 (lấy … làm niềm tự hào), 以……为基础 (lấy … làm nền tảng).',
    examples: [
      { zh: '这家餐厅以川菜为主。', pinyin: 'Zhè jiā cāntīng yǐ chuāncài wéi zhǔ.', vi: 'Nhà hàng này chủ yếu là món Tứ Xuyên.' },
      { zh: '我们以这篇文章为例来分析。', pinyin: 'Wǒmen yǐ zhè piān wénzhāng wéi lì lái fēnxī.', vi: 'Chúng ta lấy bài văn này làm ví dụ để phân tích.' },
      { zh: '父母以孩子的成绩为荣。', pinyin: 'Fùmǔ yǐ háizi de chéngjì wéi róng.', vi: 'Cha mẹ lấy thành tích của con làm niềm tự hào.' },
    ],
    mistake: {
      wrong: '这次活动以学生是主。',
      right: '这次活动以学生为主。',
      note: 'Trong cấu trúc này dùng 为 (wéi), không dùng 是.',
    },
  },
  {
    id: 'hsk6-wei-suo',
    level: 6,
    category: 'Câu đặc biệt',
    title: 'Bị động văn viết 为……所',
    pattern: 'Chủ ngữ + 为 + Người làm + 所 + Động từ',
    keywords: ['为', '所'],
    explanationVi:
      'Dạng bị động trang trọng của văn viết. Động từ thường có hai âm tiết và đứng cuối câu, không thêm 了 hay bổ ngữ.',
    examples: [
      { zh: '这位作家的作品为广大读者所喜爱。', pinyin: "Zhè wèi zuòjiā de zuòpǐn wéi guǎngdà dúzhě suǒ xǐ'ài.", vi: 'Tác phẩm của nhà văn này được đông đảo độc giả yêu thích.' },
      { zh: '这个秘密终于为人所知。', pinyin: 'Zhège mìmì zhōngyú wéi rén suǒ zhī.', vi: 'Bí mật này cuối cùng cũng được mọi người biết đến.' },
    ],
    mistake: {
      wrong: '大家为他的话所感动了。',
      right: '大家为他的话所感动。',
      note: 'Không thêm 了 sau động từ trong cấu trúc 为……所.',
    },
  },
  {
    id: 'hsk6-fanshi-dou',
    level: 6,
    category: 'Liên từ & Câu phức',
    title: 'Bao trùm mọi trường hợp 凡是……都……',
    pattern: '凡是 + Phạm vi, + 都 + Kết luận',
    keywords: ['凡是', '都'],
    explanationVi:
      '“Hễ là … đều …”. 凡是 đứng đầu câu, bao trùm mọi thứ trong phạm vi đó. Vế sau bắt buộc có 都.',
    examples: [
      { zh: '凡是参加比赛的人，都可以得到一份纪念品。', pinyin: 'Fánshì cānjiā bǐsài de rén, dōu kěyǐ dédào yí fèn jìniànpǐn.', vi: 'Hễ ai tham gia cuộc thi đều nhận được một món quà lưu niệm.' },
      { zh: '凡是他决定的事，都一定会做到。', pinyin: 'Fánshì tā juédìng de shì, dōu yídìng huì zuòdào.', vi: 'Hễ việc gì anh ấy đã quyết thì nhất định làm được.' },
    ],
    mistake: {
      wrong: '凡是来过这里的人喜欢这儿。',
      right: '凡是来过这里的人，都喜欢这儿。',
      note: 'Thiếu 都 ở vế sau.',
    },
  },
];

/** Exercises and notes for each grammar point, by point id. */
const GRAMMAR_PRACTICE: Record<string, GrammarPracticeExtra> = {
  'hsk1-shi-de': {
    comparison: {
      with: 'Động từ + 了',
      noteVi: '了 thuật lại việc đã xảy ra. 是……的 giả định người nghe đã biết việc đó và chỉ nhấn mạnh chi tiết.',
    },
    exercises: [
      {
        prompt: 'Chọn câu đúng để nhấn mạnh “Tôi mua quyển sách này ở Thượng Hải”:',
        options: ['我是在上海买这本书的。', '我买这本书是在上海了。', '我在上海是的买这本书。'],
        correctIndex: 0,
        explanationVi: 'Cụm địa điểm 在上海 nằm giữa 是 và động từ 买, cuối câu là 的.',
      },
    ],
  },
  'hsk1-ma-ne': {
    comparison: {
      with: 'Câu hỏi có từ để hỏi (什么, 谁, 哪儿)',
      noteVi: 'Câu đã có từ để hỏi như 什么, 谁, 哪儿 thì không thêm 吗.',
    },
    mistakes: [
      { wrong: '你叫什么名字吗？', right: '你叫什么名字？', note: 'Câu đã có 什么 là câu hỏi rồi, thêm 吗 sẽ thừa.' },
    ],
    exercises: [
      {
        prompt: 'Chọn câu hỏi đúng:',
        options: ['你是老师吗？', '你是谁吗？', '吗你是老师？'],
        correctIndex: 0,
        explanationVi: '吗 đứng cuối câu trần thuật. Câu có 谁 thì không dùng 吗.',
      },
      {
        prompt: 'Trả lời ngắn cho câu “你去北京吗？” (không đi):',
        options: ['不去。', '不吗。', '没有吗。'],
        correctIndex: 0,
        explanationVi: 'Trả lời phủ định bằng 不 + động từ của câu hỏi.',
      },
    ],
  },
  'hsk1-zai-location': {
    comparison: {
      with: '在 làm động từ chính (我在家。)',
      noteVi: 'Khi chỉ nói ai đang ở đâu thì 在 là động từ chính. Khi có hành động thì 在 + nơi chốn đứng trước động từ đó.',
    },
    mistakes: [
      { wrong: '我工作在银行。', right: '我在银行工作。', note: 'Lỗi dịch theo trật tự tiếng Việt. Nơi chốn phải đứng trước động từ.' },
    ],
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Anh ấy xem phim ở nhà.”',
        options: ['他在家看电影。', '他看电影在家。', '他看在家电影。'],
        correctIndex: 0,
        explanationVi: '在家 đứng trước động từ 看.',
      },
      {
        prompt: 'Điền vào chỗ trống: 我 ___ 图书馆看书。',
        options: ['在', '是', '有'],
        correctIndex: 0,
        explanationVi: '在 + 图书馆 chỉ nơi diễn ra hành động 看书.',
      },
    ],
  },
  'hsk1-le-completed': {
    comparison: {
      with: '过 (kinh nghiệm)',
      noteVi: '了 nói một việc cụ thể đã xong. 过 nói đã từng trải qua việc đó.',
    },
    mistakes: [
      { wrong: '我昨天没去了。', right: '我昨天没去。', note: 'Câu phủ định với 没 không dùng 了.' },
    ],
    exercises: [
      {
        prompt: 'Câu nào là phủ định đúng của “我吃了早饭”?',
        options: ['我没吃早饭。', '我不吃了早饭。', '我没吃了早饭。'],
        correctIndex: 0,
        explanationVi: 'Phủ định việc đã xảy ra dùng 没 + động từ, bỏ 了.',
      },
      {
        prompt: '“Trời tối rồi.” nói thế nào?',
        options: ['天黑了。', '天了黑。', '了天黑。'],
        correctIndex: 0,
        explanationVi: '了 cuối câu báo tình hình đã thay đổi.',
      },
    ],
  },
  'hsk2-bi-compare': {
    comparison: {
      with: 'A + 没有 + B + Tính từ',
      noteVi: 'Phủ định của câu 比 thường dùng 没有: 我没有他高 (Tôi không cao bằng anh ấy).',
    },
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Tiếng Trung khó hơn tiếng Anh nhiều.”',
        options: ['汉语比英语难多了。', '汉语比英语很难。', '汉语很比英语难。'],
        correctIndex: 0,
        explanationVi: 'Mức độ “hơn nhiều” đặt sau tính từ: 难多了.',
      },
      {
        prompt: '“Tôi không cao bằng em gái.” nói thế nào?',
        options: ['我没有妹妹高。', '我不比妹妹高。', '我比妹妹没高。'],
        correctIndex: 0,
        explanationVi: 'Dùng A + 没有 + B + tính từ để nói “không bằng”.',
      },
    ],
  },
  'hsk2-guo-experience': {
    comparison: {
      with: 'Động từ + 了',
      noteVi: '我去了上海: một chuyến đi cụ thể. 我去过上海: tôi đã từng đến đó.',
    },
    mistakes: [
      { wrong: '我没去了过中国。', right: '我没去过中国。', note: 'Phủ định chỉ cần 没 + động từ + 过.' },
    ],
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Tôi chưa từng học tiếng Nhật.”',
        options: ['我没学过日语。', '我不学过日语。', '我学没过日语。'],
        correctIndex: 0,
        explanationVi: '没 đứng trước động từ, 过 đứng sau động từ.',
      },
      {
        prompt: 'Điền vào chỗ trống: 你见 ___ 他的妈妈吗？',
        options: ['过', '在', '着'],
        correctIndex: 0,
        explanationVi: 'Hỏi về kinh nghiệm (đã gặp bao giờ chưa) dùng 过.',
      },
    ],
  },
  'hsk2-zhengzai': {
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Họ đang họp.”',
        options: ['他们正在开会呢。', '他们开会正在呢。', '他们正在是开会。'],
        correctIndex: 0,
        explanationVi: '正在 đứng trước động từ 开会, 呢 ở cuối câu.',
      },
      {
        prompt: 'Câu nào KHÔNG đúng?',
        options: ['我正在有很多钱。', '他在听音乐。', '她看电视呢。'],
        correctIndex: 0,
        explanationVi: '有 là động từ trạng thái, không dùng với 正在.',
      },
    ],
  },
  'hsk2-yinwei-suoyi': {
    comparison: {
      with: '由于……因此…… (HSK 6)',
      noteVi: '由于, 因此 trang trọng hơn, hay gặp trong văn viết và tin tức.',
    },
    mistakes: [
      { wrong: '所以下雨，因为我没去。', right: '因为下雨，所以我没去。', note: '因为 đi với nguyên nhân, 所以 đi với kết quả.' },
    ],
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 因为路上堵车，___ 我迟到了。',
        options: ['所以', '但是', '虽然'],
        correctIndex: 0,
        explanationVi: '因为 nêu nguyên nhân thì vế sau dùng 所以.',
      },
      {
        prompt: 'Chọn câu đúng:',
        options: ['我没买，是因为太贵了。', '我没买，所以因为太贵了。', '因为我没买，太贵了所以。'],
        correctIndex: 0,
        explanationVi: 'Kết quả nói trước, nguyên nhân nói sau thì dùng 是因为.',
      },
    ],
  },
  'hsk3-ba-sentence': {
    comparison: {
      with: 'Câu chủ động thường (S + V + O)',
      noteVi: 'Câu chữ 把 tập trung vào kết quả xử lý đối tượng. Không dùng với động từ không tạo tác động như 有, 在, 知道, 喜欢.',
    },
    exercises: [
      {
        prompt: 'Câu nào dùng đúng cấu trúc câu chữ 把?',
        options: ['他把咖啡喝完了。', '他把咖啡喝。', '他把中文知道。'],
        correctIndex: 0,
        explanationVi: 'Động từ 喝 có bổ ngữ kết quả 完 và 了, tân ngữ 咖啡 xác định.',
      },
      {
        prompt: 'Chọn câu đúng: “Làm ơn đóng cửa lại.”',
        options: ['请把门关上。', '请把门关。', '请关上把门。'],
        correctIndex: 0,
        explanationVi: 'Sau động từ 关 cần bổ ngữ 上.',
      },
    ],
  },
  'hsk3-bei-passive': {
    comparison: {
      with: 'Câu chữ 把',
      noteVi: '把 lấy người làm làm chủ ngữ (弟弟把蛋糕吃完了). 被 lấy đối tượng làm chủ ngữ (蛋糕被弟弟吃完了).',
    },
    mistakes: [
      { wrong: '我的手机被弟弟拿。', right: '我的手机被弟弟拿走了。', note: 'Động từ trong câu 被 không đứng trơ, cần kết quả như 走了.' },
    ],
    exercises: [
      {
        prompt: 'Chuyển “小猫把鱼吃了” sang câu 被:',
        options: ['鱼被小猫吃了。', '小猫被鱼吃了。', '鱼被吃小猫了。'],
        correctIndex: 0,
        explanationVi: 'Đối tượng 鱼 làm chủ ngữ, 被 + người làm 小猫 + động từ.',
      },
      {
        prompt: 'Câu nào đúng?',
        options: ['窗户被风吹开了。', '窗户被风吹。', '被窗户风吹开了。'],
        correctIndex: 0,
        explanationVi: 'Có kết quả 开了 sau động từ 吹.',
      },
    ],
  },
  'hsk3-yue-yue': {
    mistakes: [
      { wrong: '他越来越很胖。', right: '他越来越胖。', note: '越来越 đã chỉ mức độ, không thêm 很.' },
    ],
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Cô ấy càng nói càng nhanh.”',
        options: ['她越说越快。', '她越说越很快。', '她说越越快。'],
        correctIndex: 0,
        explanationVi: 'Cấu trúc 越 + động từ + 越 + tính từ.',
      },
      {
        prompt: 'Điền vào chỗ trống: 他的汉语 ___ 好了。',
        options: ['越来越', '越越', '很越'],
        correctIndex: 0,
        explanationVi: 'Thay đổi theo thời gian dùng 越来越.',
      },
    ],
  },
  'hsk4-budan-erqie': {
    comparison: {
      with: '不仅……，而且……',
      noteVi: '不仅 trang trọng hơn một chút. Cả hai cùng quy tắc vị trí chủ ngữ.',
    },
    mistakes: [
      {
        wrong: '不但我喜欢学习，而且我喜欢运动。',
        right: '我不但喜欢学习，而且喜欢运动。',
        note: 'Hai vế cùng chủ ngữ 我 thì chủ ngữ đứng trước 不但.',
      },
    ],
    exercises: [
      {
        prompt: 'Chọn vị trí đúng của chủ ngữ:',
        options: ['这家餐厅不仅菜好吃，而且服务也很热情。', '不仅这家餐厅菜好吃，而且这家餐厅服务也热情。', '这家餐厅菜不仅好吃，服务而且热情。'],
        correctIndex: 0,
        explanationVi: 'Chủ ngữ chung 这家餐厅 đứng trước 不仅.',
      },
    ],
  },
  'hsk4-zhiyao-jiu': {
    mistakes: [
      { wrong: '只有努力，就能成功。', right: '只有努力，才能成功。', note: '只有 đi với 才, còn 只要 đi với 就.' },
    ],
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 只有坚持下去，___ 能看到结果。',
        options: ['才', '就', '也'],
        correctIndex: 0,
        explanationVi: 'Cặp cố định 只有……才…….',
      },
      {
        prompt: 'Câu nào nói điều kiện đủ (có là được)?',
        options: ['只要你愿意，就可以参加。', '只有你愿意，才可以参加。', '只有你愿意，就可以参加。'],
        correctIndex: 0,
        explanationVi: '只要……就 là điều kiện đủ.',
      },
    ],
  },
  'hsk4-jiran-jiu': {
    comparison: {
      with: '因为……所以……',
      noteVi: '因为 giải thích nguyên nhân. 既然 lấy một sự thật đã biết làm căn cứ để khuyên hoặc quyết định.',
    },
    mistakes: [
      { wrong: '既然你已经决定了，就我们走吧。', right: '既然你已经决定了，我们就走吧。', note: '就 đứng sau chủ ngữ 我们.' },
    ],
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 既然大家都同意，我们 ___ 这么办吧。',
        options: ['就', '都', '才'],
        correctIndex: 0,
        explanationVi: 'Cặp cố định 既然……就…….',
      },
      {
        prompt: 'Câu nào dùng 既然 hợp lý nhất?',
        options: ['既然你已经来了，就一起吃饭吧。', '既然我昨天生病，所以没来。', '既然下雨，但是我去了。'],
        correctIndex: 0,
        explanationVi: 'Lấy sự thật “bạn đã đến” để đưa ra lời mời.',
      },
    ],
  },
  'hsk4-buguan-dou': {
    comparison: {
      with: '虽然……但是……',
      noteVi: '虽然 nói về một sự thật cụ thể. 无论 / 不管 bao trùm mọi trường hợp, nên cần từ để hỏi hoặc lựa chọn.',
    },
    mistakes: [
      { wrong: '无论天气很冷，他都去跑步。', right: '无论天气多冷，他都去跑步。', note: 'Sau 无论 cần từ để hỏi như 多, không dùng 很.' },
    ],
    exercises: [
      {
        prompt: 'Chọn câu đúng:',
        options: ['无论谁来，我都欢迎。', '无论他来，我都欢迎。', '无论谁来，我欢迎都。'],
        correctIndex: 0,
        explanationVi: 'Có từ để hỏi 谁 sau 无论, và 都 đứng trước động từ.',
      },
      {
        prompt: 'Điền vào chỗ trống: 不管遇到什么问题，你 ___ 可以问我。',
        options: ['都', '就', '才'],
        correctIndex: 0,
        explanationVi: '不管 / 无论 đi với 都.',
      },
    ],
  },
  'hsk4-jishi-ye': {
    comparison: {
      with: '虽然……但是……',
      noteVi: '虽然 nói về sự thật đã có. 即使 nói về giả thiết.',
    },
    mistakes: [
      { wrong: '即使很累，但是他还在工作。', right: '即使很累，他也要工作。', note: '即使 đi với 也, không đi với 但是.' },
    ],
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 即使你不说，我 ___ 知道。',
        options: ['也', '就', '才'],
        correctIndex: 0,
        explanationVi: 'Cặp cố định 即使……也…….',
      },
      {
        prompt: 'Câu nào là giả thiết dùng đúng 即使?',
        options: ['即使再难，我也要试一试。', '即使昨天他来了，但是没说话。', '即使他是我哥哥。'],
        correctIndex: 0,
        explanationVi: 'Giả thiết “khó đến đâu” với kết quả không đổi “vẫn thử”.',
      },
    ],
  },
  'hsk4-lian-dou': {
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Ngay cả tên anh ấy tôi cũng quên rồi.”',
        options: ['我连他的名字都忘了。', '我连他的名字忘了。', '连我他的名字都忘了。'],
        correctIndex: 0,
        explanationVi: '连 + tân ngữ đứng trước động từ, có 都.',
      },
      {
        prompt: 'Điền vào chỗ trống: 这道题太难了，连老师 ___ 不会做。',
        options: ['也', '就', '才'],
        correctIndex: 0,
        explanationVi: '连 đi với 都 hoặc 也.',
      },
    ],
  },
  'hsk5-yuqi-buru': {
    comparison: {
      with: '宁可……也不……',
      noteVi: '与其……不如: so sánh rồi chọn cái tốt hơn. 宁可……也不: thà chịu thiệt chứ nhất định không làm điều kia.',
    },
    mistakes: [
      { wrong: '与其坐车，但是走路。', right: '与其坐车，不如走路。', note: '与其 đi với 不如.' },
    ],
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 与其花钱买新的，___ 把旧的修一修。',
        options: ['不如', '而且', '只有'],
        correctIndex: 0,
        explanationVi: 'Cặp cố định 与其……不如…….',
      },
      {
        prompt: 'Câu nào chọn đúng vế được khuyên?',
        options: ['与其抱怨，不如行动。', '与其行动，不如抱怨更好。', '不如抱怨，与其行动。'],
        correctIndex: 0,
        explanationVi: 'Vế 不如 là lựa chọn được khuyên: 行动.',
      },
    ],
  },
  'hsk5-yi-jiu': {
    mistakes: [
      { wrong: '一我到家，就给你打电话。', right: '我一到家就给你打电话。', note: '一 đứng sau chủ ngữ 我.' },
    ],
    exercises: [
      {
        prompt: 'Chọn câu đúng: “Hễ đến mùa hè là tôi muốn đi biển.”',
        options: ['一到夏天，我就想去海边。', '一到夏天，就我想去海边。', '到夏天一，我就想去海边。'],
        correctIndex: 0,
        explanationVi: '就 đứng sau chủ ngữ 我 của vế sau.',
      },
      {
        prompt: 'Điền vào chỗ trống: 她一看到小狗 ___ 笑了。',
        options: ['就', '才', '也'],
        correctIndex: 0,
        explanationVi: 'Cặp cố định 一……就…….',
      },
    ],
  },
  'hsk5-suizhe': {
    exercises: [
      {
        prompt: 'Chọn câu đúng:',
        options: ['随着天气变冷，感冒的人越来越多。', '随着天气变冷，所以感冒的人多。', '天气变冷随着，感冒的人越来越多。'],
        correctIndex: 0,
        explanationVi: '随着 đứng đầu câu, vế sau nói thay đổi đi kèm.',
      },
      {
        prompt: 'Điền vào chỗ trống: ___ 网络的普及，网上购物的人越来越多。',
        options: ['随着', '因为', '虽然'],
        correctIndex: 0,
        explanationVi: 'Hai thay đổi đi cùng nhau dùng 随着.',
      },
    ],
  },
  'hsk6-yi-wei': {
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 这本书以真实故事 ___ 基础。',
        options: ['为', '是', '在'],
        correctIndex: 0,
        explanationVi: '以……为基础: lấy … làm nền tảng.',
      },
      {
        prompt: '“以……为例” nghĩa là gì?',
        options: ['Lấy … làm ví dụ', 'Vì … mà', 'Ngoài … ra'],
        correctIndex: 0,
        explanationVi: '例 là ví dụ, 以 A 为例 = lấy A làm ví dụ.',
      },
    ],
  },
  'hsk6-wei-suo': {
    comparison: {
      with: '被',
      noteVi: '被 dùng cả trong khẩu ngữ, sau động từ có kết quả. 为……所 chỉ dùng trong văn viết, động từ đứng cuối.',
    },
    exercises: [
      {
        prompt: 'Chọn câu đúng:',
        options: ['这种方法已为专家所认可。', '这种方法已为专家所认可了很多。', '这种方法所为专家认可。'],
        correctIndex: 0,
        explanationVi: 'Trật tự 为 + người làm + 所 + động từ, không thêm gì sau động từ.',
      },
    ],
  },
  'hsk6-fanshi-dou': {
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 凡是学过汉语的人，___ 知道这个词。',
        options: ['都', '才', '就'],
        correctIndex: 0,
        explanationVi: '凡是 đi với 都.',
      },
      {
        prompt: '凡是 gần nghĩa nhất với cụm nào?',
        options: ['所有的', '只有', '虽然'],
        correctIndex: 0,
        explanationVi: '凡是 chỉ toàn bộ phạm vi, gần với 所有的.',
      },
    ],
  },
  'hsk6-bu-mian': {
    comparison: {
      with: '避免',
      noteVi: '避免 là động từ “tránh” (chủ động làm). 难免 là “khó tránh” (nói về khả năng xảy ra).',
    },
    mistakes: [
      { wrong: '我们要难免犯同样的错误。', right: '我们要避免犯同样的错误。', note: 'Ý chủ động tránh phải dùng 避免.' },
    ],
    exercises: [
      {
        prompt: 'Điền vào chỗ trống: 人多的地方，___ 会有些吵。',
        options: ['难免', '避免', '免费'],
        correctIndex: 0,
        explanationVi: 'Nói điều khó tránh dùng 难免.',
      },
      {
        prompt: 'Câu nào dùng đúng 避免?',
        options: ['为了避免迟到，我早点儿出发。', '为了难免迟到，我早点儿出发。', '迟到是避免的。'],
        correctIndex: 0,
        explanationVi: 'Chủ động tránh một việc dùng 避免.',
      },
    ],
  },
};

/**
 * Exercise made from a point's own examples: read the Chinese sentence and
 * pick its meaning. Wrong options are example meanings from other points at
 * the same level, so every point has at least one exercise.
 */
function meaningExercise(point: GrammarPoint, sameLevel: GrammarPoint[]): GrammarExercise | null {
  const example = point.examples[0];
  if (!example) return null;
  const distractors = sameLevel
    .filter((other) => other.id !== point.id && other.examples[0])
    .map((other) => other.examples[0].vi)
    .filter((vi) => vi !== example.vi)
    .slice(0, 2);
  if (distractors.length < 2) return null;
  // Put the right answer in a position that depends on the id, so it is not always first.
  const at = point.id.length % 3;
  const options = [...distractors];
  options.splice(at, 0, example.vi);
  return {
    prompt: `Câu “${example.zh}” nghĩa là gì?`,
    options,
    correctIndex: at,
    explanationVi: `${example.pinyin} — ${example.vi}`,
  };
}

function toLesson(point: GrammarPoint, all: GrammarPoint[]): GrammarLesson {
  const extra = GRAMMAR_PRACTICE[point.id];
  const mistakes = [...(point.mistake ? [point.mistake] : []), ...(extra?.mistakes || [])];
  const exercises = [...(extra?.exercises || [])];
  const sameLevel = all.filter((other) => other.level === point.level);
  const fromExamples = meaningExercise(point, sameLevel);
  if (fromExamples) exercises.push(fromExamples);
  return {
    id: point.id,
    level: point.level,
    category: point.category,
    title: point.title,
    pattern: point.pattern,
    keywords: point.keywords,
    explanationVi: point.explanationVi,
    examples: point.examples,
    mistakes,
    comparison: extra?.comparison,
    exercises,
  };
}

/** Every grammar point with its practice, ordered by HSK level. */
export function buildGrammarLessons(): GrammarLesson[] {
  const all = [...HSK_GRAMMAR_LIBRARY, ...EXTRA_GRAMMAR_POINTS].sort((a, b) => a.level - b.level);
  return all.map((point) => toLesson(point, all));
}
