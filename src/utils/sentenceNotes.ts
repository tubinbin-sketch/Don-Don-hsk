import { HSK_GRAMMAR_LIBRARY } from '../data/grammarLibrary';

interface Note {
  pattern: string;
  explanationVi: string;
}

// Match a whole construction instead of looking for one ambiguous character.
const rules: [RegExp, string | Note][] = [
  [/因为.+所以./u, 'hsk2-yinwei-suoyi'],
  [/虽然.+但是./u, 'hsk2-suiran-danshi'],
  [/一边.+一边./u, 'hsk3-yibian-yibian'],
  [/越.+越./u, 'hsk3-yue-yue'],
  [/除了.+[还也都]./u, 'hsk3-chule-yiwai'],
  [/不但.+而且./u, 'hsk4-budan-erqie'],
  [/只要.+就.|只有.+才./u, 'hsk4-zhiyao-jiu'],
  [/即使.+也./u, 'hsk4-jishi-ye'],
  [/与其.+不如./u, 'hsk5-yuqi-buru'],
  [/由于.+(?:因此|因而)./u, 'hsk6-youyu-yinci'],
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
  const sentence = text.replace(/\s+/gu, '');
  const notes: Note[] = [];
  for (const [rule, explanation] of rules) {
    if (!rule.test(sentence)) continue;
    const note = typeof explanation === 'string'
      ? HSK_GRAMMAR_LIBRARY.find(g => g.id === explanation) : explanation;
    if (note && !notes.includes(note)) notes.push(note);
    if (notes.length === 2) break;
  }
  return notes;
}
