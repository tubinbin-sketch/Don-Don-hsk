import { HSK_GRAMMAR_LIBRARY, type GrammarExample } from '../data/grammarLibrary';

interface Note {
  pattern: string;
  explanationVi: string;
  examples?: GrammarExample[];
}

export const alternatives = [
  { zh: '你喝茶还是喝咖啡？', pinyin: 'Nǐ hē chá háishi hē kāfēi?', vi: 'Bạn uống trà hay uống cà phê?' },
  { zh: '茶或者咖啡都可以。', pinyin: 'Chá huòzhě kāfēi dōu kěyǐ.', vi: 'Trà hoặc cà phê đều được.' },
];
export const conditions = [
  { zh: '只要你来，我就去。', pinyin: 'Zhǐyào nǐ lái, wǒ jiù qù.', vi: 'Chỉ cần bạn đến là tôi sẽ đi.' },
  { zh: '只有你来，我才去。', pinyin: 'Zhǐyǒu nǐ lái, wǒ cái qù.', vi: 'Chỉ khi bạn đến thì tôi mới đi.' },
];

// Match a whole construction instead of looking for one ambiguous character.
const rules: [RegExp, string | Note][] = [
  [/因为.+所以./u, 'hsk2-yinwei-suoyi'],
  [/虽然.+但是./u, 'hsk2-suiran-danshi'],
  [/一边.+一边./u, 'hsk3-yibian-yibian'],
  [/越.+越./u, 'hsk3-yue-yue'],
  [/除了.+[还也都]./u, 'hsk3-chule-yiwai'],
  [/不但.+而且./u, 'hsk4-budan-erqie'],
  [/只要.+就./u, { pattern: '只要…就…', explanationVi: 'Chỉ cần điều kiện ở vế đầu được đáp ứng là có kết quả ở vế sau. Đổi thành 只有…才… sẽ nhấn mạnh điều kiện bắt buộc.', examples: conditions }],
  [/只有.+才./u, { pattern: '只有…才…', explanationVi: 'Chỉ khi thỏa điều kiện sau 只有 thì kết quả sau 才 mới có thể xảy ra. So với 只要…就…, điều kiện này là bắt buộc.', examples: conditions }],
  [/即使.+也./u, 'hsk4-jishi-ye'],
  [/与其.+不如./u, 'hsk5-yuqi-buru'],
  [/由于.+(?:因此|因而)./u, 'hsk6-youyu-yinci'],
  [/(?:不管|无论).+(?:还是|什么|怎么|谁).+[都也]./u, 'hsk4-buguan-dou'],
  [/(?:^|[，,])(?:你们?|您|我们?|咱们)还是.+吧[！!。.]?$/u, {
    pattern: '还是…吧', explanationVi: 'Ở đây, 还是 gợi ý việc nên làm. 吧 ở cuối câu giúp lời khuyên nhẹ nhàng hơn.',
    examples: [{ zh: '你还是早点睡吧。', pinyin: 'Nǐ háishi zǎodiǎn shuì ba.', vi: 'Bạn nên đi ngủ sớm thì hơn.' }],
  }],
  [/(?:^|[，,])(?:[我你他她它]们?|您)还是(?:不|没|很|在|喜欢|想|觉得)./u, {
    pattern: '还是 · vẫn', explanationVi: '还是 đứng trước trạng thái hoặc ý định chưa thay đổi. Có thể hiểu là “vẫn” hoặc “vẫn còn”.',
    examples: [{ zh: '他还是不明白。', pinyin: 'Tā háishi bù míngbai.', vi: 'Anh ấy vẫn chưa hiểu.' }],
  }],
  [/^(?!.*(?:不管|无论|[我你他她它]们?还是))(?:.+(?:喝|吃|去|坐|买|要|是|喜欢).+还是.+|.+还是.+[？?])$/u, {
    pattern: 'A 还是 B', explanationVi: 'Khi hỏi người nghe chọn A hay B, dùng 还是. Có thể lược động từ ở vế sau nếu hai vế dùng chung động từ.',
    examples: alternatives,
  }],
  [/.+或者./u, {
    pattern: 'A 或者 B', explanationVi: '或者 nêu các khả năng có thể chấp nhận. Nếu muốn người nghe chọn một phương án, thường hỏi bằng 还是.',
    examples: alternatives,
  }],
  [/一起.+吧[！!。.]?$/u, { pattern: '一起 + hành động + 吧', explanationVi: '一起 nghĩa là cùng nhau. Thêm 吧 ở cuối câu để rủ người nghe cùng làm một việc, như “chúng mình … nhé”.' }],
  [/想[吃喝去看买听学当坐找借说做]/u, { pattern: '想 + động từ', explanationVi: 'Đặt 想 trước hành động mình muốn làm. Chẳng hạn, 想喝 là muốn uống.' }],
  [/请[帮喝给看打开关问坐进说搬]/u, { pattern: '请 + động từ', explanationVi: '请 đứng đầu lời mời hoặc lời nhờ để câu nói lịch sự hơn. Có thể dịch là “mời” hoặc “vui lòng”.' }],
  [/正在.|(?<!现)在(?:学习|学[跳游唱写]|[等玩跳吃喝听跑读写量织])/u, { pattern: '正在 / 在 + động từ', explanationVi: 'Đặt 在 hoặc 正在 trước động từ để nhấn mạnh hành động đang diễn ra.' }],
  [/在(?:哪儿|哪里|家里|学校|教室|书包里|沙发上|车站|图书馆|树上)/u, 'hsk1-zai-location'],
  [/[会能][织骑游说学开看写去帮借听吃喝来唱跳]/u, 'hsk1-hui-neng'],
  [/^(?:我|你|他|她|它|这|那)们?不?是./u, 'hsk1-shi'],
  [/(?:我|你|他|她|上|里|下)有(?!点|时候|时|空)./u, 'hsk1-you-exist'],
  [/[吗呢][？?。.]?$/u, 'hsk1-ma-ne'],
  [/[来开熟下回到走响睡雨坏慢]了[。！!.]?$/u, 'hsk1-le-completed'],
];

export function sentenceNotes(text: string): Note[] {
  const notes: Note[] = [];
  // Never infer a paired conjunction from two unrelated sentences.
  for (const line of text.split(/(?<=[。！？.!?])|[\r\n]+/u)) {
    const sentence = line.replace(/\s+/gu, '');
    if (!sentence) continue;
    for (const [rule, explanation] of rules) {
      if (!rule.test(sentence)) continue;
      const note = typeof explanation === 'string'
        ? HSK_GRAMMAR_LIBRARY.find(g => g.id === explanation) : explanation;
      if (note && !notes.includes(note)) notes.push(note);
      if (notes.length === 2) return notes;
    }
  }
  return notes;
}
