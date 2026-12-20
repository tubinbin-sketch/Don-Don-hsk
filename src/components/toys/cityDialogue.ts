import { matchReply, missions } from '../../data/cityMissions';
import { EVERYDAY_SHADOWING } from '../../data/shadowingEveryday';

export type MissionLine = typeof missions[number]['turns'][number] & {
  promptReading: string;
  parts: string[];
};

type Location = {
  actor: 'waiter' | 'police' | 'student' | 'teacher' | 'journalist';
  partner: string;
  place: string;
  lines: [reading: string, parts: string][];
  audio: [dialogue: string, setting: string, actorName: string, parts: string, tip: string];
};

// Keep each group small enough to practise a useful collocation. The prompt,
// answer and audio are taken together from a single recorded exchange.
export const stops: Location[] = [
  {
    actor: 'waiter', partner: 'Nhân viên quán', place: 'Quán mì bên Thiên Đàn',
    lines: [
      ['Nín xiǎng chī shénme?', '我 要 一碗 面'],
      ['Yào là de ma?', '请 不要 放 辣椒'],
      ['Hái xūyào shénme?', '请 给我 一杯 水'],
    ],
    audio: ['2-food', 'Gọi thêm món', 'Nhân viên quán', '我 想吃 面条 再要 一个 鸡蛋', 'Dùng 再要 để gọi thêm món sau khi đã chọn mì.'],
  },
  {
    actor: 'police', partner: 'Cảnh sát', place: 'Ga tàu gần tường thành',
    lines: [
      ['Nǐ yào qù nǎr?', '我 想 去 古城墙'],
      ['Nǐ kěyǐ zuò dìtiě.', '地铁站 在 哪儿'],
      ['Jiù zài qiánmiàn.', '谢谢 你'],
    ],
    audio: ['3-travel', 'Chỉ đường qua cầu', 'Người hỏi đường', '往右走 过了 桥 就能 看见 银行', 'Nói hướng đi trước. Dùng 过了…就能… để chỉ mốc tiếp theo.'],
  },
  {
    actor: 'waiter', partner: 'Người bán hàng', place: 'Cửa hàng lưu niệm',
    lines: [
      ['Nín xǐhuan nǎ yí ge?', '我 喜欢 这只 熊猫'],
      ['Zhège mài de hěn hǎo.', '这个 多少 钱'],
      ['Bāshí kuài.', '能 便宜 一点 吗'],
    ],
    audio: ['2-shopping', 'Tư vấn màu áo', 'Người mua hàng', '还有 白色的 您 要 试试 吗', 'Dùng 的 thay cho danh từ 衣服 đã được nhắc đến.'],
  },
  {
    actor: 'student', partner: 'Bạn cùng lớp', place: 'Sân trường Quảng Châu',
    lines: [
      ['Nǐ cóng nǎlǐ lái?', '我 来自 越南'],
      ['Nǐ zài zhèlǐ xué shénme?', '我 在 学 中文'],
      ['Wǒmen yìqǐ liànxí ba!', '好 明天 见'],
    ],
    audio: ['2-study', 'Sau giờ học', 'Bạn cùng lớp', '前面 听懂了 最后 一句 没 听懂', 'Đối chiếu phần đã hiểu với câu cuối chưa hiểu bằng 没听懂.'],
  },
  {
    actor: 'teacher', partner: 'Khách du lịch', place: 'Bến thuyền Tây Hồ',
    lines: [
      ['Wǒmen xiǎng zuò chuán.', '请问 几 位'],
      ['Liǎng wèi, jǐ diǎn chūfā?', '下午 三点 出发'],
      ['Zài nǎr mǎi piào?', '请 在这里 买票'],
    ],
    audio: ['3-plans', 'Hẹn đi công viên', 'Người bạn đồng hành', '下雨 的话 就 来 我家 玩吧', 'Đặt điều kiện trước 的话, rồi nêu phương án thay thế với 就.'],
  },
  {
    actor: 'journalist', partner: 'Nhà tuyển dụng', place: 'Văn phòng Thượng Hải',
    lines: [
      ['Nín xiǎng yìngpìn shénme zhíwèi?', '我 想 做 翻译'],
      ['Nǐ xué Zhōngwén duō jiǔ le?', '我 学 中文 三年 了'],
      ['Shénme shíhou néng shàngbān?', '下周一 可以 上班'],
    ],
    audio: ['5-study', 'Kinh nghiệm phiên dịch', 'Nhà tuyển dụng', '我会 先 记下 数字 和 单位 再 补充 关键词', 'Dùng 先…再… để giải thích trình tự ghi chép.'],
  },
];

export function dialogueAt(index: number, turn: number, recorded: boolean): MissionLine {
  const stop = stops[index];
  if (!recorded) {
    const [promptReading, words] = stop.lines[turn];
    return { ...missions[index].turns[turn], promptReading, parts: words.split(' ') };
  }
  const [id, , , words, tip] = stop.audio;
  const get = (side: number) => EVERYDAY_SHADOWING.find(s => s.id === 'everyday-' + id + '-' + side)!;
  const prompt = get(0), reply = get(1);
  return {
    prompt: prompt.hanzi, promptReading: prompt.pinyin, translation: prompt.meaning,
    task: reply.meaning, sample: reply.hanzi, pinyin: reply.pinyin, alternatives: [],
    parts: words.split(' '), tip,
  };
}

export function mixParts(parts: readonly string[]) {
  const order = parts.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((n, i) => n === i)) order.push(order.shift()!);
  return order;
}

export function responseHint(row: MissionLine, text: string, pieces: boolean) {
  if (matchReply(row, text)) return row.tip;
  const answer = text.normalize('NFKC').replace(/[\p{P}\s]/gu, '');
  if (row.sample.includes('多少钱') && /多少钱吗/.test(answer)) return '多少 đã là từ để hỏi. Thử bỏ 吗 ở cuối câu.';
  if (row.sample.includes('一碗') && /[一1]面/.test(answer)) return 'Thêm lượng từ 碗 giữa 一 và 面 khi gọi một bát mì.';
  if (row.sample.includes('辣椒') && /放辣椒/.test(answer) && !/不|别/.test(answer)) return 'Câu này đang yêu cầu cho ớt. Đặt 不要 hoặc 别 trước 放 để dặn đừng cho ớt.';
  if (row.sample.includes('在这里买票') && /买票在/.test(answer)) return 'Đưa địa điểm 在这里 lên trước hành động 买票.';
  if (!pieces) return 'Câu này chưa khớp các cách trả lời mẫu. ' + row.tip;
  let rest = answer;
  for (const [i, part] of row.parts.entries()) {
    if (!rest.startsWith(part)) {
      if (!i) return 'Thử bắt đầu bằng ' + part + '.';
      return 'Giữ ' + row.parts.slice(0, i).join('') + ' ở đầu câu. Tiếp theo là ' + part + '.';
    }
    rest = rest.slice(part.length);
  }
  return row.tip;
}
