interface TipExample {
  zh: string;
  pinyin: string;
  vi: string;
}

export interface DailyTip {
  title: string;
  body: string;
  examples?: TipExample[];
}

/** Mẹo học tiếng Trung ngắn, xoay vòng theo ngày. */
export const DAILY_TIPS: DailyTip[] = [
  {
    title: '了 sau động từ',
    body: 'Đặt 了 sau động từ để cho biết hành động đã diễn ra.',
    examples: [{ zh: '我吃了饭。', pinyin: 'Wǒ chī le fàn.', vi: 'Tôi đã ăn cơm.' }],
  },
  {
    title: 'Biến điệu của 不',
    body: 'Khi đứng ngay trước âm tiết thanh 4, 不 chuyển từ bù sang bú.',
    examples: [{ zh: '不是', pinyin: 'bú shì', vi: 'không phải' }],
  },
  {
    title: 'Biến điệu của 一',
    body: '一 đọc là yí trước thanh 4 và yì trước thanh 1, 2 hoặc 3. Nghe từng cụm để so sánh.',
    examples: [
      { zh: '一个', pinyin: 'yí gè', vi: 'một cái' },
      { zh: '一天', pinyin: 'yì tiān', vi: 'một ngày' },
    ],
  },
  {
    title: 'Hai thanh 3 liền nhau',
    body: 'Trong cụm có hai thanh 3 liền nhau, âm đầu đọc như thanh 2. Khi nói, nǐ hǎo thành ní hǎo.',
    examples: [{ zh: '你好', pinyin: 'ní hǎo', vi: 'xin chào' }],
  },
  {
    title: 'Lượng từ 个',
    body: 'Khi đếm người, đặt lượng từ 个 giữa số đếm và 人.',
    examples: [{ zh: '一个人', pinyin: 'yí gè rén', vi: 'một người' }],
  },
  {
    title: '的 · 得 · 地',
    body: '的 thường đứng trước danh từ, 地 trước động từ. Sau động từ, dùng 得 để mô tả cách thực hiện hành động.',
    examples: [{ zh: '跑得很快', pinyin: 'pǎo de hěn kuài', vi: 'chạy rất nhanh' }],
  },
  {
    title: 'Câu hỏi với 吗',
    body: 'Thêm 吗 vào cuối câu kể để đặt câu hỏi có hoặc không.',
    examples: [{ zh: '你忙吗？', pinyin: 'Nǐ máng ma?', vi: 'Bạn có bận không?' }],
  },
  {
    title: 'Học theo bộ thủ',
    body: 'Chữ có bộ 氵 thường liên quan đến nước. Thử tìm ba chấm này trong 河 (sông), 海 (biển) và 洗 (rửa).',
  },
  {
    title: 'Ôn đúng lúc',
    body: 'Sau khi học từ mới, thử nhớ lại nghĩa sau 1 ngày, 3 ngày và 1 tuần. Ôn sớm hơn với những từ bạn hay quên.',
  },
  {
    title: '在 + nơi chốn + động từ',
    body: 'Đặt 在 và địa điểm trước động từ để nói hành động diễn ra ở đâu.',
    examples: [{ zh: '我在家看书。', pinyin: 'Wǒ zài jiā kàn shū.', vi: 'Tôi đọc sách ở nhà.' }],
  },
  {
    title: 'Vị trí của từ chỉ thời gian',
    body: 'Có thể đặt thời gian ở đầu câu hoặc ngay sau chủ ngữ. Trong câu này, 明天 đứng sau 我 và trước 去.',
    examples: [{ zh: '我明天去北京。', pinyin: 'Wǒ míngtiān qù Běijīng.', vi: 'Ngày mai tôi đi Bắc Kinh.' }],
  },
  {
    title: 'Luyện nói nhại mỗi ngày',
    body: 'Nghe một câu ngắn, dừng lại rồi nhắc theo. Nghe lần nữa để so sánh nhịp và thanh điệu của bạn với câu mẫu.',
  },
];

export function tipIndexForDate(date = new Date()): number {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return ((day % DAILY_TIPS.length) + DAILY_TIPS.length) % DAILY_TIPS.length;
}
