/**
 * Thư viện Ngữ pháp HSK 1–6 chuẩn hóa bằng tiếng Việt cho 汉萌羊 HSK.
 *
 * Biên soạn độc lập, gắn từ khóa Hán tự để liên kết 2 chiều với kho Từ điển >127.000 mục từ:
 * - Khi người học tra một từ ngữ pháp (VD: 把, 被, 虽然, 越, 了, 得...), `WordDetailCard`
 *   tự động hiển thị điểm ngữ pháp tương ứng.
 * - Khi người học đọc Thư viện Ngữ pháp, bấm vào bất kỳ từ khóa Hán tự nào sẽ mở ngay
 *   thẻ tra từ tương ứng.
 */

export type GrammarCategory =
  | 'Trợ từ'
  | 'Câu đặc biệt'
  | 'Liên từ & Câu phức'
  | 'Bổ ngữ'
  | 'Phó từ & Thời gian'
  | 'So sánh & Mức độ';

export interface GrammarExample {
  zh: string;
  pinyin: string;
  vi: string;
}

export interface GrammarMistakeNote {
  wrong: string;
  right: string;
  note: string;
}

export interface GrammarPoint {
  id: string;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  category: GrammarCategory;
  title: string;
  pattern: string;
  /** Các từ khóa chữ Hán để liên kết 2 chiều với Từ điển. */
  keywords: string[];
  explanationVi: string;
  examples: GrammarExample[];
  mistake?: GrammarMistakeNote;
}

export const GRAMMAR_CATEGORIES: GrammarCategory[] = [
  'Trợ từ',
  'Câu đặc biệt',
  'Liên từ & Câu phức',
  'Bổ ngữ',
  'Phó từ & Thời gian',
  'So sánh & Mức độ',
];

export const HSK_GRAMMAR_LIBRARY: GrammarPoint[] = [
  // ===================== HSK 1 (7 điểm) =====================
  {
    id: 'hsk1-shi',
    level: 1,
    category: 'Câu đặc biệt',
    title: 'Câu phán đoán với 是 (là)',
    pattern: 'Chủ ngữ + 是 / 不是 + Danh từ / Cụm danh từ',
    keywords: ['是', '不是'],
    explanationVi:
      'Dùng để nối chủ ngữ với danh từ chỉ thân phận, nghề nghiệp, quốc tịch. Không dùng 是 để nối trực tiếp với tính từ (khác với tiếng Việt).',
    examples: [
      { zh: '我是越南学生。', pinyin: 'Wǒ shì Yuènán xuésheng.', vi: 'Tôi là học sinh Việt Nam.' },
      { zh: '他不是老师，他是医生。', pinyin: 'Tā bú shì lǎoshī, tā shì yīshēng.', vi: 'Anh ấy không phải giáo viên, anh ấy là bác sĩ.' },
    ],
    mistake: {
      wrong: '今天是很热。',
      right: '今天很热。',
      note: 'Trước tính từ vị ngữ dùng phó từ mức độ (很, 非常…), không dùng 是.',
    },
  },
  {
    id: 'hsk1-de-possessive',
    level: 1,
    category: 'Trợ từ',
    title: 'Trợ từ kết cấu 的 (của / định ngữ)',
    pattern: 'Định ngữ (Người / Tính từ / Cụm từ) + 的 + Danh từ trung tâm',
    keywords: ['的'],
    explanationVi:
      'Đặt trước danh từ trung tâm (ngược trật tự tiếng Việt). Dùng biểu thị sở hữu hoặc tính chất miêu tả của sự vật.',
    examples: [
      { zh: '这是我的电脑。', pinyin: 'Zhè shì wǒ de diànnǎo.', vi: 'Đây là máy tính của tôi.' },
      { zh: '这是一本很好的词典。', pinyin: 'Zhè shì yì běn hěn hǎo de cídiǎn.', vi: 'Đây là một cuốn từ điển rất hay.' },
    ],
    mistake: {
      wrong: '电脑的我',
      right: '我的电脑',
      note: 'Định ngữ tiếng Trung luôn đứng TRƯỚC danh từ trung tâm.',
    },
  },
  {
    id: 'hsk1-zai-location',
    level: 1,
    category: 'Phó từ & Thời gian',
    title: 'Giới từ 在 chỉ địa điểm hành động',
    pattern: 'Chủ ngữ + 在 + Địa điểm + Động từ (+ Tân ngữ)',
    keywords: ['在'],
    explanationVi:
      'Khác với tiếng Việt (làm gì Ở ĐÂU), tiếng Trung đặt cụm “在 + địa điểm” TRƯỚC động từ chính.',
    examples: [
      { zh: '我在家学习汉语。', pinyin: 'Wǒ zài jiā xuéxí Hànyǔ.', vi: 'Tôi học tiếng Trung ở nhà.' },
      { zh: '他们在图书馆看书。', pinyin: 'Tāmen zài túshūguǎn kàn shū.', vi: 'Họ đọc sách ở thư viện.' },
    ],
    mistake: {
      wrong: '我学习汉语在家。',
      right: '我在家学习汉语。',
      note: 'Trạng ngữ địa điểm 在 + Nơi chốn đứng trước động từ.',
    },
  },
  {
    id: 'hsk1-le-completed',
    level: 1,
    category: 'Trợ từ',
    title: 'Trợ từ động thái 了 (hoàn thành / biến đổi)',
    pattern: 'Chủ ngữ + Động từ + 了 + Tân ngữ  |  Câu + 了',
    keywords: ['了'],
    explanationVi:
      'Đặt sau động từ biểu thị hành động đã hoàn thành; đặt cuối câu biểu thị trạng thái mới xuất hiện hoặc thay đổi.',
    examples: [
      { zh: '昨天我买了一本书。', pinyin: 'Zuótiān wǒ mǎi le yì běn shū.', vi: 'Hôm qua tôi đã mua một quyển sách.' },
      { zh: '下雨了，快回家吧！', pinyin: 'Xià yǔ le, kuài huí jiā ba!', vi: 'Trời mưa rồi, mau về nhà thôi!' },
    ],
    mistake: {
      wrong: '昨天我没买了书。',
      right: '昨天我没买书。',
      note: 'Khi phủ định quá khứ bằng 没 / 没有 thì KHÔNG dùng 了 sau động từ.',
    },
  },
  {
    id: 'hsk1-you-exist',
    level: 1,
    category: 'Câu đặc biệt',
    title: 'Câu chữ 有 (có / tồn tại)',
    pattern: 'Chủ ngữ / Địa điểm + 有 / 没有 + Danh từ',
    keywords: ['有', '没有'],
    explanationVi:
      'Biểu thị sự sở hữu hoặc sự tồn tại ở một địa điểm. Phủ định của 有 luôn là 没有 (không dùng 不有).',
    examples: [
      { zh: '桌子上有两台电脑。', pinyin: 'Zhuōzi shàng yǒu liǎng tái diànnǎo.', vi: 'Trên bàn có hai chiếc máy tính.' },
      { zh: '我没有时间去商店。', pinyin: 'Wǒ méiyǒu shíjiān qù shāngdiàn.', vi: 'Tôi không có thời gian đi cửa hàng.' },
    ],
  },
  {
    id: 'hsk1-ma-ne',
    level: 1,
    category: 'Trợ từ',
    title: 'Trợ từ nghi vấn 吗 và 呢',
    pattern: 'Câu trần thuật + 吗？  |  Danh từ / Đại từ + 呢？',
    keywords: ['吗', '呢'],
    explanationVi:
      '吗 biến câu trần thuật thành câu hỏi Có/Không. 呢 dùng hỏi lại ngắn gọn (“còn… thì sao?”) hoặc hỏi vị trí (“… đâu rồi?”).',
    examples: [
      { zh: '你喜欢喝茶吗？', pinyin: 'Nǐ xǐhuan hē chá ma?', vi: 'Bạn có thích uống trà không?' },
      { zh: '我很好，你呢？', pinyin: 'Wǒ hěn hǎo, nǐ ne?', vi: 'Tôi rất khỏe, còn bạn thì sao?' },
    ],
  },
  {
    id: 'hsk1-hui-neng',
    level: 1,
    category: 'Phó từ & Thời gian',
    title: 'Động từ năng nguyện 会 và 能',
    pattern: 'Chủ ngữ + 会 / 能 + Động từ (+ Tân ngữ)',
    keywords: ['会', '能'],
    explanationVi:
      '会 nhấn mạnh kỹ năng học được (biết làm gì) hoặc dự đoán tương lai (sẽ). 能 nhấn mạnh khả năng khách quan hoặc sự cho phép (có thể).',
    examples: [
      { zh: '我会说一点儿汉语。', pinyin: 'Wǒ huì shuō yìdiǎnr Hànyǔ.', vi: 'Tôi biết nói một chút tiếng Trung.' },
      { zh: '这里能拍照吗？', pinyin: 'Zhèlǐ néng pāizhào ma?', vi: 'Ở đây có thể chụp ảnh không?' },
    ],
  },

  // ===================== HSK 2 (7 điểm) =====================
  {
    id: 'hsk2-bi-compare',
    level: 2,
    category: 'So sánh & Mức độ',
    title: 'Câu so sánh hơn với 比',
    pattern: 'A + 比 + B + Tính từ (+ 一点儿 / 得多 / Cụm số lượng)',
    keywords: ['比', '得多', '一点儿'],
    explanationVi:
      'So sánh A hơn B về một đặc điểm. Không dùng 很 / 非常 trước tính từ; muốn nhấn mạnh mức độ thì đặt 一点儿 hoặc 得多 sau tính từ.',
    examples: [
      { zh: '今天比昨天暖和得多。', pinyin: 'Jīntiān bǐ zuótiān nuǎnhuo de duō.', vi: 'Hôm nay ấm hơn hôm qua nhiều.' },
      { zh: '哥哥比我高五厘米。', pinyin: 'Gēge bǐ wǒ gāo wǔ límǐ.', vi: 'Anh trai cao hơn tôi 5 cm.' },
    ],
    mistake: {
      wrong: '今天比昨天很热。',
      right: '今天比昨天热得多。',
      note: 'Trong câu chữ 比 không thêm 很 / 非常 trước tính từ.',
    },
  },
  {
    id: 'hsk2-de-complement',
    level: 2,
    category: 'Bổ ngữ',
    title: 'Bổ ngữ trạng thái với 得',
    pattern: 'Chủ ngữ + (Động từ + Tân ngữ) + Động từ + 得 + Phó từ + Tính từ',
    keywords: ['得'],
    explanationVi:
      'Miêu tả mức độ hoặc trạng thái thực hiện hành động. Nếu động từ có tân ngữ, cần lặp lại động từ hoặc đưa tân ngữ lên trước.',
    examples: [
      { zh: '他说汉语说得很流利。', pinyin: 'Tā shuō Hànyǔ shuō de hěn liúlì.', vi: 'Anh ấy nói tiếng Trung rất lưu loát.' },
      { zh: '你今天起得真早！', pinyin: 'Nǐ jīntiān qǐ de zhēn zǎo!', vi: 'Hôm nay bạn dậy thật sớm!' },
    ],
  },
  {
    id: 'hsk2-zhe-state',
    level: 2,
    category: 'Trợ từ',
    title: 'Trợ từ động thái 着 (trạng thái duy trì)',
    pattern: 'Động từ + 着 (+ Tân ngữ)',
    keywords: ['着'],
    explanationVi:
      'Biểu thị trạng thái đang duy trì liên tục (cửa đang mở, đang mặc áo, trên tường đang treo tranh) hoặc hành động đi kèm.',
    examples: [
      { zh: '门开着，请进吧。', pinyin: 'Mén kāi zhe, qǐng jìn ba.', vi: 'Cửa đang mở, mời vào.' },
      { zh: '她笑着对我说再见。', pinyin: 'Tā xiào zhe duì wǒ shuō zàijiàn.', vi: 'Cô ấy mỉm cười nói tạm biệt tôi.' },
    ],
  },
  {
    id: 'hsk2-guo-experience',
    level: 2,
    category: 'Trợ từ',
    title: 'Trợ từ động thái 过 (từng trải nghiệm)',
    pattern: 'Chủ ngữ + Động từ + 过 + Tân ngữ  |  Phủ định: 没 + Động từ + 过',
    keywords: ['过'],
    explanationVi:
      'Nhấn mạnh trải nghiệm từng xảy ra trong quá khứ (đã từng…). Khi phủ định bằng 没 vẫn GIỮ LẠI 过.',
    examples: [
      { zh: '我去过两次北京。', pinyin: 'Wǒ qù guo liǎng cì Běijīng.', vi: 'Tôi đã từng đến Bắc Kinh hai lần.' },
      { zh: '我没吃过这道菜。', pinyin: 'Wǒ méi chī guo zhè dào cài.', vi: 'Tôi chưa từng ăn món này.' },
    ],
  },
  {
    id: 'hsk2-yinwei-suoyi',
    level: 2,
    category: 'Liên từ & Câu phức',
    title: 'Cấu trúc nhân quả 因为…所以…',
    pattern: '因为 + Nguyên nhân，所以 + Kết quả',
    keywords: ['因为', '所以'],
    explanationVi:
      'Biểu thị quan hệ nguyên nhân – kết quả (“Bởi vì… cho nên…”). Có thể dùng cả cặp hoặc chỉ dùng một vế.',
    examples: [
      { zh: '因为下大雨，所以我们没去公园。', pinyin: 'Yīnwèi xià dà yǔ, suǒyǐ wǒmen méi qù gōngyuán.', vi: 'Vì trời mưa to nên chúng tôi không đi công viên.' },
      { zh: '他很努力，所以成绩提高得很快。', pinyin: 'Tā hěn nǔlì, suǒyǐ chéngjì tígāo de hěn kuài.', vi: 'Cậu ấy rất chăm chỉ nên thành tích tiến bộ rất nhanh.' },
    ],
  },
  {
    id: 'hsk2-suiran-danshi',
    level: 2,
    category: 'Liên từ & Câu phức',
    title: 'Cấu trúc chuyển ngoặt 虽然…但是…',
    pattern: '虽然 + Vế nhượng bộ，但是 / 可是 + Vế tương phản',
    keywords: ['虽然', '但是', '可是'],
    explanationVi:
      'Biểu thị ý đối lập “Tuy rằng… nhưng mà…”. Trong tiếng Trung thường giữ đủ cả 虽然 và 但是 trong cùng một câu.',
    examples: [
      { zh: '汉字虽然有点儿难，但是很有意思。', pinyin: 'Hànzì suīrán yǒudiǎnr nán, dànshì hěn yǒu yìsi.', vi: 'Chữ Hán tuy hơi khó nhưng rất thú vị.' },
      { zh: '虽然已经很晚了，可是他还在工作。', pinyin: 'Suīrán yǐjīng hěn wǎn le, kěshì tā hái zài gōngzuò.', vi: 'Tuy đã rất muộn rồi nhưng anh ấy vẫn đang làm việc.' },
    ],
  },
  {
    id: 'hsk2-kuaiyao-le',
    level: 2,
    category: 'Phó từ & Thời gian',
    title: 'Sắp sửa xảy ra: 快要 / 要…了',
    pattern: 'Chủ ngữ + 快要 / 就要 / 快 + Động từ / Tính từ + 了',
    keywords: ['快要', '就要', '快'],
    explanationVi:
      'Diễn tả sự việc sắp diễn ra trong thời gian rất gần. Nếu trong câu có mốc thời gian cụ thể thì dùng 就要…了 (không dùng 快要).',
    examples: [
      { zh: '春天快要到了，天气越来越暖和。', pinyin: 'Chūntiān kuàiyào dào le, tiānqì yuèláiyuè nuǎnhuo.', vi: 'Mùa xuân sắp đến rồi, thời tiết ngày càng ấm áp.' },
      { zh: '下星期我们就要考试了。', pinyin: 'Xià xīngqī wǒmen jiùyào kǎoshì le.', vi: 'Tuần sau chúng tôi sắp thi rồi.' },
    ],
  },

  // ===================== HSK 3 (7 điểm) =====================
  {
    id: 'hsk3-ba-sentence',
    level: 3,
    category: 'Câu đặc biệt',
    title: 'Câu chữ 把 (tác động làm thay đổi đối tượng)',
    pattern: 'Chủ ngữ + 把 + Tân ngữ xác định + Động từ + Thành phần khác (了/bổ ngữ)',
    keywords: ['把'],
    explanationVi:
      'Nhấn mạnh chủ ngữ xử lý, di chuyển hoặc làm thay đổi trạng thái của tân ngữ xác định. Sau động từ BẮT BUỘC có thành phần khác (bổ ngữ kết quả, xu hướng, 了, 着…).',
    examples: [
      { zh: '请把空调打开一下。', pinyin: 'Qǐng bǎ kōngtiáo dǎkāi yíxià.', vi: 'Làm ơn bật điều hòa lên một chút.' },
      { zh: '我已经把今天的作业写完了。', pinyin: 'Wǒ yǐjīng bǎ jīntiān de zuòyè xiě wán le.', vi: 'Tôi đã làm xong bài tập hôm nay rồi.' },
    ],
    mistake: {
      wrong: '我把书看。',
      right: '我把书看完了。',
      note: 'Động từ trong câu chữ 把 không được đứng trơ một mình; cần có bổ ngữ hoặc 了.',
    },
  },
  {
    id: 'hsk3-bei-passive',
    level: 3,
    category: 'Câu đặc biệt',
    title: 'Câu bị động với 被 / 让 / 叫',
    pattern: 'Đối tượng chịu tác động + 被 (+ Tác nhân) + Động từ + Thành phần khác',
    keywords: ['被', '让', '叫'],
    explanationVi:
      'Diễn tả câu bị động (“bị / được ai đó làm gì”). Trong khẩu ngữ thường dùng 让 / 叫 (phải có tác nhân); 被 có thể lược bỏ tác nhân.',
    examples: [
      { zh: '我的自行车被弟弟骑走了。', pinyin: 'Wǒ de zìxíngchē bèi dìdi qí zǒu le.', vi: 'Xe đạp của tôi bị em trai đi mất rồi.' },
      { zh: '手机被修好了。', pinyin: 'Shǒujī bèi xiūhǎo le.', vi: 'Điện thoại đã được sửa xong rồi.' },
    ],
  },
  {
    id: 'hsk3-yue-yue',
    level: 3,
    category: 'So sánh & Mức độ',
    title: 'Cấu trúc tăng tiến 越 A 越 B & 越来越',
    pattern: '越 + Động từ/Tính từ 1 + 越 + Tính từ/Động từ 2  |  越来越 + Tính từ',
    keywords: ['越', '越来越'],
    explanationVi:
      '“Càng… càng…” diễn tả hai sự biến đổi tỉ lệ thuận; “越来越…” diễn tả mức độ tăng dần theo thời gian.',
    examples: [
      { zh: '汉语越学越有意思。', pinyin: 'Hànyǔ yuè xué yuè yǒu yìsi.', vi: 'Tiếng Trung càng học càng thú vị.' },
      { zh: '你的发音越来越标准了。', pinyin: 'Nǐ de fāyīn yuèláiyuè biāozhǔn le.', vi: 'Phát âm của bạn ngày càng chuẩn rồi.' },
    ],
  },
  {
    id: 'hsk3-yibian-yibian',
    level: 3,
    category: 'Liên từ & Câu phức',
    title: 'Hành động song song 一边…一边…',
    pattern: 'Chủ ngữ + 一边 + Động từ 1，一边 + Động từ 2',
    keywords: ['一边'],
    explanationVi:
      'Diễn tả hai hành động do cùng một chủ thể thực hiện đồng thời (“vừa… vừa…”).',
    examples: [
      { zh: '他喜欢一边听音乐一边写作业。', pinyin: 'Tā xǐhuan yìbiān tīng yīnyuè yìbiān xiě zuòyè.', vi: 'Cậu ấy thích vừa nghe nhạc vừa làm bài tập.' },
      { zh: '我们一边喝咖啡一边聊天吧。', pinyin: 'Wǒmen yìbiān hē kāfēi yìbiān liáotiān ba.', vi: 'Chúng ta vừa uống cà phê vừa trò chuyện nhé.' },
    ],
  },
  {
    id: 'hsk3-chuzhong-complement',
    level: 3,
    category: 'Bổ ngữ',
    title: 'Bổ ngữ kết quả (完, 懂, 见, 好, 错)',
    pattern: 'Động từ + Bổ ngữ kết quả (完 / 懂 / 清楚 / 错 / 好…)',
    keywords: ['完', '懂', '清楚', '见'],
    explanationVi:
      'Gắn trực tiếp sau động từ để nêu rõ kết quả đạt được của hành động (xem xong 看完, nghe hiểu 听懂, viết sai 写错).',
    examples: [
      { zh: '老师讲的语法我都听懂了。', pinyin: 'Lǎoshī jiǎng de yǔfǎ wǒ dōu tīng dǒng le.', vi: 'Ngữ pháp cô giáo giảng tôi đều nghe hiểu rồi.' },
      { zh: '对不起，我写错了一个字。', pinyin: 'Duìbuqǐ, wǒ xiě cuò le yí ge zì.', vi: 'Xin lỗi, tôi viết nhầm một chữ rồi.' },
    ],
  },
  {
    id: 'hsk3-jiu-cai',
    level: 3,
    category: 'Phó từ & Thời gian',
    title: 'Phân biệt phó từ 就 (sớm/nhanh) và 才 (muộn/chậm)',
    pattern: 'Thời gian + 就 + Động từ + 了  |  Thời gian + 才 + Động từ',
    keywords: ['就', '才'],
    explanationVi:
      '就 biểu thị người nói thấy sự việc xảy ra sớm, nhanh, dễ dàng; 才 biểu thị muộn, chậm hoặc mất nhiều công sức (câu dùng 才 thường không thêm 了 cuối câu).',
    examples: [
      { zh: '他七点就到教室了。', pinyin: 'Tā qī diǎn jiù dào jiàoshì le.', vi: '7 giờ cậu ấy đã đến lớp rồi (sớm).' },
      { zh: '他九点才来上班。', pinyin: 'Tā jiǔ diǎn cái lái shàngbān.', vi: '9 giờ anh ấy mới đến đi làm (muộn).' },
    ],
  },
  {
    id: 'hsk3-chule-yiwai',
    level: 3,
    category: 'Liên từ & Câu phức',
    title: 'Cấu trúc 除了…以外，还 / 都…',
    pattern: '除了 + A (+ 以外)，还 / 也 + B (bao gồm)  |  除了 + A (+ 以外)，都 + B (loại trừ)',
    keywords: ['除了', '以外'],
    explanationVi:
      'Đi với 还 / 也 mang nghĩa bổ sung (“ngoài A ra còn có B”); đi với 都 mang nghĩa loại trừ (“ngoại trừ A ra thì tất cả đều…”).',
    examples: [
      { zh: '除了汉语以外，她还会说英语。', pinyin: 'Chúle Hànyǔ yǐwài, tā hái huì shuō Yīngyǔ.', vi: 'Ngoài tiếng Trung ra, cô ấy còn biết nói tiếng Anh.' },
      { zh: '除了小王，大家都来了。', pinyin: 'Chúle Xiǎo Wáng, dàjiā dōu lái le.', vi: 'Trừ Tiểu Vương ra, mọi người đều đã đến.' },
    ],
  },

  // ===================== HSK 4 (7 điểm) =====================
  {
    id: 'hsk4-budan-erqie',
    level: 4,
    category: 'Liên từ & Câu phức',
    title: 'Câu phức tăng tiến 不但…而且…',
    pattern: 'Chủ ngữ + 不但 + A，而且 + B  |  不但 + Chủ ngữ 1 + A，而且 + Chủ ngữ 2 + B',
    keywords: ['不但', '而且', '不仅'],
    explanationVi:
      '“Không những… mà còn…”. Lưu ý vị trí chủ ngữ: cùng 1 chủ ngữ thì chủ ngữ đứng TRƯỚC 不但; hai chủ ngữ khác nhau thì mỗi chủ ngữ đứng SAU liên từ.',
    examples: [
      { zh: '这家餐厅不但菜好吃，而且服务也很热情。', pinyin: 'Zhè jiā cāntīng búdàn cài hǎochī, érqiě fúwù yě hěn rèqíng.', vi: 'Nhà hàng này không những đồ ăn ngon mà phục vụ cũng rất nhiệt tình.' },
      { zh: '他不仅会写汉字，而且写得很漂亮。', pinyin: 'Tā bùjǐn huì xiě Hànzì, érqiě xiě de hěn piàoliang.', vi: 'Cậu ấy không chỉ biết viết chữ Hán mà còn viết rất đẹp.' },
    ],
  },
  {
    id: 'hsk4-zhiyao-jiu',
    level: 4,
    category: 'Liên từ & Câu phức',
    title: 'Điều kiện đủ 只要…就… vs Điều kiện cần 只有…才…',
    pattern: '只要 + Điều kiện đủ，就 + Kết quả  |  只有 + Điều kiện duy nhất，才 + Kết quả',
    keywords: ['只要', '只有'],
    explanationVi:
      '只要…就… (“Chỉ cần… là sẽ…”) nhấn mạnh điều kiện dễ đạt; 只有…才… (“Chỉ có… thì mới…”) nhấn mạnh điều kiện duy nhất bắt buộc.',
    examples: [
      { zh: '只要每天坚持练习，就能提高汉语水平。', pinyin: 'Zhǐyào měitiān jiānchí liànxí, jiù néng tígāo Hànyǔ shuǐpíng.', vi: 'Chỉ cần kiên trì luyện tập mỗi ngày là có thể nâng cao trình độ tiếng Trung.' },
      { zh: '只有通过考试，才能拿到证书。', pinyin: 'Zhǐyǒu tōngguò kǎoshì, cái néng nádào zhèngshū.', vi: 'Chỉ khi vượt qua kỳ thi mới có thể nhận chứng chỉ.' },
    ],
  },
  {
    id: 'hsk4-jiran-jiu',
    level: 4,
    category: 'Liên từ & Câu phức',
    title: 'Suy luận từ sự thật đã biết 既然…就…',
    pattern: '既然 + Sự thật đã rõ，就 + Kết luận / Đề nghị',
    keywords: ['既然'],
    explanationVi:
      '“Đã / Nếu đã… thì…”. Dùng khi tiền đề là sự thật cả hai bên đều biết, từ đó đưa ra đề xuất hoặc kết luận hợp lý.',
    examples: [
      { zh: '既然下雨了，我们就改天再去爬山吧。', pinyin: 'Jìrán xià yǔ le, wǒmen jiù gǎitiān zài qù páshān ba.', vi: 'Đã mưa rồi thì chúng ta để hôm khác hẵng đi leo núi nhé.' },
      { zh: '既然决定报名，就要认真复习。', pinyin: 'Jìrán juédìng bàomíng, jiù yào rènzhēn fùxí.', vi: 'Đã quyết định đăng ký rồi thì phải ôn tập nghiêm túc.' },
    ],
  },
  {
    id: 'hsk4-buguan-dou',
    level: 4,
    category: 'Liên từ & Câu phức',
    title: 'Điều kiện vô điều kiện 不管 / 无论…都…',
    pattern: '不管 / 无论 + Đại từ nghi vấn / A 还是 B，都 / 也 + Kết quả không đổi',
    keywords: ['不管', '无论'],
    explanationVi:
      '“Bất kể / Dù cho… đều…”. Vế trước phải chứa lựa chọn hoặc đại từ nghi vấn (什么, 怎么, 多么, 还是…).',
    examples: [
      { zh: '不管遇到什么困难，我们都不要放弃。', pinyin: 'Bùguǎn yùdào shénme kùnnan, wǒmen dōu búyào fàngqì.', vi: 'Bất kể gặp khó khăn gì, chúng ta đều đừng bỏ cuộc.' },
      { zh: '无论天气好还是不好，他都坚持跑步。', pinyin: 'Wúlùn tiānqì hǎo háishi bù hǎo, tā dōu jiānchí pǎobù.', vi: 'Dù thời tiết đẹp hay xấu, anh ấy vẫn kiên trì chạy bộ.' },
    ],
  },
  {
    id: 'hsk4-jishi-ye',
    level: 4,
    category: 'Liên từ & Câu phức',
    title: 'Giả thiết nhượng bộ 即使…也…',
    pattern: '即使 + Giả thiết cực đoan，也 + Kết quả không thay đổi',
    keywords: ['即使', '哪怕'],
    explanationVi:
      '“Cho dù / Ngay cả khi… cũng…”. Vế trước thường là tình huống giả định chưa xảy ra.',
    examples: [
      { zh: '即使工作再忙，也要注意身体。', pinyin: 'Jíshǐ gōngzuò zài máng, yě yào zhùyì shēntǐ.', vi: 'Cho dù công việc bận đến mấy cũng phải giữ gìn sức khỏe.' },
      { zh: '即使失败了，我也不会后悔。', pinyin: 'Jíshǐ shībài le, wǒ yě búhuì hòuhuǐ.', vi: 'Ngay cả khi thất bại, tôi cũng sẽ không hối hận.' },
    ],
  },
  {
    id: 'hsk4-de-potential',
    level: 4,
    category: 'Bổ ngữ',
    title: 'Bổ ngữ khả năng V 得 C / V 不 C',
    pattern: 'Động từ + 得 / 不 + Bổ ngữ kết quả hoặc xu hướng (完 / 懂 / 了 / 起…)',
    keywords: ['得了', '不了', '看得懂', '听不懂'],
    explanationVi:
      'Biểu thị có khả năng hay không thể đạt được kết quả của hành động (听得懂 nghe hiểu được, 买不起 không mua nổi, 吃不完 không ăn hết nổi).',
    examples: [
      { zh: '这本中文小说我基本看得懂。', pinyin: 'Zhè běn Zhōngwén xiǎoshuō wǒ jīběn kàn de dǒng.', vi: 'Cuốn tiểu thuyết tiếng Trung này cơ bản tôi đọc hiểu được.' },
      { zh: '这么多生词，一天背不完。', pinyin: 'Zhème duō shēngcí, yì tiān bèi bu wán.', vi: 'Nhiều từ mới thế này, một ngày không học thuộc hết nổi.' },
    ],
  },
  {
    id: 'hsk4-nandao',
    level: 4,
    category: 'Phó từ & Thời gian',
    title: 'Câu hỏi tu từ với 难道…吗？',
    pattern: '难道 + Mệnh đề + (吗)？',
    keywords: ['难道'],
    explanationVi:
      '“Chẳng lẽ… sao?”. Dùng để nhấn mạnh sự ngạc nhiên hoặc khẳng định mạnh mẽ điều ngược lại.',
    examples: [
      { zh: '难道你忘了今天的约会吗？', pinyin: 'Nándào nǐ wàng le jīntiān de yuēhuì ma?', vi: 'Chẳng lẽ bạn quên cuộc hẹn hôm nay rồi sao?' },
      { zh: '这么简单的题，难道你不会做？', pinyin: 'Zhème jiǎndān de tí, nándào nǐ búhuì zuò?', vi: 'Câu dễ thế này chẳng lẽ bạn không làm được?' },
    ],
  },

  // ===================== HSK 5 (7 điểm) =====================
  {
    id: 'hsk5-zhisuoyi-shiyinwei',
    level: 5,
    category: 'Liên từ & Câu phức',
    title: 'Nhấn mạnh nguyên nhân 之所以…是因为…',
    pattern: 'Chủ ngữ + 之所以 + Kết quả，是因为 + Nguyên nhân cốt lõi',
    keywords: ['之所以', '是因为'],
    explanationVi:
      '“Sở dĩ… là bởi vì…”. Đưa kết quả lên trước để nhấn mạnh lý do đứng sau, thường dùng trong văn viết và diễn thuyết.',
    examples: [
      { zh: '他之所以进步这么快，是因为每天都坚持复习。', pinyin: 'Tā zhīsuǒyǐ jìnbù zhème kuài, shì yīnwèi měitiān dōu jiānchí fùxí.', vi: 'Anh ấy sở dĩ tiến bộ nhanh như vậy là vì ngày nào cũng kiên trì ôn tập.' },
      { zh: '我们之所以选择这个方案，是因为它最省时间。', pinyin: 'Wǒmen zhīsuǒyǐ xuǎnzé zhège fāng’àn, shì yīnwèi tā zuì shěng shíjiān.', vi: 'Sở dĩ chúng tôi chọn phương án này là vì nó tiết kiệm thời gian nhất.' },
    ],
  },
  {
    id: 'hsk5-yuqi-buru',
    level: 5,
    category: 'So sánh & Mức độ',
    title: 'So sánh lựa chọn 与其…不如…',
    pattern: '与其 + Phương án kém hơn，不如 + Phương án tốt hơn',
    keywords: ['与其', '不如'],
    explanationVi:
      '“Thà rằng / Thay vì A, chi bằng B”. Khẳng định lựa chọn vế sau tối ưu hơn vế trước.',
    examples: [
      { zh: '与其死记硬背，不如结合例句来记单词。', pinyin: 'Yǔqí sǐjì-yìngbèi, bùrú jiéhé lìjù lái jì dāncí.', vi: 'Thay vì học vẹt, chi bằng kết hợp câu ví dụ để nhớ từ vựng.' },
      { zh: '与其在家无聊，不如出去散散步。', pinyin: 'Yǔqí zài jiā wúliáo, bùrú chūqù sànsan bù.', vi: 'Thay vì ở nhà chán nản, chi bằng ra ngoài đi dạo.' },
    ],
  },
  {
    id: 'hsk5-ningke-yebu',
    level: 5,
    category: 'Liên từ & Câu phức',
    title: 'Thái độ kiên quyết 宁可…也不…',
    pattern: '宁可 + Chấp nhận thiệt thòi A，也不 + Kiên quyết không làm B',
    keywords: ['宁可'],
    explanationVi:
      '“Thà chịu A chứ nhất quyết không làm B”. Thể hiện quyết tâm cao sau khi cân nhắc hai lựa chọn bất lợi.',
    examples: [
      { zh: '我宁可多花点儿时间，也要把质量做好。', pinyin: 'Wǒ nìngkě duō huā diǎnr shíjiān, yě yào bǎ zhìliàng zuò hǎo.', vi: 'Tôi thà tốn thêm chút thời gian chứ nhất định phải làm thật chất lượng.' },
      { zh: '他宁可自己走路，也不愿意麻烦别人。', pinyin: 'Tā nìngkě zìjǐ zǒulù, yě bú yuànyì máfan biérén.', vi: 'Anh ấy thà tự đi bộ chứ không muốn làm phiền người khác.' },
    ],
  },
  {
    id: 'hsk5-jingran',
    level: 5,
    category: 'Phó từ & Thời gian',
    title: 'Phó từ biểu thị bất ngờ 竟然 / 居然',
    pattern: 'Chủ ngữ + 竟然 / 居然 + Động từ / Tính từ',
    keywords: ['竟然', '居然'],
    explanationVi:
      '“Không ngờ lại / Vậy mà lại…”. Biểu thị sự việc xảy ra hoàn toàn trái với dự đoán thông thường.',
    examples: [
      { zh: '这么难的汉字，他看了一遍竟然就记住了。', pinyin: 'Zhème nán de Hànzì, tā kàn le yí biàn jìngrán jiù jìzhù le.', vi: 'Chữ Hán khó thế mà cậu ấy nhìn một lần không ngờ đã nhớ luôn.' },
      { zh: '已经四月了，北方竟然还下雪。', pinyin: 'Yǐjīng sìyuè le, běifāng jìngrán hái xià xuě.', vi: 'Đã tháng tư rồi mà miền Bắc vậy mà vẫn có tuyết rơi.' },
    ],
  },
  {
    id: 'hsk5-cong-lai-bu',
    level: 5,
    category: 'Phó từ & Thời gian',
    title: 'Phó từ tuyệt đối 从来不 / 从来没',
    pattern: 'Chủ ngữ + 从来不 + Hành động thói quen  |  从来没 + Động từ + 过',
    keywords: ['从来'],
    explanationVi:
      '“Từ trước đến nay chưa bao giờ…”. Từ đó nhấn mạnh thói quen nhất quán (从来不) hoặc trải nghiệm chưa từng có (从来没…过).',
    examples: [
      { zh: '他工作非常认真，从来不迟到。', pinyin: 'Tā gōngzuò fēicháng rènzhēn, cónglái bù chídào.', vi: 'Anh ấy làm việc rất nghiêm túc, chưa bao giờ đi muộn.' },
      { zh: '我从来没见过这么美的风景。', pinyin: 'Wǒ cónglái méi jiànguo zhème měi de fēngjǐng.', vi: 'Tôi chưa từng thấy phong cảnh nào đẹp như thế.' },
    ],
  },
  {
    id: 'hsk5-benlai-yuanlai',
    level: 5,
    category: 'Phó từ & Thời gian',
    title: 'Phân biệt 本来 (vốn dĩ) và 原来 (hóa ra / ban đầu)',
    pattern: '本来 + Kế hoạch/Tính chất ban đầu  |  原来 + Sự thật mới phát hiện',
    keywords: ['本来', '原来'],
    explanationVi:
      '本来 nhấn mạnh tính chất vốn có hoặc dự định ban đầu (nhưng sau đó đổi ý); 原来 ngoài nghĩa “trước đây” còn có nghĩa “hóa ra là” khi chợt hiểu ra sự thật.',
    examples: [
      { zh: '我本来打算坐火车，后来改坐飞机了。', pinyin: 'Wǒ běnlái dǎsuàn zuò huǒchē, hòulái gǎi zuò fēijī le.', vi: 'Tôi vốn định đi tàu hỏa, sau đó đổi sang đi máy bay.' },
      { zh: '原来你就是王老师介绍的朋友！', pinyin: 'Yuánlái nǐ jiùshì Wáng lǎoshī jièshào de péngyou!', vi: 'Hóa ra bạn chính là người bạn mà thầy Vương giới thiệu!' },
    ],
  },
  {
    id: 'hsk5-yi-jiu',
    level: 5,
    category: 'Liên từ & Câu phức',
    title: 'Cấu trúc tiếp nối ngay lập tức 一…就…',
    pattern: 'Chủ ngữ + 一 + Hành động 1，就 + Hành động 2',
    keywords: ['一', '就'],
    explanationVi:
      '“Hễ… là…” hoặc “Vừa… xong liền…”. Biểu thị hành động thứ hai xảy ra ngay sau hành động thứ nhất, hoặc mối quan hệ điều kiện quen thuộc.',
    examples: [
      { zh: '他一回到家就打开电脑复习单词。', pinyin: 'Tā yì huídào jiā jiù dǎkāi diànnǎo fùxí dāncí.', vi: 'Cậu ấy vừa về đến nhà liền mở máy tính ôn từ vựng.' },
      { zh: '我一喝咖啡就睡不着觉。', pinyin: 'Wǒ yì hē kāfēi jiù shuì bu zháo jiào.', vi: 'Tôi hễ uống cà phê là không ngủ được.' },
    ],
  },

  // ===================== HSK 6 (7 điểm) =====================
  {
    id: 'hsk6-hekuang',
    level: 6,
    category: 'Liên từ & Câu phức',
    title: 'Câu tăng tiến phản vấn 何况 / 更何况',
    pattern: '连 + A + 都 / 还…，(更)何况 + B (呢)？',
    keywords: ['何况', '更何况'],
    explanationVi:
      '“Huống hồ / Huống chi là…”. So sánh một trường hợp rõ ràng hơn để nhấn mạnh kết luận ở vế sau (thường kèm câu hỏi tu từ).',
    examples: [
      { zh: '大人都觉得这道题很难，更何况小孩子呢？', pinyin: 'Dàrén dōu juéde zhè dào tí hěn nán, gèng hékuàng xiǎoháizi ne?', vi: 'Người lớn còn thấy câu này khó, huống chi là trẻ con?' },
      { zh: '本地人有时都会迷路，何况你第一次来。', pinyin: 'Běndìrén yǒushí dōu huì mílù, hékuàng nǐ dì-yī cì lái.', vi: 'Người bản địa đôi khi còn lạc đường, huống hồ bạn mới đến lần đầu.' },
    ],
  },
  {
    id: 'hsk6-feidan-faner',
    level: 6,
    category: 'Liên từ & Câu phức',
    title: 'Nghịch lý tăng tiến 非但没有…反而…',
    pattern: 'Chủ ngữ + 非但没有 / 不但没 + A，反而 + B',
    keywords: ['非但', '反而'],
    explanationVi:
      '“Không những không A mà trái lại còn B”. Dùng trong văn phong trang trọng để nhấn mạnh kết quả ngược hẳn kỳ vọng.',
    examples: [
      { zh: '遇到挫折后，他非但没有气馁，反而更加努力。', pinyin: 'Yùdào cuòzhé hòu, tā fēidàn méiyǒu qìněi, fǎn’ér gèngjiā nǔlì.', vi: 'Sau khi gặp trắc trở, anh ấy không những không nản chí mà trái lại càng nỗ lực hơn.' },
      { zh: '价格上涨后，销量非但没降，反而增加了。', pinyin: 'Jiàgé shàngzhǎng hòu, xiāoliàng fēidàn méi jiàng, fǎn’ér zēngjiā le.', vi: 'Sau khi tăng giá, doanh số không những không giảm mà ngược lại còn tăng.' },
    ],
  },
  {
    id: 'hsk6-youyu-yinci',
    level: 6,
    category: 'Liên từ & Câu phức',
    title: 'Văn viết trang trọng 由于…因此 / 因而…',
    pattern: '由于 + Nguyên nhân khách quan，因此 / 因而 + Hệ quả',
    keywords: ['由于', '因此', '因而'],
    explanationVi:
      'Tương đương 因为…所以… nhưng mang sắc thái văn viết, học thuật, báo chí. Lưu ý: 由于 không kết hợp với 所以 trong văn chuẩn mực cao cấp.',
    examples: [
      { zh: '由于准备充分，因此他在面试中表现得十分出色。', pinyin: 'Yóuyú zhǔnbèi chōngfèn, yīncǐ tā zài miànshì zhōng biǎoxiàn de shífēn chūsè.', vi: 'Do chuẩn bị kỹ lưỡng nên anh ấy thể hiện vô cùng xuất sắc trong buổi phỏng vấn.' },
      { zh: '由于气候变化，当地的生态受到了影响。', pinyin: 'Yóuyú qìhòu biànhuà, dāngdì de shēngtài shòudào le yǐngxiǎng.', vi: 'Do biến đổi khí hậu, hệ sinh thái địa phương đã chịu ảnh hưởng.' },
    ],
  },
  {
    id: 'hsk6-mian-de',
    level: 6,
    category: 'Liên từ & Câu phức',
    title: 'Mục đích phòng tránh 以免 / 免得',
    pattern: 'Hành động phòng ngừa，以免 / 免得 + Hậu quả xấu',
    keywords: ['以免', '免得'],
    explanationVi:
      '“Để tránh / Kẻo mà…”. 以免 dùng nhiều trong văn viết và thông báo; 免得 tự nhiên hơn trong khẩu ngữ.',
    examples: [
      { zh: '请提前备份数据，以免发生意外丢失。', pinyin: 'Qǐng tíqián bèifèn shùjù, yǐmiǎn fāshēng yìwài diūshī.', vi: 'Xin hãy sao lưu dữ liệu trước để tránh sự cố thất thoát.' },
      { zh: '出门带把伞吧，免得一会儿淋湿。', pinyin: 'Chūmén dài bǎ sǎn ba, miǎnde yíhuìr línshī.', vi: 'Ra ngoài mang theo cái ô đi, kẻo lát nữa bị ướt.' },
    ],
  },
  {
    id: 'hsk6-bu-mian',
    level: 6,
    category: 'Phó từ & Thời gian',
    title: 'Phó từ đánh giá 难免 / 不免',
    pattern: 'Chủ ngữ + 难免 / 不免 + Kết quả khó tránh',
    keywords: ['难免', '不免'],
    explanationVi:
      '难免 (“khó tránh khỏi”, khách quan về sự việc); 不免 (“không khỏi”, cảm xúc/tâm lý chủ quan như lo lắng, xúc động).',
    examples: [
      { zh: '刚开始学外语，发音难免会有一些错误。', pinyin: 'Gāng kāishǐ xué wàiyǔ, fāyīn nánmiǎn huì yǒu yìxiē cuòwù.', vi: 'Mới bắt đầu học ngoại ngữ, phát âm khó tránh khỏi có một vài lỗi.' },
      { zh: '看到老朋友的来信，她心里不免有些激动。', pinyin: 'Kàndào lǎo péngyou de láixìn, tā xīnlǐ bùmiǎn yǒuxiē jīdòng.', vi: 'Nhìn thấy thư của bạn cũ, trong lòng cô ấy không khỏi có chút xúc động.' },
    ],
  },
  {
    id: 'hsk6-zhishi-eryi',
    level: 6,
    category: 'Trợ từ',
    title: 'Giảm nhẹ mức độ 只不过…而已',
    pattern: '只不过 / 只是 + Sự việc nhỏ + 而已',
    keywords: ['而已', '只不过'],
    explanationVi:
      '“Chẳng qua chỉ là… mà thôi”. Dùng để hạ thấp mức độ nghiêm trọng hoặc thể hiện sự khiêm tốn.',
    examples: [
      { zh: '我只不过帮了一点小忙而已，不用客气。', pinyin: 'Wǒ zhǐbúguò bāng le yìdiǎn xiǎo máng éryǐ, búyòng kèqi.', vi: 'Tôi chẳng qua chỉ giúp một việc nhỏ thôi mà, đừng khách sáo.' },
      { zh: '这只是我们的初步建议而已。', pinyin: 'Zhè zhǐshì wǒmen de chūbù jiànyì éryǐ.', vi: 'Đây chỉ là đề xuất sơ bộ của chúng tôi mà thôi.' },
    ],
  },
  {
    id: 'hsk6-wufei',
    level: 6,
    category: 'Phó từ & Thời gian',
    title: 'Tổng kết thực chất 无非 (是)',
    pattern: 'Chủ ngữ + 无非 (是) + Bản chất đơn giản của vấn đề',
    keywords: ['无非'],
    explanationVi:
      '“Chẳng qua cũng chỉ là / Không ngoài mục đích…”. Dùng để quy nạp bản chất sự việc một cách sắc bén trong lập luận.',
    examples: [
      { zh: '学好一门语言的方法，无非是多听、多说、多积累。', pinyin: 'Xuéhǎo yì mén yǔyán de fāngfǎ, wúfēi shì duō tīng, duō shuō, duō jīlěi.', vi: 'Phương pháp học giỏi một ngôn ngữ chẳng qua là nghe nhiều, nói nhiều và tích lũy nhiều.' },
      { zh: '他这么做，无非是想得到大家的认可。', pinyin: 'Tā zhème zuò, wúfēi shì xiǎng dédào dàjiā de rènkě.', vi: 'Anh ấy làm vậy không ngoài mục đích muốn nhận được sự công nhận của mọi người.' },
    ],
  },
];
