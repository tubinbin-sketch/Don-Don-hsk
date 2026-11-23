import { EXTRA_LITERATURE_WORKS } from '../data/literatureLibrary';

export type HskContentType =
  | 'vocabulary'
  | 'grammar'
  | 'reading'
  | 'listening'
  | 'speaking'
  | 'writing'
  | 'shadowing'
  | 'video'
  | 'literature'
  | 'idiom'
  | 'poem'
  | 'practice_test';

export type ContentWorkflowStatus = 'draft' | 'reviewed' | 'published' | 'archived';

export interface ContentVersionSnapshot {
  version: number;
  updatedAt: string;
  updatedBy: string;
  note: string;
  title: string;
  status: ContentWorkflowStatus;
}

export interface StructuredGrammarEntry {
  id: string;
  hskLevel: 1 | 2 | 3 | 4 | 5 | 6;
  hsk30Band: string;
  pattern: string;
  pinyin: string;
  meaningVi: string;
  usage: string;
  examples: Array<{ hanzi: string; pinyin: string; vi: string }>;
  comparison?: {
    confusableWith: string;
    differenceVi: string;
  };
  commonMistakes: Array<{ wrong: string; right: string; explanationVi: string }>;
  exercises: Array<{
    prompt: string;
    options: string[];
    correctIndex: number;
    explanationVi: string;
  }>;
}

export interface LiteratureWorkEntry {
  id: string;
  kind: 'poem' | 'idiom' | 'essay';
  hskLevel: 2 | 3 | 4 | 5 | 6;
  titleHanzi: string;
  titlePinyin: string;
  titleVi: string;
  author: string;
  era: string;
  license: 'Public Domain';
  lines: Array<{
    hanzi: string;
    pinyin: string;
    vi: string;
  }>;
  keyVocabulary: Array<{
    hanzi: string;
    pinyin: string;
    meaningVi: string;
  }>;
  culturalNoteVi: string;
  comprehensionQuestion: {
    questionVi: string;
    options: string[];
    correctIndex: number;
    explanationVi: string;
  };
}

export interface ManagedContentUnit {
  id: string;
  type: HskContentType;
  hskLevel: 1 | 2 | 3 | 4 | 5 | 6;
  topic: string;
  title: string;
  hanziBody: string;
  pinyinBody?: string;
  meaningVi: string;
  status: ContentWorkflowStatus;
  generatedByAi: boolean;
  isOfficialHskList: false; // Luôn false với nội dung biên soạn/tùy chỉnh — không giả danh danh sách HSK chính thức
  version: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  authorName: string;
  history: ContentVersionSnapshot[];
}

export interface ContentModerationResult {
  valid: boolean;
  canPublishDirectly: boolean;
  errors: string[];
  warnings: string[];
}

export const CONTENT_TAXONOMY_SUMMARY: Array<{
  type: HskContentType;
  labelVi: string;
  route: string;
  descriptionVi: string;
}> = [
  { type: 'vocabulary', labelVi: 'Từ vựng HSK', route: '/tu-dien', descriptionVi: 'Giản thể, Phồn thể, Pinyin, Hán Việt, ví dụ, collocations và SRS.' },
  { type: 'grammar', labelVi: 'Ngữ pháp', route: '/luyen-tap/ghep-cau', descriptionVi: 'Công thức, ngữ cảnh, so sánh cấu trúc dễ nhầm và lỗi thường gặp.' },
  { type: 'reading', labelVi: 'Đọc hiểu', route: '/shadowing', descriptionVi: 'Bật/tắt Pinyin & dịch nghĩa, tra từ trực tiếp và câu hỏi kiểm tra.' },
  { type: 'listening', labelVi: 'Nghe hiểu', route: '/shadowing', descriptionVi: 'Luyện nghe theo cấp HSK 1–6 với tốc độ điều chỉnh linh hoạt.' },
  { type: 'speaking', labelVi: 'Luyện nói', route: '/shadowing', descriptionVi: 'Luyện phát âm theo mẫu câu và hội thoại theo chủ đề.' },
  { type: 'writing', labelVi: 'Luyện viết chữ Hán', route: '/viet-chu', descriptionVi: 'Ô chữ 米字格 tương tác kiểm tra đúng thứ tự nét và bộ thủ.' },
  { type: 'shadowing', labelVi: 'Shadowing', route: '/shadowing', descriptionVi: 'Nghe câu mẫu, lặp lại theo từng đoạn và kiểm soát nhịp đọc.' },
  { type: 'video', labelVi: 'Video Learning', route: '/shadowing?che-do=video', descriptionVi: 'Học qua video tiếng Trung có phụ đề song ngữ và câu hỏi tương tác.' },
  { type: 'literature', labelVi: 'Văn học Trung Hoa', route: '/shadowing', descriptionVi: 'Tác phẩm công cộng (Public Domain) kèm chú giải văn hóa và từ vựng.' },
  { type: 'idiom', labelVi: 'Thành ngữ (成语)', route: '/shadowing', descriptionVi: 'Điển tích, nghĩa bóng, cách dùng tự nhiên trong văn viết HSK 4–6.' },
  { type: 'poem', labelVi: 'Thơ Đường kinh điển', route: '/shadowing', descriptionVi: 'Thơ cổ điển phạm vi công cộng có Pinyin, dịch nghĩa và ghi chú văn hóa.' },
  { type: 'practice_test', labelVi: 'Đề luyện tập HSK', route: '/luyen-tap', descriptionVi: 'Bộ đề mô phỏng HSK 1–6 theo kỹ năng và đề cá nhân.' },
];

/**
 * Thư viện ngữ pháp cấu trúc HSK (công thức, so sánh cấu trúc dễ nhầm, lỗi thường gặp, bài tập).
 */
export const STRUCTURED_GRAMMAR_LIBRARY: StructuredGrammarEntry[] = [
  {
    id: 'gram-hsk1-shi-de',
    hskLevel: 1,
    hsk30Band: 'HSK 3.0 · Sơ cấp 1',
    pattern: '是……的 (shì... de)',
    pinyin: 'shì ... de',
    meaningVi: 'Nhấn mạnh thời gian, địa điểm hoặc cách thức của hành động đã xảy ra',
    usage: 'Đặt 是 trước thành phần cần nhấn mạnh và 的 ở cuối câu (hoặc trước tân ngữ).',
    examples: [
      {
        hanzi: '我是坐飞机来北京的。',
        pinyin: 'Wǒ shì zuò fēijī lái Běijīng de.',
        vi: 'Tôi đi máy bay đến Bắc Kinh (nhấn mạnh phương tiện).',
      },
      {
        hanzi: '他们是昨天认识的。',
        pinyin: 'Tāmen shì zuótiān rènshi de.',
        vi: 'Họ quen nhau vào hôm qua (nhấn mạnh thời điểm).',
      },
    ],
    comparison: {
      confusableWith: 'Động từ + 了',
      differenceVi: '了 dùng để thuật lại sự việc đã xảy ra; 是……的 giả định người nghe đã biết sự việc đó và chỉ nhấn mạnh chi tiết (khi nào, ở đâu, bằng cách nào).',
    },
    commonMistakes: [
      {
        wrong: '我昨天来了坐飞机。',
        right: '我是昨天坐飞机来的。',
        explanationVi: 'Khi nhấn mạnh cách thức hành động đã xảy ra, dùng khung 是……的 thay vì đặt phương tiện sau động từ.',
      },
    ],
    exercises: [
      {
        prompt: 'Chọn câu đúng để nhấn mạnh "Tôi mua quyển sách này ở Thượng Hải":',
        options: [
          '我是在上海买这本书的。',
          '我买这本书是在上海了。',
          '我在上海是的买这本书。',
        ],
        correctIndex: 0,
        explanationVi: 'Cụm địa điểm 在上海 nằm giữa 是 và động từ chính 买, kết thúc bằng 的.',
      },
    ],
  },
  {
    id: 'gram-hsk3-ba',
    hskLevel: 3,
    hsk30Band: 'HSK 3.0 · Sơ cấp 3',
    pattern: 'Chủ ngữ + 把 + Tân ngữ + Động từ + Thành phần khác',
    pinyin: 'S + bǎ + O + V + bổ ngữ/了/着',
    meaningVi: 'Câu chữ 把 — diễn tả tác động làm thay đổi vị trí hoặc trạng thái của đối tượng xác định',
    usage: 'Tân ngữ sau 把 phải xác định rõ; sau động từ bắt buộc có thành phần bổ sung (bổ ngữ kết quả, phương hướng, 了, 着 hoặc lặp lại động từ).',
    examples: [
      {
        hanzi: '请把作业交给我。',
        pinyin: 'Qǐng bǎ zuòyè jiāo gěi wǒ.',
        vi: 'Làm ơn nộp bài tập cho tôi.',
      },
      {
        hanzi: '她把房间打扫得很干净。',
        pinyin: 'Tā bǎ fángjiān dǎsǎo de hěn gānjìng.',
        vi: 'Cô ấy dọn dẹp căn phòng rất sạch sẽ.',
      },
    ],
    comparison: {
      confusableWith: 'Câu chủ động thường (S + V + O)',
      differenceVi: 'Câu chữ 把 tập trung vào kết quả xử lý đối tượng; không dùng với động từ không tạo tác động như 有, 在, 知道, 喜欢.',
    },
    commonMistakes: [
      {
        wrong: '我把书看。',
        right: '我把书看完了。',
        explanationVi: 'Động từ trong câu chữ 把 không đứng trơ một mình, cần bổ ngữ kết quả như 完 + 了.',
      },
    ],
    exercises: [
      {
        prompt: 'Câu nào dùng đúng cấu trúc câu chữ 把?',
        options: [
          '他把咖啡喝完了。',
          '他把咖啡喝。',
          '他把中文知道。',
        ],
        correctIndex: 0,
        explanationVi: 'Động từ 喝 có bổ ngữ kết quả 完 và trợ từ 了 đi kèm tân ngữ xác định 咖啡.',
      },
    ],
  },
  {
    id: 'gram-hsk4-bujin-erqie',
    hskLevel: 4,
    hsk30Band: 'HSK 3.0 · Trung cấp 4',
    pattern: '不仅……，而且…… (bùjǐn..., érqiě...)',
    pinyin: 'bùjǐn ..., érqiě ...',
    meaningVi: 'Không những…, mà còn… (quan hệ tăng tiến)',
    usage: 'Khi hai vế cùng chủ ngữ, đặt 不仅 sau chủ ngữ; khi hai vế khác chủ ngữ, đặt 不仅 trước chủ ngữ vế một.',
    examples: [
      {
        hanzi: '她不仅会说汉语，而且汉字写得很漂亮。',
        pinyin: 'Tā bùjǐn huì shuō Hànyǔ, érqiě Hànzì xiě de hěn piàoliang.',
        vi: 'Cô ấy không những biết nói tiếng Trung mà viết chữ Hán cũng rất đẹp.',
      },
    ],
    comparison: {
      confusableWith: '不但……，而且……',
      differenceVi: '不仅 trang trọng và phổ biến trong văn viết HSK 4–6 hơn một chút; cả hai đều tuân theo cùng vị trí chủ ngữ.',
    },
    commonMistakes: [
      {
        wrong: '不仅我喜欢学习，而且我喜欢运动。',
        right: '我不仅喜欢学习，而且喜欢运动。',
        explanationVi: 'Cùng một chủ ngữ 我 thì chủ ngữ phải đứng trước 不仅.',
      },
    ],
    exercises: [
      {
        prompt: 'Chọn vị trí đúng của chủ ngữ với 不仅……而且……:',
        options: [
          '这家餐厅不仅菜好吃，而且服务也很热情。',
          '不仅这家餐厅菜好吃，而且这家餐厅服务也热情。',
          '这家餐厅菜不仅好吃，服务而且热情。',
        ],
        correctIndex: 0,
        explanationVi: 'Chủ ngữ chung 这家餐厅 đứng trước 不仅 để câu gọn và tự nhiên.',
      },
    ],
  },
];

/**
 * Thư viện Văn học Trung Hoa & Thành ngữ phạm vi công cộng (Public Domain)
 * phục vụ luyện đọc, mở rộng vốn từ và hiểu biết văn hóa.
 */
export const PUBLIC_DOMAIN_LITERATURE: LiteratureWorkEntry[] = [
  {
    id: 'lit-jing-ye-si',
    kind: 'poem',
    hskLevel: 2,
    titleHanzi: '静夜思',
    titlePinyin: 'Jìng Yè Sī',
    titleVi: 'Tĩnh Dạ Tứ (Cảm nghĩ trong đêm thanh tĩnh)',
    author: '李白 (Lý Bạch)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '床前明月光，', pinyin: 'Chuáng qián míngyuè guāng,', vi: 'Đầu giường ánh trăng rọi,' },
      { hanzi: '疑是地上霜。', pinyin: 'Yí shì dìshàng shuāng.', vi: 'Ngỡ mặt đất phủ sương.' },
      { hanzi: '举头望明月，', pinyin: 'Jǔtóu wàng míngyuè,', vi: 'Ngẩng đầu nhìn trăng sáng,' },
      { hanzi: '低头思故乡。', pinyin: 'Dītóu sī gùxiāng.', vi: 'Cúi đầu nhớ cố hương.' },
    ],
    keyVocabulary: [
      { hanzi: '明月', pinyin: 'míngyuè', meaningVi: 'trăng sáng' },
      { hanzi: '举头', pinyin: 'jǔtóu', meaningVi: 'ngẩng đầu' },
      { hanzi: '故乡', pinyin: 'gùxiāng', meaningVi: 'quê hương, cố hương' },
    ],
    culturalNoteVi:
      'Đây là một trong những bài thơ ngũ ngôn tuyệt cú nổi tiếng nhất của Lý Bạch, thường được học sinh tiểu học Trung Quốc và người học HSK 2–3 thuộc lòng nhờ từ ngữ giản dị, giàu hình ảnh.',
    comprehensionQuestion: {
      questionVi: 'Hành động "低头" (cúi đầu) ở câu cuối thể hiện tâm trạng nào của tác giả?',
      options: [
        'Nỗi nhớ quê hương sâu lắng trong đêm trăng',
        'Niềm vui khi mùa đông có sương rơi',
        'Sự vội vã chuẩn bị đi ngủ sớm',
      ],
      correctIndex: 0,
      explanationVi: '“低头思故乡” trực tiếp diễn tả nỗi nhớ cố hương khi nhìn vầng trăng đêm.',
    },
  },
  {
    id: 'lit-chun-xiao',
    kind: 'poem',
    hskLevel: 3,
    titleHanzi: '春晓',
    titlePinyin: 'Chūn Xiǎo',
    titleVi: 'Xuân Hiểu (Buổi sớm mùa xuân)',
    author: '孟浩然 (Mạnh Hạo Nhiên)',
    era: 'Đời Đường',
    license: 'Public Domain',
    lines: [
      { hanzi: '春眠不觉晓，', pinyin: 'Chūnmián bù jué xiǎo,', vi: 'Giấc xuân ngủ quên sáng,' },
      { hanzi: '处处闻啼鸟。', pinyin: 'Chùchù wén tíniǎo.', vi: 'Khắp nơi nghe chim hót.' },
      { hanzi: '夜来风雨声，', pinyin: 'Yè lái fēngyǔ shēng,', vi: 'Đêm qua tiếng gió mưa,' },
      { hanzi: '花落知多少。', pinyin: 'Huā luò zhī duōshǎo.', vi: 'Hoa rụng biết bao nhiêu.' },
    ],
    keyVocabulary: [
      { hanzi: '处处', pinyin: 'chùchù', meaningVi: 'khắp nơi' },
      { hanzi: '风雨', pinyin: 'fēngyǔ', meaningVi: 'gió mưa' },
      { hanzi: '多少', pinyin: 'duōshǎo', meaningVi: 'bao nhiêu' },
    ],
    culturalNoteVi:
      'Bài thơ miêu tả cảm giác yên bình của một buổi sáng mùa xuân sau cơn mưa đêm — sử dụng nhiều từ xuất hiện trong chương trình HSK 2–3 như 处处, 风雨, 多少.',
    comprehensionQuestion: {
      questionVi: 'Tác giả nghe thấy âm thanh gì khi tỉnh dậy vào sáng mùa xuân?',
      options: [
        'Tiếng chim hót khắp nơi (处处闻啼鸟)',
        'Tiếng chuông chùa vang xa',
        'Tiếng người đi chợ buổi sớm',
      ],
      correctIndex: 0,
      explanationVi: 'Câu 2 “处处闻啼鸟” cho biết khắp nơi vang lên tiếng chim hót.',
    },
  },
  {
    id: 'lit-hua-she-tian-zu',
    kind: 'idiom',
    hskLevel: 4,
    titleHanzi: '画蛇添足',
    titlePinyin: 'Huà shé tiān zú',
    titleVi: 'Vẽ rắn thêm chân',
    author: 'Chiến Quốc Sách (战国策)',
    era: 'Tiên Tần',
    license: 'Public Domain',
    lines: [
      {
        hanzi: '从前有几个人比赛画蛇，先画完的人可以喝那壶酒。',
        pinyin: 'Cóngqián yǒu jǐ gè rén bǐsài huà shé, xiān huà wán de rén kěyǐ hē nà hú jiǔ.',
        vi: 'Ngày xưa có mấy người thi vẽ rắn, ai vẽ xong trước sẽ được uống bình rượu.',
      },
      {
        hanzi: '一个人画得最快，可是他又多画了几只脚，结果失去了酒。',
        pinyin: 'Yí gè rén huà de zuì kuài, kěshì tā yòu duō huà le jǐ zhī jiǎo, jiéguǒ shīqù le jiǔ.',
        vi: 'Một người vẽ nhanh nhất, nhưng lại vẽ thêm mấy cái chân, kết quả mất luôn bình rượu.',
      },
    ],
    keyVocabulary: [
      { hanzi: '比赛', pinyin: 'bǐsài', meaningVi: 'thi đấu' },
      { hanzi: '结果', pinyin: 'jiéguǒ', meaningVi: 'kết quả' },
      { hanzi: '失去', pinyin: 'shīqù', meaningVi: 'đánh mất' },
    ],
    culturalNoteVi:
      'Thành ngữ 画蛇添足 dùng để phê phán việc làm thừa thãi, không cần thiết khiến việc vốn tốt đẹp trở nên hỏng việc. Rất hay xuất hiện trong đề đọc hiểu HSK 4–5.',
    comprehensionQuestion: {
      questionVi: 'Thành ngữ “画蛇添足” dùng trong tình huống nào là phù hợp nhất?',
      options: [
        'Làm thêm chi tiết thừa không cần thiết khiến kết quả kém đi',
        'Chuẩn bị kỹ lưỡng trước một kỳ thi quan trọng',
        'Kiên trì luyện tập mỗi ngày để đạt thành tích cao',
      ],
      correctIndex: 0,
      explanationVi: '画蛇添足 mang nghĩa bóng làm việc thừa thãi, phản tác dụng.',
    },
  },
  ...EXTRA_LITERATURE_WORKS,
];

/**
 * Kiểm duyệt bắt buộc đối với nội dung biên soạn hoặc bản nháp do AI sinh ra.
 * Nội dung AI sinh ra KHÔNG BAO GIỜ được đánh dấu published tự động nếu chưa qua duyệt.
 */
export function validateContentDraftForPublish(
  unit: Partial<ManagedContentUnit>
): ContentModerationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!unit.title || unit.title.trim().length < 3) {
    errors.push('Tiêu đề nội dung phải có ít nhất 3 ký tự.');
  }
  if (!unit.hanziBody || !/[\u4e00-\u9fff]/.test(unit.hanziBody)) {
    errors.push('Nội dung tiếng Trung phải chứa ít nhất một chữ Hán hợp lệ.');
  }
  if (!unit.meaningVi || unit.meaningVi.trim().length < 2) {
    errors.push('Thiếu phần giải thích hoặc nghĩa tiếng Việt.');
  }
  if (!unit.hskLevel || unit.hskLevel < 1 || unit.hskLevel > 6) {
    errors.push('Cấp độ HSK phải nằm trong khoảng 1–6.');
  }
  if (!unit.pinyinBody || unit.pinyinBody.trim().length === 0) {
    warnings.push('Nên bổ sung Pinyin có dấu thanh điệu cho người học sơ – trung cấp.');
  }
  if (unit.generatedByAi && unit.status !== 'reviewed' && unit.status !== 'published') {
    warnings.push('Nội dung do AI tạo bắt buộc qua bước giáo viên/biên tập viên duyệt trước khi xuất bản.');
  }

  return {
    valid: errors.length === 0,
    canPublishDirectly: errors.length === 0 && !unit.generatedByAi,
    errors,
    warnings,
  };
}

const CONTENT_CMS_STORAGE_KEY = 'dondon_managed_content_units_v1';

/**
 * Trình quản lý nội dung biên soạn (Create / Edit / Soft-delete / Version history / Publish-Unpublish / Import-Export).
 * Không bao giờ ghi đè hay xóa kho từ điển gốc (hskDictionary / chineseData).
 */
export class HskContentRepository {
  private items: ManagedContentUnit[] = [];

  constructor(initialItems: ManagedContentUnit[] = []) {
    this.items = initialItems.map((item) => ({ ...item, history: [...item.history] }));
  }

  list(options?: { includeDeleted?: boolean; status?: ContentWorkflowStatus; hskLevel?: number }): ManagedContentUnit[] {
    return this.items.filter((item) => {
      if (!options?.includeDeleted && item.deletedAt) return false;
      if (options?.status && item.status !== options.status) return false;
      if (options?.hskLevel && item.hskLevel !== options.hskLevel) return false;
      return true;
    });
  }

  create(input: {
    type: HskContentType;
    hskLevel: 1 | 2 | 3 | 4 | 5 | 6;
    topic: string;
    title: string;
    hanziBody: string;
    pinyinBody?: string;
    meaningVi: string;
    generatedByAi?: boolean;
    authorName: string;
  }): ManagedContentUnit {
    const now = new Date().toISOString();
    const id = `unit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const unit: ManagedContentUnit = {
      id,
      type: input.type,
      hskLevel: input.hskLevel,
      topic: input.topic.trim() || 'Tổng hợp',
      title: input.title.trim(),
      hanziBody: input.hanziBody.trim(),
      pinyinBody: input.pinyinBody?.trim() || '',
      meaningVi: input.meaningVi.trim(),
      // Bản nháp mới (đặc biệt do AI tạo) luôn khởi đầu ở trạng thái draft
      status: 'draft',
      generatedByAi: Boolean(input.generatedByAi),
      isOfficialHskList: false,
      version: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      authorName: input.authorName.trim() || 'Biên tập viên',
      history: [
        {
          version: 1,
          updatedAt: now,
          updatedBy: input.authorName.trim() || 'Biên tập viên',
          note: input.generatedByAi ? 'Khởi tạo bản nháp từ AI (chờ duyệt)' : 'Tạo mới bản nháp',
          title: input.title.trim(),
          status: 'draft',
        },
      ],
    };
    this.items.unshift(unit);
    return unit;
  }

  update(
    id: string,
    patch: Partial<Pick<ManagedContentUnit, 'title' | 'topic' | 'hanziBody' | 'pinyinBody' | 'meaningVi' | 'hskLevel'>>,
    actorName: string,
    note = 'Cập nhật nội dung'
  ): ManagedContentUnit {
    const idx = this.items.findIndex((i) => i.id === id && !i.deletedAt);
    if (idx === -1) throw new Error('Không tìm thấy đơn vị nội dung.');
    const prev = this.items[idx];
    const now = new Date().toISOString();
    const nextVersion = prev.version + 1;
    const updated: ManagedContentUnit = {
      ...prev,
      ...patch,
      version: nextVersion,
      updatedAt: now,
      history: [
        ...prev.history,
        {
          version: nextVersion,
          updatedAt: now,
          updatedBy: actorName,
          note,
          title: patch.title ?? prev.title,
          status: prev.status,
        },
      ],
    };
    this.items[idx] = updated;
    return updated;
  }

  markReviewed(id: string, reviewerName: string): ManagedContentUnit {
    const idx = this.items.findIndex((i) => i.id === id && !i.deletedAt);
    if (idx === -1) throw new Error('Không tìm thấy đơn vị nội dung.');
    const prev = this.items[idx];
    const validation = validateContentDraftForPublish(prev);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }
    const now = new Date().toISOString();
    const nextVersion = prev.version + 1;
    const updated: ManagedContentUnit = {
      ...prev,
      status: 'reviewed',
      version: nextVersion,
      updatedAt: now,
      history: [
        ...prev.history,
        {
          version: nextVersion,
          updatedAt: now,
          updatedBy: reviewerName,
          note: 'Đã kiểm duyệt chuyên môn',
          title: prev.title,
          status: 'reviewed',
        },
      ],
    };
    this.items[idx] = updated;
    return updated;
  }

  publish(id: string, actorName: string): ManagedContentUnit {
    const idx = this.items.findIndex((i) => i.id === id && !i.deletedAt);
    if (idx === -1) throw new Error('Không tìm thấy đơn vị nội dung.');
    const prev = this.items[idx];
    const validation = validateContentDraftForPublish(prev);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }
    if (prev.generatedByAi && prev.status === 'draft') {
      throw new Error('Nội dung do AI tạo phải được đánh dấu đã kiểm duyệt (reviewed) trước khi xuất bản.');
    }
    const now = new Date().toISOString();
    const nextVersion = prev.version + 1;
    const updated: ManagedContentUnit = {
      ...prev,
      status: 'published',
      version: nextVersion,
      updatedAt: now,
      history: [
        ...prev.history,
        {
          version: nextVersion,
          updatedAt: now,
          updatedBy: actorName,
          note: 'Xuất bản nội dung',
          title: prev.title,
          status: 'published',
        },
      ],
    };
    this.items[idx] = updated;
    return updated;
  }

  unpublish(id: string, actorName: string): ManagedContentUnit {
    const idx = this.items.findIndex((i) => i.id === id && !i.deletedAt);
    if (idx === -1) throw new Error('Không tìm thấy đơn vị nội dung.');
    const prev = this.items[idx];
    const now = new Date().toISOString();
    const nextVersion = prev.version + 1;
    const updated: ManagedContentUnit = {
      ...prev,
      status: 'draft',
      version: nextVersion,
      updatedAt: now,
      history: [
        ...prev.history,
        {
          version: nextVersion,
          updatedAt: now,
          updatedBy: actorName,
          note: 'Gỡ xuất bản về bản nháp',
          title: prev.title,
          status: 'draft',
        },
      ],
    };
    this.items[idx] = updated;
    return updated;
  }

  softDelete(id: string, actorName: string): ManagedContentUnit {
    const idx = this.items.findIndex((i) => i.id === id && !i.deletedAt);
    if (idx === -1) throw new Error('Không tìm thấy đơn vị nội dung.');
    const prev = this.items[idx];
    const now = new Date().toISOString();
    const nextVersion = prev.version + 1;
    const updated: ManagedContentUnit = {
      ...prev,
      status: 'archived',
      deletedAt: now,
      version: nextVersion,
      updatedAt: now,
      history: [
        ...prev.history,
        {
          version: nextVersion,
          updatedAt: now,
          updatedBy: actorName,
          note: 'Xóa mềm (lưu trữ)',
          title: prev.title,
          status: 'archived',
        },
      ],
    };
    this.items[idx] = updated;
    return updated;
  }

  exportJson(): string {
    return JSON.stringify(this.items, null, 2);
  }

  importFromJson(jsonText: string, actorName: string): { imported: number; skipped: number } {
    const parsed = JSON.parse(jsonText);
    if (!Array.isArray(parsed)) {
      throw new Error('Dữ liệu nhập phải là một mảng JSON.');
    }
    let imported = 0;
    let skipped = 0;
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') {
        skipped += 1;
        continue;
      }
      const candidate = raw as Partial<ManagedContentUnit>;
      const check = validateContentDraftForPublish({
        title: candidate.title,
        hanziBody: candidate.hanziBody,
        meaningVi: candidate.meaningVi,
        hskLevel: candidate.hskLevel,
      });
      if (!check.valid) {
        skipped += 1;
        continue;
      }
      this.create({
        type: candidate.type || 'vocabulary',
        hskLevel: (candidate.hskLevel as 1 | 2 | 3 | 4 | 5 | 6) || 1,
        topic: candidate.topic || 'Nhập từ tệp',
        title: candidate.title!,
        hanziBody: candidate.hanziBody!,
        pinyinBody: candidate.pinyinBody,
        meaningVi: candidate.meaningVi!,
        generatedByAi: Boolean(candidate.generatedByAi),
        authorName: actorName,
      });
      imported += 1;
    }
    return { imported, skipped };
  }
}

export function loadLocalContentRepository(): HskContentRepository {
  if (typeof window === 'undefined') return new HskContentRepository();
  try {
    const raw = window.localStorage.getItem(CONTENT_CMS_STORAGE_KEY);
    if (!raw) return new HskContentRepository();
    const parsed = JSON.parse(raw);
    return new HskContentRepository(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new HskContentRepository();
  }
}

export function saveLocalContentRepository(repo: HskContentRepository): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONTENT_CMS_STORAGE_KEY, repo.exportJson());
  } catch {
    // ignore storage errors
  }
}
