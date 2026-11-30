export interface DailyTip {
  title: string;
  body: string;
  zh?: string;
  pinyin?: string;
}

/** Mẹo học tiếng Trung ngắn, xoay vòng theo ngày. */
export const DAILY_TIPS: DailyTip[] = [
  { title: '了 sau động từ', body: '了 đặt sau động từ để báo hành động đã hoàn thành.', zh: '我吃了饭。', pinyin: 'Wǒ chī le fàn.' },
  { title: 'Biến điệu của 不', body: '不 đọc thành bú khi đứng trước thanh 4.', zh: '不是', pinyin: 'bú shì' },
  { title: 'Biến điệu của 一', body: '一 đọc yí trước thanh 4, yì trước thanh 1, 2, 3.', zh: '一个 · 一天', pinyin: 'yí gè · yì tiān' },
  { title: 'Hai thanh 3 liền nhau', body: 'Thanh 3 đứng trước thanh 3 khác sẽ đọc như thanh 2.', zh: '你好', pinyin: 'ní hǎo' },
  { title: 'Lượng từ 个', body: '个 là lượng từ chung, dùng được khi chưa nhớ lượng từ riêng.', zh: '一个人', pinyin: 'yí gè rén' },
  { title: '的 · 得 · 地', body: '的 trước danh từ, 地 trước động từ, 得 sau động từ để chỉ mức độ.', zh: '跑得很快', pinyin: 'pǎo de hěn kuài' },
  { title: 'Câu hỏi với 吗', body: 'Thêm 吗 vào cuối câu trần thuật để thành câu hỏi có/không.', zh: '你忙吗？', pinyin: 'Nǐ máng ma?' },
  { title: 'Học theo bộ thủ', body: 'Chữ có bộ 氵 thường liên quan đến nước: 河, 海, 洗.' },
  { title: 'Ôn đúng lúc', body: 'Ôn lại từ mới sau 1 ngày, 3 ngày rồi 1 tuần giúp nhớ lâu hơn học dồn.' },
  { title: '在 + nơi chốn + động từ', body: 'Nơi chốn đứng trước động từ, khác với tiếng Việt.', zh: '我在家看书。', pinyin: 'Wǒ zài jiā kàn shū.' },
  { title: 'Thời gian đứng trước', body: 'Trạng ngữ thời gian đặt sau chủ ngữ, trước động từ.', zh: '我明天去北京。', pinyin: 'Wǒ míngtiān qù Běijīng.' },
  { title: 'Shadowing mỗi ngày', body: 'Nghe một câu, dừng, nói theo ngay. 5 phút mỗi ngày cải thiện thanh điệu rõ rệt.' },
];

export function tipIndexForDate(date = new Date()): number {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return ((day % DAILY_TIPS.length) + DAILY_TIPS.length) % DAILY_TIPS.length;
}
