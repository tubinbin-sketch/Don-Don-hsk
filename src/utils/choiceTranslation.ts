import type { Translation, TranslationDirection } from './sentenceTranslation';

type Phrase = [hanzi: string, vi: string, pinyin: string];
const drinks: Phrase[] = [
  ['水', 'nước', 'shuǐ'], ['茶', 'trà', 'chá'], ['咖啡', 'cà phê', 'kāfēi'],
  ['牛奶', 'sữa', 'niúnǎi'], ['奶茶', 'trà sữa', 'nǎichá'], ['果汁', 'nước ép', 'guǒzhī'],
  ['绿茶', 'trà xanh', 'lǜchá'], ['红茶', 'trà đen', 'hóngchá'], ['豆浆', 'sữa đậu nành', 'dòujiāng'],
];
const foods: Phrase[] = [
  ['米饭', 'cơm', 'mǐfàn'], ['面条', 'mì', 'miàntiáo'], ['包子', 'bánh bao', 'bāozi'],
  ['饺子', 'sủi cảo', 'jiǎozi'], ['面包', 'bánh mì', 'miànbāo'], ['粥', 'cháo', 'zhōu'],
];
const places: Phrase[] = [
  ['北京', 'Bắc Kinh', 'Běijīng'], ['上海', 'Thượng Hải', 'Shànghǎi'],
  ['学校', 'trường', 'xuéxiào'], ['图书馆', 'thư viện', 'túshūguǎn'], ['公园', 'công viên', 'gōngyuán'],
];

const frames: [prefix: Phrase, options: Phrase[], verb: Phrase][] = [
  [['你', 'Bạn', 'Nǐ'], drinks, ['喝', 'uống', 'hē']],
  [['你想', 'Bạn muốn', 'Nǐ xiǎng'], drinks, ['喝', 'uống', 'hē']],
  [['你喜欢', 'Bạn thích', 'Nǐ xǐhuan'], drinks, ['喝', 'uống', 'hē']],
  [['你', 'Bạn', 'Nǐ'], foods, ['吃', 'ăn', 'chī']],
  [['你想', 'Bạn muốn', 'Nǐ xiǎng'], foods, ['吃', 'ăn', 'chī']],
  [['你喜欢', 'Bạn thích', 'Nǐ xǐhuan'], foods, ['吃', 'ăn', 'chī']],
  [['你', 'Bạn', 'Nǐ'], places, ['去', 'đến', 'qù']],
  [['你想', 'Bạn muốn', 'Nǐ xiǎng'], places, ['去', 'đến', 'qù']],
];

function render(parts: Phrase[], question: boolean): Translation {
  const py = parts.map(p => p[2]).join(' ');
  const vi = parts.map(p => p[1]).join(' ');
  return {
    chinese: parts.map(p => p[0]).join('') + (question ? '？' : '。'),
    pinyin: py.charAt(0).toUpperCase() + py.slice(1) + (question ? '?' : '.'),
    vietnamese: vi.charAt(0).toUpperCase() + vi.slice(1) + (question ? '?' : '.'),
    structure: parts.map(([hanzi, meaning]) => hanzi + ' · ' + meaning).join('\n'),
    source: 'Mẫu câu',
  };
}

// Match the entire normalized sentence in both directions. In particular,
// never drop negations, third options or particles to fit a familiar frame.
export function choiceTranslation(query: string, direction: TranslationDirection): Translation | null {
  const zh = direction === 'zh-vi';
  const key = (p: Phrase) => zh ? p[0] : p[1].toLowerCase();
  const space = zh ? '' : ' ';
  const question: Phrase = ['还是', 'hay', 'háishi'];
  const statement: Phrase = ['或者', 'hoặc', 'huòzhě'];
  const either: Phrase = ['都可以', 'đều được', 'dōu kěyǐ'];
  if (query.includes(key(question))) {
    const halves = query.split(space + key(question) + space);
    if (halves.length !== 2) return null;
    for (const [prefix, options, verb] of frames) {
      const start = key(prefix) + space + key(verb) + space;
      if (!halves[0].startsWith(start)) continue;
      const left = options.find(p => key(p) === halves[0].slice(start.length));
      const repeated = halves[1].startsWith(key(verb) + space);
      const right = options.find(p => (repeated ? key(verb) + space : '') + key(p) === halves[1]);
      if (left && right && left !== right) {
        return render([prefix, verb, left, question, ...(repeated ? [verb] : []), right], true);
      }
    }
  } else if (query.endsWith(space + key(either))) {
    const halves = query.slice(0, -(space + key(either)).length).split(space + key(statement) + space);
    if (halves.length !== 2) return null;
    for (const options of [drinks, foods, places]) {
      const left = options.find(p => key(p) === halves[0]);
      const right = options.find(p => key(p) === halves[1]);
      if (left && right && left !== right) return render([left, statement, right, either], false);
    }
  }
  return null;
}
