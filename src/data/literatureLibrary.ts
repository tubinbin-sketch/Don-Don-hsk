import type { LiteratureWorkEntry } from '../utils/hskContentEngine';

/**
 * More public-domain works for the Văn học library: Tang poems, idiom stories
 * and lines from the Analects. The originals are more than a thousand years
 * old. The idiom stories are retold in simple modern Chinese for this app,
 * and the Vietnamese glosses are written for this app.
 */
export const EXTRA_LITERATURE_WORKS: LiteratureWorkEntry[] = [
  /* ------------------------------------------------------------ Thơ */
  {
    id: 'lit-yong-e',
    kind: 'poem',
    hskLevel: 2,
    titleHanzi: '咏鹅',
    titlePinyin: 'Yǒng É',
    titleVi: 'Vịnh con ngỗng',
    author: '骆宾王 (Lạc Tân Vương)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '鹅，鹅，鹅，', pinyin: 'É, é, é,', vi: 'Ngỗng, ngỗng, ngỗng,' },
      { hanzi: '曲项向天歌。', pinyin: 'qū xiàng xiàng tiān gē.', vi: 'Cong cổ hướng lên trời mà hát.' },
      { hanzi: '白毛浮绿水，', pinyin: 'Bái máo fú lǜ shuǐ,', vi: 'Lông trắng nổi trên nước xanh,' },
      { hanzi: '红掌拨清波。', pinyin: 'hóng zhǎng bō qīng bō.', vi: 'Chân đỏ khua làn sóng trong.' },
    ],
    keyVocabulary: [
      { hanzi: '鹅', pinyin: 'é', meaningVi: 'con ngỗng' },
      { hanzi: '白', pinyin: 'bái', meaningVi: 'trắng' },
      { hanzi: '绿', pinyin: 'lǜ', meaningVi: 'xanh lá' },
      { hanzi: '红', pinyin: 'hóng', meaningVi: 'đỏ' },
    ],
    culturalNoteVi:
      'Tương truyền Lạc Tân Vương viết bài này khi mới khoảng bảy tuổi. Bài thơ dùng bốn màu trắng, xanh, đỏ, trong để vẽ con ngỗng, nên rất hợp để học từ chỉ màu sắc.',
    comprehensionQuestion: {
      questionVi: 'Hai câu cuối tả con ngỗng bằng những màu nào?',
      options: ['Lông trắng, nước xanh, chân đỏ', 'Lông đen, nước vàng, chân trắng', 'Lông xám, nước xanh, chân vàng'],
      correctIndex: 0,
      explanationVi: '白毛 (lông trắng), 绿水 (nước xanh), 红掌 (chân đỏ).',
    },
  },
  {
    id: 'lit-deng-guan-que-lou',
    kind: 'poem',
    hskLevel: 3,
    titleHanzi: '登鹳雀楼',
    titlePinyin: 'Dēng Guànquè Lóu',
    titleVi: 'Lên lầu Quán Tước',
    author: '王之涣 (Vương Chi Hoán)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '白日依山尽，', pinyin: 'Bái rì yī shān jìn,', vi: 'Mặt trời men theo núi lặn dần,' },
      { hanzi: '黄河入海流。', pinyin: 'Huáng Hé rù hǎi liú.', vi: 'Sông Hoàng Hà chảy ra biển.' },
      { hanzi: '欲穷千里目，', pinyin: 'Yù qióng qiān lǐ mù,', vi: 'Muốn nhìn hết nghìn dặm xa,' },
      { hanzi: '更上一层楼。', pinyin: 'gèng shàng yì céng lóu.', vi: 'Hãy lên thêm một tầng lầu nữa.' },
    ],
    keyVocabulary: [
      { hanzi: '黄河', pinyin: 'Huáng Hé', meaningVi: 'sông Hoàng Hà' },
      { hanzi: '千里', pinyin: 'qiān lǐ', meaningVi: 'nghìn dặm, rất xa' },
      { hanzi: '更上一层楼', pinyin: 'gèng shàng yì céng lóu', meaningVi: 'tiến thêm một bước' },
    ],
    culturalNoteVi:
      'Câu “更上一层楼” ngày nay dùng như thành ngữ, nghĩa là cố gắng để đạt mức cao hơn. Người Trung Quốc hay dùng câu này để chúc nhau trong học tập và công việc.',
    comprehensionQuestion: {
      questionVi: 'Theo hai câu cuối, muốn nhìn xa hơn thì phải làm gì?',
      options: ['Lên thêm một tầng lầu', 'Đi thuyền ra biển', 'Chờ đến sáng hôm sau'],
      correctIndex: 0,
      explanationVi: '欲穷千里目，更上一层楼: muốn nhìn nghìn dặm thì lên thêm một tầng.',
    },
  },
  {
    id: 'lit-min-nong',
    kind: 'poem',
    hskLevel: 3,
    titleHanzi: '悯农（其二）',
    titlePinyin: 'Mǐn Nóng',
    titleVi: 'Thương người nông dân',
    author: '李绅 (Lý Thân)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '锄禾日当午，', pinyin: 'Chú hé rì dāng wǔ,', vi: 'Cuốc lúa giữa trưa nắng,' },
      { hanzi: '汗滴禾下土。', pinyin: 'hàn dī hé xià tǔ.', vi: 'Mồ hôi rơi xuống đất dưới gốc lúa.' },
      { hanzi: '谁知盘中餐，', pinyin: 'Shéi zhī pán zhōng cān,', vi: 'Ai biết bữa cơm trong mâm,' },
      { hanzi: '粒粒皆辛苦。', pinyin: 'lì lì jiē xīnkǔ.', vi: 'Mỗi hạt đều là vất vả.' },
    ],
    keyVocabulary: [
      { hanzi: '中午', pinyin: 'zhōngwǔ', meaningVi: 'buổi trưa (午 trong bài)' },
      { hanzi: '汗', pinyin: 'hàn', meaningVi: 'mồ hôi' },
      { hanzi: '辛苦', pinyin: 'xīnkǔ', meaningVi: 'vất vả' },
    ],
    culturalNoteVi:
      'Trẻ em Trung Quốc thường được dạy bài này để biết quý hạt cơm. Câu “粒粒皆辛苦” hay được nhắc trong bữa ăn khi có người bỏ phí đồ ăn.',
    comprehensionQuestion: {
      questionVi: 'Bài thơ muốn nhắc người đọc điều gì?',
      options: ['Quý trọng từng hạt cơm', 'Nên ngủ trưa cho khỏe', 'Trồng lúa rất dễ'],
      correctIndex: 0,
      explanationVi: '粒粒皆辛苦: mỗi hạt cơm đều là công sức vất vả của người nông dân.',
    },
  },
  {
    id: 'lit-jiang-xue',
    kind: 'poem',
    hskLevel: 4,
    titleHanzi: '江雪',
    titlePinyin: 'Jiāng Xuě',
    titleVi: 'Tuyết trên sông',
    author: '柳宗元 (Liễu Tông Nguyên)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '千山鸟飞绝，', pinyin: 'Qiān shān niǎo fēi jué,', vi: 'Nghìn núi, chim bay đi hết,' },
      { hanzi: '万径人踪灭。', pinyin: 'wàn jìng rén zōng miè.', vi: 'Muôn lối, dấu người cũng mất.' },
      { hanzi: '孤舟蓑笠翁，', pinyin: 'Gū zhōu suō lì wēng,', vi: 'Thuyền lẻ, ông lão áo tơi nón lá,' },
      { hanzi: '独钓寒江雪。', pinyin: 'dú diào hán jiāng xuě.', vi: 'Một mình câu trên sông lạnh đầy tuyết.' },
    ],
    keyVocabulary: [
      { hanzi: '孤', pinyin: 'gū', meaningVi: 'cô độc, lẻ loi' },
      { hanzi: '独', pinyin: 'dú', meaningVi: 'một mình' },
      { hanzi: '寒', pinyin: 'hán', meaningVi: 'lạnh' },
    ],
    culturalNoteVi:
      'Liễu Tông Nguyên viết bài này khi bị giáng chức đi xa. Hình ảnh ông lão câu cá một mình giữa trời tuyết thể hiện sự cô độc nhưng vẫn giữ khí phách.',
    comprehensionQuestion: {
      questionVi: 'Không khí chung của bài thơ là gì?',
      options: ['Lạnh lẽo, vắng vẻ, cô độc', 'Đông vui, náo nhiệt', 'Ấm áp như mùa xuân'],
      correctIndex: 0,
      explanationVi: 'Chim bay hết, không dấu người, chỉ còn một ông lão: rất vắng và cô độc.',
    },
  },
  {
    id: 'lit-xiang-si',
    kind: 'poem',
    hskLevel: 4,
    titleHanzi: '相思',
    titlePinyin: 'Xiāngsī',
    titleVi: 'Tương tư',
    author: '王维 (Vương Duy)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '红豆生南国，', pinyin: 'Hóngdòu shēng nánguó,', vi: 'Đậu đỏ mọc ở phương Nam,' },
      { hanzi: '春来发几枝。', pinyin: 'chūn lái fā jǐ zhī.', vi: 'Xuân đến nảy mấy cành.' },
      { hanzi: '愿君多采撷，', pinyin: 'Yuàn jūn duō cǎixié,', vi: 'Mong người hái thật nhiều,' },
      { hanzi: '此物最相思。', pinyin: 'cǐ wù zuì xiāngsī.', vi: 'Vật này gợi nỗi nhớ nhất.' },
    ],
    keyVocabulary: [
      { hanzi: '红豆', pinyin: 'hóngdòu', meaningVi: 'đậu đỏ (biểu tượng nỗi nhớ)' },
      { hanzi: '南方', pinyin: 'nánfāng', meaningVi: 'phương Nam (南国 trong bài)' },
      { hanzi: '相思', pinyin: 'xiāngsī', meaningVi: 'nhớ nhung' },
    ],
    culturalNoteVi:
      'Trong văn hóa Trung Quốc, hạt đậu đỏ (红豆, còn gọi 相思豆) tượng trưng cho nỗi nhớ người thân yêu. Bài thơ này làm biểu tượng đó trở nên rất phổ biến.',
    comprehensionQuestion: {
      questionVi: 'Trong bài, hạt đậu đỏ tượng trưng cho điều gì?',
      options: ['Nỗi nhớ người thân yêu', 'Sự giàu có', 'Mùa thu hoạch'],
      correctIndex: 0,
      explanationVi: '此物最相思: vật này gợi nỗi nhớ nhất.',
    },
  },
  {
    id: 'lit-you-zi-yin',
    kind: 'poem',
    hskLevel: 5,
    titleHanzi: '游子吟',
    titlePinyin: 'Yóuzǐ Yín',
    titleVi: 'Khúc ngâm của người con đi xa',
    author: '孟郊 (Mạnh Giao)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '慈母手中线，', pinyin: 'Címǔ shǒu zhōng xiàn,', vi: 'Sợi chỉ trong tay mẹ hiền,' },
      { hanzi: '游子身上衣。', pinyin: 'yóuzǐ shēn shàng yī.', vi: 'Thành áo trên người con đi xa.' },
      { hanzi: '临行密密缝，', pinyin: 'Lín xíng mìmì féng,', vi: 'Lúc sắp đi, mẹ khâu thật dày,' },
      { hanzi: '意恐迟迟归。', pinyin: 'yì kǒng chíchí guī.', vi: 'Chỉ sợ con lâu ngày mới về.' },
      { hanzi: '谁言寸草心，', pinyin: 'Shéi yán cùn cǎo xīn,', vi: 'Ai bảo tấm lòng ngọn cỏ nhỏ,' },
      { hanzi: '报得三春晖。', pinyin: 'bào dé sān chūn huī.', vi: 'Đền đáp được nắng ấm ba tháng xuân.' },
    ],
    keyVocabulary: [
      { hanzi: '母亲', pinyin: 'mǔqīn', meaningVi: 'mẹ (慈母: mẹ hiền)' },
      { hanzi: '恐怕', pinyin: 'kǒngpà', meaningVi: 'e rằng, sợ rằng (恐 trong bài)' },
      { hanzi: '报答', pinyin: 'bàodá', meaningVi: 'đền đáp (报 trong bài)' },
    ],
    culturalNoteVi:
      'Bài thơ ca ngợi tình mẹ. Hai câu cuối so sánh lòng con như ngọn cỏ nhỏ, không thể đền đáp ánh nắng xuân là tình mẹ. Bài thường được đọc vào Ngày của Mẹ.',
    comprehensionQuestion: {
      questionVi: 'Vì sao người mẹ khâu áo thật dày (密密缝)?',
      options: ['Vì sợ con đi lâu mới về', 'Vì trời sắp mưa', 'Vì áo bị rách nhiều chỗ'],
      correctIndex: 0,
      explanationVi: '意恐迟迟归: trong lòng sợ con lâu ngày mới trở về.',
    },
  },
  {
    id: 'lit-wang-lushan-pubu',
    kind: 'poem',
    hskLevel: 5,
    titleHanzi: '望庐山瀑布',
    titlePinyin: 'Wàng Lú Shān Pùbù',
    titleVi: 'Ngắm thác núi Lư',
    author: '李白 (Lý Bạch)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '日照香炉生紫烟，', pinyin: 'Rì zhào Xiānglú shēng zǐ yān,', vi: 'Nắng chiếu đỉnh Hương Lô, khói tím bốc lên,' },
      { hanzi: '遥看瀑布挂前川。', pinyin: 'yáo kàn pùbù guà qián chuān.', vi: 'Xa trông thác nước treo trước dòng sông.' },
      { hanzi: '飞流直下三千尺，', pinyin: 'Fēi liú zhí xià sānqiān chǐ,', vi: 'Dòng nước bay thẳng xuống ba nghìn thước,' },
      { hanzi: '疑是银河落九天。', pinyin: 'yí shì yínhé luò jiǔ tiān.', vi: 'Ngỡ là sông Ngân rơi từ chín tầng trời.' },
    ],
    keyVocabulary: [
      { hanzi: '瀑布', pinyin: 'pùbù', meaningVi: 'thác nước' },
      { hanzi: '银河', pinyin: 'yínhé', meaningVi: 'dải Ngân Hà' },
      { hanzi: '怀疑', pinyin: 'huáiyí', meaningVi: 'nghi ngờ (疑 trong bài: ngỡ là)' },
    ],
    culturalNoteVi:
      'Lý Bạch nổi tiếng với lối nói phóng đại. “三千尺” không phải con số thật mà để tả thác rất cao. Núi Lư (庐山) ở tỉnh Giang Tây ngày nay là điểm du lịch nổi tiếng.',
    comprehensionQuestion: {
      questionVi: 'Tác giả so sánh thác nước với gì?',
      options: ['Dải Ngân Hà rơi từ trời', 'Một con rồng trắng', 'Làn khói tím'],
      correctIndex: 0,
      explanationVi: '疑是银河落九天: ngỡ là sông Ngân rơi từ chín tầng trời.',
    },
  },
  {
    id: 'lit-huanghelou-song-menghaoran',
    kind: 'poem',
    hskLevel: 5,
    titleHanzi: '黄鹤楼送孟浩然之广陵',
    titlePinyin: 'Huánghè Lóu Sòng Mèng Hàorán Zhī Guǎnglíng',
    titleVi: 'Ở lầu Hoàng Hạc tiễn Mạnh Hạo Nhiên đi Quảng Lăng',
    author: '李白 (Lý Bạch)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '故人西辞黄鹤楼，', pinyin: 'Gùrén xī cí Huánghè Lóu,', vi: 'Bạn cũ từ biệt lầu Hoàng Hạc ở phía tây,' },
      { hanzi: '烟花三月下扬州。', pinyin: 'yānhuā sānyuè xià Yángzhōu.', vi: 'Tháng ba hoa khói xuôi về Dương Châu.' },
      { hanzi: '孤帆远影碧空尽，', pinyin: 'Gū fān yuǎn yǐng bì kōng jìn,', vi: 'Bóng buồm lẻ xa dần, mất hút vào trời xanh,' },
      { hanzi: '唯见长江天际流。', pinyin: 'wéi jiàn Cháng Jiāng tiānjì liú.', vi: 'Chỉ thấy sông Trường Giang chảy về chân trời.' },
    ],
    keyVocabulary: [
      { hanzi: '告辞', pinyin: 'gàocí', meaningVi: 'từ biệt (辞 trong bài)' },
      { hanzi: '长江', pinyin: 'Cháng Jiāng', meaningVi: 'sông Trường Giang' },
      { hanzi: '天空', pinyin: 'tiānkōng', meaningVi: 'bầu trời (空 trong bài)' },
    ],
    culturalNoteVi:
      'Bài thơ tiễn bạn nổi tiếng nhất của Lý Bạch. Tác giả không nói thẳng nỗi buồn mà đứng nhìn cánh buồm đến khi khuất hẳn, chỉ còn dòng sông.',
    comprehensionQuestion: {
      questionVi: 'Hai câu cuối cho thấy điều gì?',
      options: ['Tác giả đứng nhìn theo bạn rất lâu', 'Tác giả cùng đi với bạn', 'Tác giả vui vì bạn đi xa'],
      correctIndex: 0,
      explanationVi: 'Nhìn đến khi cánh buồm mất hút vào trời xanh: nỗi lưu luyến người bạn.',
    },
  },
  {
    id: 'lit-feng-qiao-ye-bo',
    kind: 'poem',
    hskLevel: 6,
    titleHanzi: '枫桥夜泊',
    titlePinyin: 'Fēng Qiáo Yè Bó',
    titleVi: 'Đêm đỗ thuyền ở Phong Kiều',
    author: '张继 (Trương Kế)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '月落乌啼霜满天，', pinyin: 'Yuè luò wū tí shuāng mǎn tiān,', vi: 'Trăng lặn, quạ kêu, sương đầy trời,' },
      { hanzi: '江枫渔火对愁眠。', pinyin: 'jiāng fēng yú huǒ duì chóu mián.', vi: 'Cây phong bên sông, đèn thuyền chài, đối giấc ngủ buồn.' },
      { hanzi: '姑苏城外寒山寺，', pinyin: 'Gūsū chéng wài Hánshān Sì,', vi: 'Ngoài thành Cô Tô có chùa Hàn San,' },
      { hanzi: '夜半钟声到客船。', pinyin: 'yèbàn zhōngshēng dào kè chuán.', vi: 'Nửa đêm tiếng chuông vọng tới thuyền khách.' },
    ],
    keyVocabulary: [
      { hanzi: '半夜', pinyin: 'bànyè', meaningVi: 'nửa đêm (夜半 trong bài)' },
      { hanzi: '钟声', pinyin: 'zhōngshēng', meaningVi: 'tiếng chuông' },
      { hanzi: '发愁', pinyin: 'fāchóu', meaningVi: 'buồn rầu (愁 trong bài)' },
    ],
    culturalNoteVi:
      'Cô Tô (姑苏) là tên cũ của Tô Châu. Chùa Hàn San trở nên nổi tiếng nhờ bài thơ này, và ngày nay đêm giao thừa vẫn có nhiều người đến nghe chuông.',
    comprehensionQuestion: {
      questionVi: 'Âm thanh nào đến thuyền khách lúc nửa đêm?',
      options: ['Tiếng chuông chùa Hàn San', 'Tiếng hát của người chài', 'Tiếng mưa rơi'],
      correctIndex: 0,
      explanationVi: '夜半钟声到客船: nửa đêm tiếng chuông tới thuyền khách.',
    },
  },

  /* ----------------------------------------------------- Thành ngữ */
  {
    id: 'lit-shou-zhu-dai-tu',
    kind: 'idiom',
    hskLevel: 4,
    titleHanzi: '守株待兔',
    titlePinyin: 'Shǒu zhū dài tù',
    titleVi: 'Ôm gốc cây đợi thỏ',
    author: '韩非子 (Hàn Phi Tử)',
    era: 'Chiến Quốc',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '从前有一个农民，有一天看见一只兔子撞到树上死了。',
        pinyin: 'Cóngqián yǒu yí gè nóngmín, yǒu yì tiān kànjiàn yì zhī tùzi zhuàng dào shù shang sǐ le.',
        vi: 'Ngày xưa có một người nông dân, một hôm thấy con thỏ đâm vào gốc cây chết.',
      },
      {
        hanzi: '他很高兴，以为每天都能捡到兔子。',
        pinyin: 'Tā hěn gāoxìng, yǐwéi měitiān dōu néng jiǎndào tùzi.',
        vi: 'Ông rất vui, tưởng ngày nào cũng nhặt được thỏ.',
      },
      {
        hanzi: '从此他不再种地，天天坐在树旁边等。',
        pinyin: 'Cóngcǐ tā bú zài zhòng dì, tiāntiān zuò zài shù pángbiān děng.',
        vi: 'Từ đó ông không làm ruộng nữa, ngày ngày ngồi cạnh gốc cây chờ.',
      },
      {
        hanzi: '结果兔子没等到，地里的庄稼也荒了。',
        pinyin: 'Jiéguǒ tùzi méi děngdào, dì lǐ de zhuāngjia yě huāng le.',
        vi: 'Kết quả không đợi được thỏ, ruộng đồng cũng bỏ hoang.',
      },
    ],
    keyVocabulary: [
      { hanzi: '以为', pinyin: 'yǐwéi', meaningVi: 'tưởng rằng (mà thực tế không phải)' },
      { hanzi: '从此', pinyin: 'cóngcǐ', meaningVi: 'từ đó' },
      { hanzi: '结果', pinyin: 'jiéguǒ', meaningVi: 'kết quả' },
    ],
    culturalNoteVi:
      'Chê người chỉ trông vào may mắn, không chịu cố gắng, hoặc làm việc theo kinh nghiệm cũ mà không thay đổi.',
    comprehensionQuestion: {
      questionVi: 'Thành ngữ 守株待兔 phê phán điều gì?',
      options: ['Chờ may mắn mà không chịu làm', 'Làm việc quá chăm chỉ', 'Không biết bắt thỏ'],
      correctIndex: 0,
      explanationVi: 'Người nông dân bỏ ruộng để chờ may mắn lặp lại.',
    },
  },
  {
    id: 'lit-wang-yang-bu-lao',
    kind: 'idiom',
    hskLevel: 4,
    titleHanzi: '亡羊补牢',
    titlePinyin: 'Wáng yáng bǔ láo',
    titleVi: 'Mất cừu mới sửa chuồng',
    author: '战国策 (Chiến Quốc Sách)',
    era: 'Chiến Quốc',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '有个人养了几只羊。一天早上，他发现少了一只羊。',
        pinyin: 'Yǒu gè rén yǎng le jǐ zhī yáng. Yì tiān zǎoshang, tā fāxiàn shǎo le yì zhī yáng.',
        vi: 'Có người nuôi mấy con cừu. Một buổi sáng, anh ta thấy thiếu một con.',
      },
      {
        hanzi: '原来羊圈破了一个洞，狼从洞里钻进来把羊叼走了。',
        pinyin: 'Yuánlái yángjuàn pò le yí gè dòng, láng cóng dòng lǐ zuān jìnlai bǎ yáng diāozǒu le.',
        vi: 'Hóa ra chuồng cừu bị thủng một lỗ, sói chui vào tha cừu đi.',
      },
      {
        hanzi: '邻居劝他赶快修好羊圈，他说：“羊已经丢了，修还有什么用？”',
        pinyin: 'Línjū quàn tā gǎnkuài xiūhǎo yángjuàn, tā shuō: “Yáng yǐjīng diū le, xiū hái yǒu shénme yòng?”',
        vi: 'Hàng xóm khuyên anh sửa chuồng ngay, anh nói: “Cừu mất rồi, sửa còn ích gì?”',
      },
      {
        hanzi: '第二天又少了一只羊，他这才把洞补好，以后再也没丢过羊。',
        pinyin: 'Dì-èr tiān yòu shǎo le yì zhī yáng, tā zhè cái bǎ dòng bǔhǎo, yǐhòu zài yě méi diūguo yáng.',
        vi: 'Hôm sau lại mất một con, lúc đó anh mới vá lỗ, từ đó không mất cừu nữa.',
      },
    ],
    keyVocabulary: [
      { hanzi: '发现', pinyin: 'fāxiàn', meaningVi: 'phát hiện' },
      { hanzi: '原来', pinyin: 'yuánlái', meaningVi: 'hóa ra' },
      { hanzi: '赶快', pinyin: 'gǎnkuài', meaningVi: 'nhanh chóng' },
    ],
    culturalNoteVi:
      'Nghĩa tích cực: có sai sót mà kịp sửa thì vẫn chưa muộn. Người ta hay nói “亡羊补牢，为时未晚” (mất cừu sửa chuồng, chưa muộn).',
    comprehensionQuestion: {
      questionVi: 'Bài học của câu chuyện là gì?',
      options: ['Sai rồi kịp sửa vẫn chưa muộn', 'Không nên nuôi cừu', 'Nên nghe lời sói'],
      correctIndex: 0,
      explanationVi: 'Sau khi vá chuồng, người đó không mất cừu nữa.',
    },
  },
  {
    id: 'lit-jing-di-zhi-wa',
    kind: 'idiom',
    hskLevel: 5,
    titleHanzi: '井底之蛙',
    titlePinyin: 'Jǐng dǐ zhī wā',
    titleVi: 'Ếch ngồi đáy giếng',
    author: '庄子 (Trang Tử)',
    era: 'Chiến Quốc',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '一只青蛙住在一口废井里，它觉得自己的生活快乐极了。',
        pinyin: 'Yì zhī qīngwā zhù zài yì kǒu fèi jǐng lǐ, tā juéde zìjǐ de shēnghuó kuàilè jí le.',
        vi: 'Một con ếch sống trong cái giếng bỏ hoang, nó thấy cuộc sống của mình vui vô cùng.',
      },
      {
        hanzi: '有一天，一只海龟路过，青蛙请它下来看看井有多好。',
        pinyin: 'Yǒu yì tiān, yì zhī hǎiguī lùguò, qīngwā qǐng tā xiàlai kànkan jǐng yǒu duō hǎo.',
        vi: 'Một hôm có con rùa biển đi ngang, ếch mời rùa xuống xem giếng tuyệt thế nào.',
      },
      {
        hanzi: '海龟告诉它，大海宽得望不到边，深得看不到底。',
        pinyin: 'Hǎiguī gàosu tā, dàhǎi kuān de wàng bú dào biān, shēn de kàn bú dào dǐ.',
        vi: 'Rùa kể rằng biển rộng không nhìn thấy bờ, sâu không thấy đáy.',
      },
      {
        hanzi: '青蛙听了，才知道自己看到的天地太小了。',
        pinyin: 'Qīngwā tīng le, cái zhīdào zìjǐ kàndào de tiāndì tài xiǎo le.',
        vi: 'Ếch nghe xong mới biết thế giới mình thấy quá nhỏ.',
      },
    ],
    keyVocabulary: [
      { hanzi: '青蛙', pinyin: 'qīngwā', meaningVi: 'con ếch' },
      { hanzi: '宽', pinyin: 'kuān', meaningVi: 'rộng' },
      { hanzi: '深', pinyin: 'shēn', meaningVi: 'sâu' },
    ],
    culturalNoteVi:
      'Tiếng Việt cũng có câu “Ếch ngồi đáy giếng” cùng nghĩa: chê người hiểu biết hẹp mà tưởng mình biết nhiều.',
    comprehensionQuestion: {
      questionVi: 'Thành ngữ này dùng để nói về ai?',
      options: ['Người hiểu biết hạn hẹp', 'Người thích bơi lội', 'Người sống gần biển'],
      correctIndex: 0,
      explanationVi: 'Con ếch chỉ thấy bầu trời bằng miệng giếng.',
    },
  },
  {
    id: 'lit-zi-xiang-mao-dun',
    kind: 'idiom',
    hskLevel: 5,
    titleHanzi: '自相矛盾',
    titlePinyin: 'Zì xiāng máodùn',
    titleVi: 'Tự mâu thuẫn',
    author: '韩非子 (Hàn Phi Tử)',
    era: 'Chiến Quốc',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '有个人在市场上卖矛和盾。',
        pinyin: 'Yǒu gè rén zài shìchǎng shang mài máo hé dùn.',
        vi: 'Có người bán giáo và khiên ở chợ.',
      },
      {
        hanzi: '他先说：“我的盾非常坚固，什么东西都刺不破。”',
        pinyin: 'Tā xiān shuō: “Wǒ de dùn fēicháng jiāngù, shénme dōngxi dōu cì bú pò.”',
        vi: 'Ông nói trước: “Khiên của tôi rất chắc, không gì đâm thủng được.”',
      },
      {
        hanzi: '又说：“我的矛非常锋利，什么东西都刺得破。”',
        pinyin: 'Yòu shuō: “Wǒ de máo fēicháng fēnglì, shénme dōngxi dōu cì de pò.”',
        vi: 'Lại nói: “Giáo của tôi rất sắc, cái gì cũng đâm thủng được.”',
      },
      {
        hanzi: '有人问：“用你的矛刺你的盾，会怎么样？”他回答不出来。',
        pinyin: 'Yǒu rén wèn: “Yòng nǐ de máo cì nǐ de dùn, huì zěnmeyàng?” Tā huídá bù chūlái.',
        vi: 'Có người hỏi: “Lấy giáo của ông đâm khiên của ông thì sao?” Ông không trả lời được.',
      },
    ],
    keyVocabulary: [
      { hanzi: '矛盾', pinyin: 'máodùn', meaningVi: 'mâu thuẫn (vốn là giáo và khiên)' },
      { hanzi: '坚固', pinyin: 'jiāngù', meaningVi: 'chắc chắn' },
      { hanzi: '回答', pinyin: 'huídá', meaningVi: 'trả lời' },
    ],
    culturalNoteVi:
      'Từ 矛盾 (mâu thuẫn) trong tiếng Trung và tiếng Việt đều bắt nguồn từ câu chuyện này. Đây là ví dụ hay để thấy từ Hán Việt hình thành từ điển tích.',
    comprehensionQuestion: {
      questionVi: 'Vì sao người bán hàng không trả lời được?',
      options: ['Hai lời quảng cáo của ông trái ngược nhau', 'Ông không nghe rõ câu hỏi', 'Ông đã bán hết hàng'],
      correctIndex: 0,
      explanationVi: 'Khiên “không gì đâm thủng” và giáo “đâm thủng mọi thứ” không thể cùng đúng.',
    },
  },
  {
    id: 'lit-sai-weng-shi-ma',
    kind: 'idiom',
    hskLevel: 6,
    titleHanzi: '塞翁失马',
    titlePinyin: 'Sài wēng shī mǎ',
    titleVi: 'Tái ông mất ngựa',
    author: '淮南子 (Hoài Nam Tử)',
    era: 'Đời Hán',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '边塞住着一位老人，有一天他的马跑丢了，邻居都来安慰他。',
        pinyin: 'Biānsài zhùzhe yí wèi lǎorén, yǒu yì tiān tā de mǎ pǎodiū le, línjū dōu lái ānwèi tā.',
        vi: 'Ở vùng biên ải có một ông lão, một hôm ngựa của ông chạy mất, hàng xóm đến an ủi.',
      },
      {
        hanzi: '老人说：“这未必是坏事。”几个月后，马带着一匹好马回来了。',
        pinyin: 'Lǎorén shuō: “Zhè wèibì shì huàishì.” Jǐ gè yuè hòu, mǎ dàizhe yì pǐ hǎo mǎ huílai le.',
        vi: 'Ông nói: “Chưa chắc đã là chuyện xấu.” Vài tháng sau, ngựa dẫn về thêm một con ngựa tốt.',
      },
      {
        hanzi: '后来他的儿子骑这匹马，摔断了腿。',
        pinyin: 'Hòulái tā de érzi qí zhè pǐ mǎ, shuāiduàn le tuǐ.',
        vi: 'Sau đó con trai ông cưỡi con ngựa ấy, ngã gãy chân.',
      },
      {
        hanzi: '不久发生战争，年轻人都要去打仗，他的儿子因为腿伤留了下来。',
        pinyin: 'Bùjiǔ fāshēng zhànzhēng, niánqīngrén dōu yào qù dǎzhàng, tā de érzi yīnwèi tuǐ shāng liú le xiàlai.',
        vi: 'Không lâu sau có chiến tranh, thanh niên đều phải ra trận, con ông nhờ chân bị thương nên được ở lại.',
      },
    ],
    keyVocabulary: [
      { hanzi: '安慰', pinyin: 'ānwèi', meaningVi: 'an ủi' },
      { hanzi: '未必', pinyin: 'wèibì', meaningVi: 'chưa chắc' },
      { hanzi: '战争', pinyin: 'zhànzhēng', meaningVi: 'chiến tranh' },
    ],
    culturalNoteVi:
      'Câu đầy đủ là “塞翁失马，焉知非福” (Tái ông mất ngựa, biết đâu chẳng phải phúc). Tiếng Việt cũng dùng “Tái ông thất mã” với cùng ý: họa và phúc có thể đổi chỗ cho nhau.',
    comprehensionQuestion: {
      questionVi: 'Câu chuyện muốn nói điều gì?',
      options: ['Chuyện xấu có thể thành chuyện tốt và ngược lại', 'Không nên nuôi ngựa', 'Người già luôn nói đúng'],
      correctIndex: 0,
      explanationVi: 'Mất ngựa thành được ngựa, được ngựa thành gãy chân, gãy chân lại thoát ra trận.',
    },
  },

  /* ------------------------------------------------------- Văn cổ */
  {
    id: 'lit-lunyu-xue-er',
    kind: 'essay',
    hskLevel: 6,
    titleHanzi: '论语 · 选读',
    titlePinyin: 'Lúnyǔ · Xuǎndú',
    titleVi: 'Luận Ngữ (trích)',
    author: '孔子及其弟子 (Khổng Tử và học trò)',
    era: 'Xuân Thu',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '学而时习之，不亦说乎？',
        pinyin: 'Xué ér shí xí zhī, bú yì yuè hū?',
        vi: 'Học rồi thường xuyên ôn luyện, chẳng phải là vui sao?',
      },
      {
        hanzi: '有朋自远方来，不亦乐乎？',
        pinyin: 'Yǒu péng zì yuǎnfāng lái, bú yì lè hū?',
        vi: 'Có bạn từ phương xa đến, chẳng phải là vui sao?',
      },
      {
        hanzi: '温故而知新，可以为师矣。',
        pinyin: 'Wēn gù ér zhī xīn, kěyǐ wéi shī yǐ.',
        vi: 'Ôn cái cũ mà biết thêm cái mới, có thể làm thầy được.',
      },
      {
        hanzi: '三人行，必有我师焉。',
        pinyin: 'Sān rén xíng, bì yǒu wǒ shī yān.',
        vi: 'Ba người cùng đi, ắt có người là thầy ta.',
      },
    ],
    keyVocabulary: [
      { hanzi: '复习', pinyin: 'fùxí', meaningVi: 'ôn tập (习 trong bài)' },
      { hanzi: '远方', pinyin: 'yuǎnfāng', meaningVi: 'phương xa' },
      { hanzi: '老师', pinyin: 'lǎoshī', meaningVi: 'thầy giáo (师 trong bài)' },
    ],
    culturalNoteVi:
      'Luận Ngữ ghi lời Khổng Tử và học trò. Chữ 说 trong câu đầu đọc là yuè, nghĩa như 悦 (vui). Câu “温故而知新” rất hợp với việc học ngoại ngữ: ôn lại bài cũ sẽ hiểu thêm điều mới.',
    comprehensionQuestion: {
      questionVi: '“温故而知新” khuyên người học điều gì?',
      options: ['Ôn bài cũ để hiểu thêm điều mới', 'Chỉ học bài mới, bỏ bài cũ', 'Đi du lịch để học'],
      correctIndex: 0,
      explanationVi: '温故: ôn cái cũ; 知新: biết cái mới.',
    },
  },
  {
    id: 'lit-xun-yin-zhe', kind: 'poem', hskLevel: 4,
    titleHanzi: '寻隐者不遇', titlePinyin: 'Xún Yǐnzhě Bù Yù', titleVi: 'Tìm người ở ẩn mà không gặp',
    author: '贾岛 (Giả Đảo)', era: 'Đời Đường', license: 'Public Domain',
    lines: [
      { hanzi: '松下问童子，', pinyin: 'Sōng xià wèn tóngzǐ,', vi: 'Dưới gốc thông, tôi hỏi chú bé,' },
      { hanzi: '言师采药去。', pinyin: 'yán shī cǎi yào qù.', vi: 'Em bảo thầy đã đi hái thuốc.' },
      { hanzi: '只在此山中，', pinyin: 'Zhǐ zài cǐ shān zhōng,', vi: 'Thầy ở ngay trong núi này thôi,' },
      { hanzi: '云深不知处。', pinyin: 'yún shēn bù zhī chù.', vi: 'Mây dày, em chẳng biết nơi đâu.' },
    ],
    keyVocabulary: [
      { hanzi: '隐者', pinyin: 'yǐnzhě', meaningVi: 'người ở ẩn' },
      { hanzi: '采药', pinyin: 'cǎi yào', meaningVi: 'hái thuốc' },
    ],
    culturalNoteVi: 'Sau chữ 问 (hỏi), ta chỉ nghe lời đáp của chú bé. Qua từng câu đáp, người đọc có thể tự hình dung khách vừa hỏi điều gì.',
    comprehensionQuestion: { questionVi: 'Chú bé biết chắc điều gì?', options: ['Thầy đang ở dưới gốc thông', 'Thầy đi hái thuốc trong núi', 'Thầy sẽ về trước trưa'], correctIndex: 1, explanationVi: '采药去 cho biết thầy đi hái thuốc. 此山 chỉ ngọn núi này, còn 不知处 nghĩa là chưa biết chỗ cụ thể.' },
  },
  {
    id: 'lit-tao-hua-yuan-opening', kind: 'essay', hskLevel: 6,
    titleHanzi: '桃花源记（节选）', titlePinyin: 'Táohuāyuán Jì (jiéxuǎn)', titleVi: 'Đào hoa nguyên ký (trích đoạn mở đầu)',
    author: '陶渊明 (Đào Uyên Minh)', era: 'Đông Tấn', license: 'Public Domain',
    lines: [
      { hanzi: '晋太元中，武陵人捕鱼为业。', pinyin: 'Jìn Tàiyuán zhōng, Wǔlíng rén bǔ yú wéi yè.', vi: 'Vào niên hiệu Thái Nguyên đời Tấn, có người ở Vũ Lăng sống bằng nghề đánh cá.' },
      { hanzi: '缘溪行，忘路之远近。', pinyin: 'Yuán xī xíng, wàng lù zhī yuǎnjìn.', vi: 'Men theo dòng suối, người ấy quên mất mình đã đi bao xa.' },
      { hanzi: '忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。', pinyin: 'Hū féng táohuā lín, jiā àn shù bǎi bù, zhōng wú zá shù, fāngcǎo xiānměi, luòyīng bīnfēn.', vi: 'Chợt gặp rừng đào trải dọc đôi bờ mấy trăm bước. Giữa rừng chẳng lẫn loài cây nào khác, cỏ thơm tươi đẹp, cánh hoa rơi lả tả.' },
    ],
    keyVocabulary: [
      { hanzi: '缘溪', pinyin: 'yuán xī', meaningVi: 'men theo dòng suối' },
      { hanzi: '落英', pinyin: 'luòyīng', meaningVi: 'hoa rụng, cánh hoa rơi' },
    ],
    culturalNoteVi: 'Trong câu 芳草鲜美, 鲜美 tả vẻ tươi đẹp của cỏ. Trong tiếng Trung hiện đại, từ này thường dùng để khen hương vị món ăn.',
    comprehensionQuestion: { questionVi: 'Chi tiết nào khiến rừng đào nổi bật khi nhìn từ dòng suối?', options: ['Đào mọc xen giữa rừng thông', 'Hoa chỉ nở trên một bờ', 'Đào trải dài hai bờ, chẳng lẫn cây khác'], correctIndex: 2, explanationVi: '夹岸 chỉ hai bên bờ suối, còn 中无杂树 nghĩa là trong rừng không lẫn cây khác.' },
  },
];
