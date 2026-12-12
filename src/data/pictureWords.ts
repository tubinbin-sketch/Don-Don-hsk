/** One curated illustration and spoken example per word, shared by the reader and dictionary. */
export const PICTURE_WORDS = [
  {
    word: '旅行', pinyin: 'lǚxíng', meaning: 'đi du lịch',
    image: '/illustrations/travel.webp',
    alt: 'Va li đỏ, mũ cói và bản đồ trên sân ga, bên đoàn tàu màu xanh.',
    example: { hanzi: '我们一起去旅行吧！', pinyin: 'Wǒmen yìqǐ qù lǚxíng ba!', meaning: 'Chúng mình cùng đi du lịch nhé!' },
  },
  {
    word: '咖啡', pinyin: 'kāfēi', meaning: 'cà phê',
    image: '/illustrations/coffee.webp',
    alt: 'Tách cà phê với bọt sữa hình chiếc lá trên bàn gỗ.',
    example: { hanzi: '我想喝杯咖啡。', pinyin: 'Wǒ xiǎng hē bēi kāfēi.', meaning: 'Tôi muốn uống một tách cà phê.' },
  },
  {
    word: '苹果', pinyin: 'píngguǒ', meaning: 'quả táo',
    image: '/illustrations/apple.webp',
    alt: 'Một quả táo đỏ và nửa quả táo trên khăn kẻ ô xanh.',
    example: { hanzi: '这个苹果很甜。', pinyin: 'Zhège píngguǒ hěn tián.', meaning: 'Quả táo này rất ngọt.' },
  },
  {
    word: '书', pinyin: 'shū', meaning: 'sách',
    image: '/illustrations/book.webp',
    alt: 'Cuốn sách tranh mở bên cửa sổ, có dải ruy băng đỏ đánh dấu trang.',
    example: { hanzi: '这本书是谁的？', pinyin: 'Zhè běn shū shì shéi de?', meaning: 'Cuốn sách này là của ai?' },
  },
  {
    word: '温暖', pinyin: 'wēnnuǎn', meaning: 'ấm áp',
    image: '/illustrations/warm-sun.webp',
    alt: 'Cừu trắng quàng khăn đỏ, cầm tách trà trong nắng xuân.',
    example: { hanzi: '春天的阳光很温暖。', pinyin: 'Chūntiān de yángguāng hěn wēnnuǎn.', meaning: 'Ánh nắng mùa xuân thật ấm áp.' },
  },
  {
    word: '茶', pinyin: 'chá', meaning: 'trà',
    image: '/illustrations/food_coffee_tea.webp',
    alt: 'Ấm sứ hoa xanh và hai chén trà bên khung cửa sổ.',
    example: { hanzi: '请喝茶。', pinyin: 'Qǐng hē chá.', meaning: 'Mời bạn uống trà.' },
  },
  {
    word: '学习', pinyin: 'xuéxí', meaning: 'học tập',
    image: '/illustrations/study-courtyard.webp',
    alt: 'Hai người bạn cùng học trong sân vườn bên cuốn sách mở và chú cừu DonDon.',
    example: { hanzi: '她在学习中文。', pinyin: 'Tā zài xuéxí Zhōngwén.', meaning: 'Cô ấy đang học tiếng Trung.' },
  },
  {
    word: '山水', pinyin: 'shānshuǐ', meaning: 'non nước, sơn thủy',
    image: '/brand/study-landscape.webp',
    alt: 'Dòng sông uốn quanh những dãy núi xanh nối tiếp nhau.',
    example: { hanzi: '这里的山水真美！', pinyin: 'Zhèlǐ de shānshuǐ zhēn měi!', meaning: 'Non nước nơi đây đẹp quá!' },
  },
  {
    word: '融会贯通', pinyin: 'rónghuì guàntōng', meaning: 'hiểu thấu và vận dụng linh hoạt',
    image: '/illustrations/learning-connections.webp',
    alt: 'Một bạn nữ nối các thẻ kiến thức với nhau bên cuốn sách đang mở.',
    example: { hanzi: '学知识要融会贯通。', pinyin: 'Xué zhīshi yào rónghuì guàntōng.', meaning: 'Học phải hiểu sâu và biết vận dụng.' },
  },
];

export const pictureByWord = new Map(PICTURE_WORDS.map((picture) => [picture.word, picture]));
