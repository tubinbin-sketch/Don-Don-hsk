/**
 * Lesson insights for the Bài học screen: per-character breakdown (meaning,
 * radical, structure, components), per-word grammar notes, typed
 * collocations and synonym / antonym links.
 *
 * Words of the default deck are curated by hand. Any other word falls back to
 * what can be derived safely (radical position → structure, the slide's own
 * example sentence) rather than inventing content.
 */
import type { StrokeData, VocabSlide } from '../data/chineseData';
import { SECOND_EXAMPLE_MAP } from './chineseEngine';
import { getHsk3VocabStandard, hasCuratedHsk3Meta } from './hsk3Engine';

/* -------------------------------------------------------------------------- */
/* Pinyin helpers                                                              */
/* -------------------------------------------------------------------------- */

export type ToneNumber = 1 | 2 | 3 | 4 | 5;

const TONE_MARKS: Record<string, ToneNumber> = {
  ā: 1, ē: 1, ī: 1, ō: 1, ū: 1, ǖ: 1,
  á: 2, é: 2, í: 2, ó: 2, ú: 2, ǘ: 2,
  ǎ: 3, ě: 3, ǐ: 3, ǒ: 3, ǔ: 3, ǚ: 3,
  à: 4, è: 4, ì: 4, ò: 4, ù: 4, ǜ: 4,
};

/** Tone of one pinyin syllable; unmarked syllables are the neutral tone (5). */
export function getPinyinTone(syllable: string): ToneNumber {
  for (const ch of syllable.normalize('NFC')) {
    const tone = TONE_MARKS[ch.toLowerCase()];
    if (tone) return tone;
  }
  const numbered = syllable.match(/([1-5])$/);
  return numbered ? (Number(numbered[1]) as ToneNumber) : 5;
}

const VOWEL = 'aeiouüvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
const SYLLABLE_RE = new RegExp(
  `(?:zh|ch|sh|[bpmfdtnlgkhjqxzcsrwy])?[${VOWEL}]+(?:ng(?![${VOWEL}])|n(?![${VOWEL}])|r(?![${VOWEL}]))?`,
  'gi'
);

/**
 * Splits a pinyin string into syllables. Space-separated input is kept as is;
 * joined words ("wēnnuǎn") are split with a syllable pattern. Punctuation is
 * dropped.
 */
export function splitPinyinSyllables(pinyin: string): string[] {
  const clean = (pinyin || '').normalize('NFC').replace(/[^\p{L}\s'’-]/gu, ' ').trim();
  if (!clean) return [];
  const out: string[] = [];
  for (const token of clean.split(/[\s'’-]+/)) {
    if (!token) continue;
    const parts = token.match(SYLLABLE_RE);
    if (!parts || parts.join('').length !== token.length) {
      out.push(token);
    } else {
      out.push(...parts);
    }
  }
  return out;
}

/** Per-character pinyin when the syllable count matches the character count. */
export function alignPinyinToChars(pinyin: string, charCount: number): string[] | null {
  const syllables = splitPinyinSyllables(pinyin);
  return syllables.length === charCount ? syllables : null;
}

/** Per-character Hán Việt reading when the word count matches the character count. */
export function alignHanVietToChars(hanViet: string, charCount: number): string[] | null {
  const parts = (hanViet || '').trim().split(/\s+/).filter(Boolean);
  return parts.length === charCount ? parts : null;
}

/* -------------------------------------------------------------------------- */
/* Character structure                                                         */
/* -------------------------------------------------------------------------- */

export type CharStructure =
  | 'single'
  | 'left-right'
  | 'left-mid-right'
  | 'top-bottom'
  | 'top-mid-bottom'
  | 'full-enclosure'
  | 'half-enclosure';

export const STRUCTURE_LABELS: Record<CharStructure, { label: string; zh: string }> = {
  single: { label: 'Độc thể', zh: '独体字' },
  'left-right': { label: 'Trái – phải', zh: '左右结构' },
  'left-mid-right': { label: 'Trái – giữa – phải', zh: '左中右结构' },
  'top-bottom': { label: 'Trên – dưới', zh: '上下结构' },
  'top-mid-bottom': { label: 'Trên – giữa – dưới', zh: '上中下结构' },
  'full-enclosure': { label: 'Bao quanh', zh: '全包围结构' },
  'half-enclosure': { label: 'Nửa bao quanh', zh: '半包围结构' },
};

const LEFT_RADICALS = '亻氵扌讠忄犭纟钅饣礻衤冫阝口日月木女土火王石足目耳言马牛米禾车贝';
const TOP_RADICALS = '艹宀⺮雨穴罒爫亠耂冖';
const BOTTOM_RADICALS = '心灬皿';
const HALF_ENCLOSURE_RADICALS = '辶廴门广疒尸厂勹户';

/** Guess the structure from the radical when a character is not curated. */
export function inferStructureFromRadical(char: string, radicalGlyph: string): CharStructure | null {
  if (!radicalGlyph) return null;
  if (radicalGlyph === char) return 'single';
  if (radicalGlyph === '囗') return 'full-enclosure';
  if (HALF_ENCLOSURE_RADICALS.includes(radicalGlyph)) return 'half-enclosure';
  if (TOP_RADICALS.includes(radicalGlyph) || BOTTOM_RADICALS.includes(radicalGlyph)) return 'top-bottom';
  if (LEFT_RADICALS.includes(radicalGlyph)) return 'left-right';
  return null;
}

/** "氵 (Thủy - Nước)" → { glyph: "氵", name: "Thủy - Nước" } */
export function parseRadicalLabel(raw: string): { glyph: string; name: string } {
  const text = (raw || '').trim();
  const match = text.match(/^(\S+)\s*\((.+)\)\s*$/);
  if (match) return { glyph: match[1], name: match[2].trim() };
  const first = Array.from(text)[0] || '';
  return { glyph: /[⺀-鿿]/.test(first) ? first : '', name: text };
}

/* -------------------------------------------------------------------------- */
/* Curated characters                                                          */
/* -------------------------------------------------------------------------- */

export interface CharComponent {
  glyph: string;
  /** Vietnamese name of the component, e.g. "Bộ Thủy". */
  name: string;
  /** What it contributes: meaning (nghĩa), sound (âm) or shape (hình). */
  role: 'meaning' | 'sound' | 'shape';
  note: string;
}

interface CuratedChar {
  meaning: string;
  structure: CharStructure;
  parts: CharComponent[];
  tip: string;
}

const m = (glyph: string, name: string, note: string): CharComponent => ({ glyph, name, role: 'meaning', note });
const s = (glyph: string, name: string, note: string): CharComponent => ({ glyph, name, role: 'sound', note });
const h = (glyph: string, name: string, note: string): CharComponent => ({ glyph, name, role: 'shape', note });

const CURATED_CHARS: Record<string, CuratedChar> = {
  咱: { meaning: 'ta, mình (gồm cả người nghe)', structure: 'left-right', parts: [m('口', 'Bộ Khẩu', 'cái miệng — lời nói'), m('自', 'Tự', 'bản thân')], tip: 'Miệng nói “bản thân mình” cùng người nghe → chúng mình.' },
  们: { meaning: 'hậu tố số nhiều chỉ người', structure: 'left-right', parts: [m('亻', 'Bộ Nhân đứng', 'con người'), s('门', 'Môn', 'gợi âm “men”')], tip: 'Nhiều người đứng trước cửa (门) → số nhiều.' },
  换: { meaning: 'đổi, thay', structure: 'left-right', parts: [m('扌', 'Bộ Thủ', 'bàn tay'), s('奂', 'Hoán', 'gợi âm “huàn”')], tip: 'Đổi đồ thì phải dùng tay trao qua trao lại.' },
  空: { meaning: 'trống; không khí', structure: 'top-bottom', parts: [m('穴', 'Bộ Huyệt', 'cái hang'), s('工', 'Công', 'gợi âm “kōng”')], tip: 'Đào hang (穴) xong bên trong trống rỗng.' },
  调: { meaning: 'điều chỉnh', structure: 'left-right', parts: [m('讠', 'Bộ Ngôn', 'lời nói'), s('周', 'Chu', 'chu toàn, gợi âm')], tip: 'Dùng lời (讠) bàn cho chu toàn (周) → điều chỉnh.' },
  洗: { meaning: 'giặt, rửa', structure: 'left-right', parts: [m('氵', 'Bộ Thủy', 'nước'), s('先', 'Tiên', 'gợi âm “xǐ”')], tip: 'Có nước (氵) thì rửa trước (先).' },
  衣: { meaning: 'áo, quần áo', structure: 'single', parts: [h('衣', 'Y', 'hình cổ áo và hai vạt áo')], tip: 'Nét trên là cổ áo, phần dưới là vạt áo xòe ra.' },
  机: { meaning: 'máy móc; cơ hội', structure: 'left-right', parts: [m('木', 'Bộ Mộc', 'gỗ — máy xưa làm bằng gỗ'), s('几', 'Kỷ', 'gợi âm “jī”')], tip: 'Cỗ máy xưa đóng bằng gỗ (木).' },
  花: { meaning: 'hoa; tiêu (tiền)', structure: 'top-bottom', parts: [m('艹', 'Bộ Thảo', 'cây cỏ'), s('化', 'Hóa', 'biến hóa, gợi âm “huà”')], tip: 'Cây cỏ (艹) biến hóa (化) thành hoa.' },
  园: { meaning: 'vườn', structure: 'full-enclosure', parts: [m('囗', 'Bộ Vi', 'tường bao quanh'), s('元', 'Nguyên', 'gợi âm “yuán”')], tip: 'Khu đất có tường bao (囗) là khu vườn.' },
  挺: { meaning: 'khá, rất; thẳng', structure: 'left-right', parts: [m('扌', 'Bộ Thủ', 'bàn tay'), s('廷', 'Đình', 'gợi âm “tíng”')], tip: 'Tay (扌) đỡ cho thẳng đứng như sân đình (廷).' },
  初: { meaning: 'ban đầu', structure: 'left-right', parts: [m('衤', 'Bộ Y', 'quần áo'), m('刀', 'Bộ Đao', 'con dao')], tip: 'May áo, bước đầu tiên là dùng dao (刀) cắt vải (衤).' },
  中: { meaning: 'giữa, trung', structure: 'single', parts: [h('中', 'Trung', 'một nét sổ xuyên qua chính giữa')], tip: 'Mũi tên cắm trúng chính giữa hồng tâm.' },
  刻: { meaning: 'khắc; 15 phút', structure: 'left-right', parts: [s('亥', 'Hợi', 'gợi âm'), m('刂', 'Bộ Đao đứng', 'con dao khắc')], tip: 'Dao (刂) khắc vạch trên đồng hồ nước xưa — mỗi khắc 15 phút.' },
  愿: { meaning: 'mong muốn, bằng lòng', structure: 'top-bottom', parts: [s('原', 'Nguyên', 'gợi âm “yuán”'), m('心', 'Bộ Tâm', 'trái tim')], tip: 'Mong muốn xuất phát từ trái tim (心).' },
  意: { meaning: 'ý, ý nghĩ', structure: 'top-bottom', parts: [m('音', 'Âm', 'âm thanh, tiếng nói'), m('心', 'Bộ Tâm', 'trái tim')], tip: 'Tiếng nói (音) của trái tim (心) chính là ý nghĩ.' },
  龙: { meaning: 'rồng', structure: 'single', parts: [h('龙', 'Long', 'hình con rồng uốn mình')], tip: 'Nét cong móc là thân rồng uốn lượn, nét chấm là viên ngọc.' },
  温: { meaning: 'ấm; ôn (lại)', structure: 'left-right', parts: [m('氵', 'Bộ Thủy', 'nước'), s('昷', 'Ôn', 'mặt trời (日) trên cái bát (皿)')], tip: 'Mặt trời chiếu vào bát nước làm nước ấm lên.' },
  暖: { meaning: 'ấm', structure: 'left-right', parts: [m('日', 'Bộ Nhật', 'mặt trời'), s('爰', 'Viên', 'gợi âm “nuǎn”')], tip: 'Có mặt trời (日) thì ấm.' },
  狗: { meaning: 'con chó', structure: 'left-right', parts: [m('犭', 'Bộ Khuyển', 'loài chó, thú'), s('句', 'Câu', 'gợi âm “gōu”')], tip: 'Bộ Khuyển (犭) chỉ loài thú, 句 gợi âm “gǒu”.' },
  咖: { meaning: 'chữ phiên âm trong 咖啡', structure: 'left-right', parts: [m('口', 'Bộ Khẩu', 'đồ uống bằng miệng'), s('加', 'Gia', 'gợi âm “kā”')], tip: 'Thứ uống bằng miệng (口), đọc gần như “ca”.' },
  啡: { meaning: 'chữ phiên âm trong 咖啡', structure: 'left-right', parts: [m('口', 'Bộ Khẩu', 'đồ uống bằng miệng'), s('非', 'Phi', 'gợi âm “fēi”')], tip: '口 + 非 (fēi) → “fēi” trong cà phê.' },
  努: { meaning: 'gắng sức', structure: 'top-bottom', parts: [s('奴', 'Nô', 'người làm, gợi âm “nú”'), m('力', 'Bộ Lực', 'sức lực')], tip: 'Người làm (奴) dồn hết sức (力) → cố gắng.' },
  力: { meaning: 'sức lực', structure: 'single', parts: [h('力', 'Lực', 'hình cánh tay gồng sức')], tip: 'Giống cánh tay đang gồng cơ bắp.' },
  交: { meaning: 'giao; nộp; kết (bạn)', structure: 'single', parts: [h('交', 'Giao', 'người đứng bắt chéo chân')], tip: 'Hình người bắt chéo hai chân → giao nhau.' },
  通: { meaning: 'thông suốt', structure: 'half-enclosure', parts: [m('辶', 'Bộ Sước', 'bước đi trên đường'), s('甬', 'Dũng', 'gợi âm “tōng”')], tip: 'Đường đi (辶) không bị chặn → thông suốt.' },
  坚: { meaning: 'cứng, vững', structure: 'top-bottom', parts: [m('又', 'Phần trên', '〢 + 又: bàn tay nắm chặt'), m('土', 'Bộ Thổ', 'đất')], tip: 'Tay nắm chặt trên nền đất cứng → vững chắc.' },
  持: { meaning: 'cầm, giữ', structure: 'left-right', parts: [m('扌', 'Bộ Thủ', 'bàn tay'), s('寺', 'Tự', 'gợi âm “chí”')], tip: 'Tay (扌) giữ chặt không buông.' },
  包: { meaning: 'bao, gói, túi', structure: 'half-enclosure', parts: [m('勹', 'Bộ Bao', 'vòng tay bao bọc'), h('巳', 'Tị', 'đứa bé được ôm bên trong')], tip: 'Vòng tay (勹) ôm trọn em bé (巳) → bao bọc.' },
  容: { meaning: 'chứa, dung nạp', structure: 'top-bottom', parts: [m('宀', 'Bộ Miên', 'mái nhà'), m('谷', 'Cốc', 'thung lũng')], tip: 'Mái nhà rộng như thung lũng → chứa được nhiều.' },
  融: { meaning: 'tan chảy, hòa hợp', structure: 'left-right', parts: [m('鬲', 'Cách', 'cái nồi nấu'), s('虫', 'Trùng', 'gợi âm')], tip: 'Đun trong nồi (鬲) cho tan chảy hòa vào nhau.' },
  会: { meaning: 'biết; sẽ; họp', structure: 'top-bottom', parts: [m('人', 'Bộ Nhân', 'người'), m('云', 'Vân', 'mây')], tip: 'Người (人) tụ lại đông như mây (云) → hội họp.' },
  贯: { meaning: 'xuyên suốt', structure: 'top-bottom', parts: [m('毌', 'Quán', 'sợi dây xâu qua'), m('贝', 'Bộ Bối', 'vỏ sò — tiền xưa')], tip: 'Xâu tiền vỏ sò (贝) thành chuỗi liền mạch.' },
  明: { meaning: 'sáng; rõ', structure: 'left-right', parts: [m('日', 'Bộ Nhật', 'mặt trời'), m('月', 'Bộ Nguyệt', 'mặt trăng')], tip: 'Mặt trời + mặt trăng → sáng rõ.' },
  天: { meaning: 'trời; ngày', structure: 'single', parts: [h('天', 'Thiên', 'nét ngang trên đầu người (大)')], tip: 'Phía trên đầu người dang tay (大) là bầu trời.' },
  照: { meaning: 'chiếu; chụp; trông nom', structure: 'top-bottom', parts: [s('昭', 'Chiêu', 'sáng tỏ, gợi âm'), m('灬', 'Bộ Hỏa', 'lửa')], tip: 'Ánh lửa (灬) chiếu sáng (昭).' },
  顾: { meaning: 'ngoái nhìn; trông nom', structure: 'left-right', parts: [s('厄', 'Ách', 'gợi âm'), m('页', 'Bộ Hiệt', 'cái đầu')], tip: 'Quay đầu (页) lại nhìn → để ý, chăm lo.' },
  考: { meaning: 'thi; khảo', structure: 'top-bottom', parts: [m('耂', 'Bộ Lão', 'người già'), s('丂', 'Khảo', 'gợi âm “kǎo”')], tip: 'Người lớn tuổi (耂) ra đề kiểm tra con cháu.' },
  试: { meaning: 'thử', structure: 'left-right', parts: [m('讠', 'Bộ Ngôn', 'lời nói'), s('式', 'Thức', 'khuôn phép, gợi âm')], tip: 'Hỏi (讠) theo khuôn (式) để thử năng lực.' },
  旅: { meaning: 'đi xa, lữ hành', structure: 'left-right', parts: [m('方', 'Phương', 'cán cờ'), m('从', 'Tòng (biến thể)', 'đoàn người đi theo')], tip: 'Đoàn người đi theo lá cờ dẫn đường → lữ hành.' },
  行: { meaning: 'đi; được', structure: 'left-right', parts: [m('彳', 'Bộ Xích', 'bước chân trái'), m('亍', 'Xúc', 'bước chân phải')], tip: 'Chân trái (彳) rồi chân phải (亍) → đi.' },
  聪: { meaning: 'thính tai, thông minh', structure: 'left-right', parts: [m('耳', 'Bộ Nhĩ', 'cái tai'), s('总', 'Tổng', 'gợi âm “cōng”')], tip: 'Tai (耳) nghe được tất cả (总) → thông minh.' },
  既: { meaning: 'đã; vừa', structure: 'left-right', parts: [m('皀', 'Bát cơm', 'bát cơm đầy'), m('旡', 'Ký', 'người quay đầu đi')], tip: 'Ăn xong bát cơm rồi quay đi → “đã”.' },
  然: { meaning: 'như thế; đúng', structure: 'top-bottom', parts: [m('肰', 'Thịt chó', '月 (thịt) + 犬 (chó)'), m('灬', 'Bộ Hỏa', 'lửa')], tip: 'Thịt nướng trên lửa (灬) — nghĩa gốc là “đốt”, nay mượn nghĩa “như thế”.' },
};

export interface CharacterInsight {
  char: string;
  pinyin: string;
  hanViet: string;
  meaning: string;
  radicalGlyph: string;
  radicalName: string;
  strokeCount: number;
  structure: CharStructure | null;
  components: CharComponent[];
  tip: string;
  curated: boolean;
}

export function getCharacterInsight(
  stroke: StrokeData,
  extra: { hanViet?: string; pinyin?: string; meaning?: string } = {}
): CharacterInsight {
  const curated = CURATED_CHARS[stroke.char];
  const radical = parseRadicalLabel(stroke.radical);
  const strokeCount =
    stroke.hanziWriterStrokes?.length || stroke.strokeCount || stroke.strokes.length || 0;
  return {
    char: stroke.char,
    pinyin: extra.pinyin || stroke.pinyin,
    hanViet: extra.hanViet || '',
    meaning: curated?.meaning || extra.meaning || '',
    radicalGlyph: radical.glyph,
    radicalName: radical.name,
    strokeCount,
    structure: curated?.structure || inferStructureFromRadical(stroke.char, radical.glyph),
    components: curated?.parts || [],
    tip: curated?.tip || '',
    curated: Boolean(curated),
  };
}

/* -------------------------------------------------------------------------- */
/* Curated words                                                               */
/* -------------------------------------------------------------------------- */

export type CollocationType =
  | 'dong-tan'
  | 'dinh-trung'
  | 'trang-trung'
  | 'chu-vi'
  | 'dong-bo'
  | 'so-luong'
  | 'cau-truc';

export const COLLOCATION_TYPE_LABELS: Record<CollocationType, { label: string; zh: string }> = {
  'dong-tan': { label: 'Động – Tân', zh: '动宾' },
  'dinh-trung': { label: 'Định – Trung', zh: '定中' },
  'trang-trung': { label: 'Trạng – Trung', zh: '状中' },
  'chu-vi': { label: 'Chủ – Vị', zh: '主谓' },
  'dong-bo': { label: 'Động – Bổ', zh: '动补' },
  'so-luong': { label: 'Số – Lượng', zh: '数量' },
  'cau-truc': { label: 'Cặp liên từ', zh: '关联' },
};

export interface WordRef {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface CollocationItem extends WordRef {
  type: CollocationType | null;
}

export interface GrammarMistake {
  wrong: string;
  right: string;
  note: string;
}

export interface ExampleSentence {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

interface CuratedWord {
  mnemonic: string;
  mistake: GrammarMistake;
  collocations: [CollocationType, string, string, string][];
  synonyms?: [string, string, string][];
  antonyms?: [string, string, string][];
  related?: [string, string, string][];
  /** Only for words without a curated HSK 3.0 grammar entry. */
  formula?: string;
  formulaTitle?: string;
  example2?: ExampleSentence;
}

const CURATED_WORDS: Record<string, CuratedWord> = {
  咱们: {
    mnemonic: '咱 = 口 (miệng) + 自 (bản thân): nói “mình” mà kéo cả người nghe vào cùng phe.',
    mistake: { wrong: '咱们是越南人，你是中国人。', right: '我们是越南人，你是中国人。', note: '咱们 luôn gồm cả người nghe. Khi loại trừ người nghe phải dùng 我们.' },
    collocations: [['dinh-trung', '咱们班', 'zánmen bān', 'lớp mình'], ['dinh-trung', '咱们家', 'zánmen jiā', 'nhà mình'], ['chu-vi', '咱们走吧', 'zánmen zǒu ba', 'mình đi thôi']],
    synonyms: [['我们', 'wǒmen', 'chúng tôi, chúng ta']],
    antonyms: [['你们', 'nǐmen', 'các bạn (không gồm người nói)']],
  },
  换: {
    mnemonic: 'Bộ Thủ 扌 bên trái: đổi tiền, thay áo đều làm bằng tay.',
    mistake: { wrong: '我想换钱成人民币。', right: '我想把钱换成人民币。', note: 'Muốn nói “đổi A thành B” dùng 把 A 换成 B, không tách 换 … 成.' },
    collocations: [['dong-tan', '换钱', 'huàn qián', 'đổi tiền'], ['dong-tan', '换衣服', 'huàn yīfu', 'thay quần áo'], ['dong-tan', '换工作', 'huàn gōngzuò', 'đổi việc'], ['dong-bo', '换成', 'huànchéng', 'đổi thành']],
    synonyms: [['交换', 'jiāohuàn', 'trao đổi'], ['替换', 'tìhuàn', 'thay thế']],
    antonyms: [['保留', 'bǎoliú', 'giữ lại']],
  },
  空调: {
    mnemonic: '空 (không khí) + 调 (điều chỉnh) = máy điều chỉnh không khí.',
    mistake: { wrong: '我家有一个空调。', right: '我家有一台空调。', note: 'Máy móc, thiết bị dùng lượng từ 台, không dùng 个.' },
    collocations: [['dong-tan', '开空调', 'kāi kōngtiáo', 'bật điều hòa'], ['dong-tan', '关空调', 'guān kōngtiáo', 'tắt điều hòa'], ['dinh-trung', '中央空调', 'zhōngyāng kōngtiáo', 'điều hòa trung tâm'], ['so-luong', '一台空调', 'yì tái kōngtiáo', 'một chiếc điều hòa']],
    synonyms: [['冷气', 'lěngqì', 'máy lạnh (khẩu ngữ)']],
    antonyms: [['暖气', 'nuǎnqì', 'lò sưởi']],
  },
  洗衣机: {
    mnemonic: '洗 (giặt) + 衣 (áo) + 机 (máy) — ghép thẳng nghĩa: máy giặt áo.',
    mistake: { wrong: '我洗衣服用洗衣机。', right: '我用洗衣机洗衣服。', note: 'Cách thức “dùng cái gì” (用 …) đặt trước động từ chính, khác trật tự tiếng Việt.' },
    collocations: [['dong-tan', '用洗衣机', 'yòng xǐyījī', 'dùng máy giặt'], ['dong-tan', '修洗衣机', 'xiū xǐyījī', 'sửa máy giặt'], ['dinh-trung', '全自动洗衣机', 'quán zìdòng xǐyījī', 'máy giặt tự động'], ['so-luong', '一台洗衣机', 'yì tái xǐyījī', 'một chiếc máy giặt']],
    related: [['烘干机', 'hōnggānjī', 'máy sấy quần áo']],
  },
  花园: {
    mnemonic: '花 (hoa) + 园 (khu đất có tường bao 囗) = vườn hoa.',
    mistake: { wrong: '我家后面有一个园花。', right: '我家后面有一个花园。', note: 'Tiếng Trung đặt thành phần bổ nghĩa trước: “vườn hoa” là 花园 (hoa + vườn).' },
    collocations: [['dinh-trung', '小花园', 'xiǎo huāyuán', 'vườn hoa nhỏ'], ['dinh-trung', '屋顶花园', 'wūdǐng huāyuán', 'vườn trên sân thượng'], ['dong-tan', '逛花园', 'guàng huāyuán', 'dạo vườn hoa']],
    synonyms: [['花圃', 'huāpǔ', 'vườn ươm hoa, luống hoa']],
    related: [['公园', 'gōngyuán', 'công viên']],
  },
  挺: {
    mnemonic: '挺 = 扌 + 廷: tay đỡ cho thẳng — khẩu ngữ dùng như “khá là”.',
    mistake: { wrong: '他是挺学生。', right: '他是个挺好的学生。', note: '挺 là phó từ, chỉ đứng trước tính từ hoặc động từ tâm lý, không đứng trước danh từ.' },
    collocations: [['trang-trung', '挺好', 'tǐng hǎo', 'khá tốt'], ['trang-trung', '挺好吃的', 'tǐng hǎochī de', 'khá ngon'], ['trang-trung', '挺喜欢', 'tǐng xǐhuan', 'khá thích'], ['trang-trung', '挺不错', 'tǐng búcuò', 'khá được']],
    synonyms: [['很', 'hěn', 'rất'], ['相当', 'xiāngdāng', 'tương đối, khá là']],
    antonyms: [['有点儿', 'yǒudiǎnr', 'hơi (thường mang ý chê)']],
  },
  初中: {
    mnemonic: '初 (bước đầu) + 中 (trung học) = bậc trung học đầu tiên — cấp 2.',
    mistake: { wrong: '我妹妹在学初中。', right: '我妹妹在上初中。', note: 'Đi học một bậc học dùng 上 / 读, không dùng 学.' },
    collocations: [['dong-tan', '上初中', 'shàng chūzhōng', 'học cấp 2'], ['dinh-trung', '初中生', 'chūzhōngshēng', 'học sinh cấp 2'], ['dinh-trung', '初中同学', 'chūzhōng tóngxué', 'bạn học cấp 2'], ['chu-vi', '初中毕业', 'chūzhōng bìyè', 'tốt nghiệp cấp 2']],
    synonyms: [['初级中学', 'chūjí zhōngxué', 'trường trung học cơ sở']],
    related: [['小学', 'xiǎoxué', 'tiểu học'], ['高中', 'gāozhōng', 'cấp 3']],
  },
  刻: {
    mnemonic: '刂 (con dao) khắc vạch trên đồng hồ nước — mỗi vạch là 15 phút.',
    mistake: { wrong: '现在三点三刻钟。', right: '现在三点三刻。', note: 'Nói giờ không thêm 钟. 一刻钟 chỉ khoảng thời gian 15 phút.' },
    collocations: [['so-luong', '一刻钟', 'yí kè zhōng', '15 phút'], ['so-luong', '三点一刻', 'sān diǎn yí kè', '3 giờ 15'], ['so-luong', '差一刻', 'chà yí kè', 'kém 15 phút'], ['dong-tan', '刻字', 'kè zì', 'khắc chữ']],
    synonyms: [['十五分', 'shíwǔ fēn', '15 phút']],
  },
  愿意: {
    mnemonic: 'Cả 愿 và 意 đều có bộ Tâm 心 ở dưới: sẵn lòng từ trái tim.',
    mistake: { wrong: '我愿意你明天来。', right: '我希望你明天来。', note: '愿意 là chính mình sẵn lòng làm. Mong người khác làm thì dùng 希望.' },
    collocations: [['trang-trung', '很愿意', 'hěn yuànyì', 'rất sẵn lòng'], ['trang-trung', '不愿意', 'bú yuànyì', 'không muốn'], ['dong-tan', '愿意帮忙', 'yuànyì bāngmáng', 'sẵn lòng giúp'], ['dong-tan', '愿意参加', 'yuànyì cānjiā', 'sẵn lòng tham gia']],
    synonyms: [['乐意', 'lèyì', 'vui lòng'], ['肯', 'kěn', 'chịu, đồng ý']],
    antonyms: [['拒绝', 'jùjué', 'từ chối']],
  },
  龙: {
    mnemonic: 'Nét cong móc như thân rồng uốn lượn, nét chấm cuối là viên ngọc.',
    mistake: { wrong: '天上有一个龙。', right: '天上有一条龙。', note: 'Vật dài, uốn lượn (rồng, rắn, sông, cá) dùng lượng từ 条.' },
    collocations: [['so-luong', '一条龙', 'yì tiáo lóng', 'một con rồng'], ['dinh-trung', '龙舟', 'lóngzhōu', 'thuyền rồng'], ['dinh-trung', '龙年', 'lóng nián', 'năm Thìn'], ['dong-tan', '舞龙', 'wǔ lóng', 'múa rồng']],
    related: [['凤', 'fèng', 'phượng hoàng (long phượng)']],
  },
  温暖: {
    mnemonic: '温: mặt trời chiếu bát nước ấm; 暖: có mặt trời 日 là ấm.',
    mistake: { wrong: '他的话很温暖我。', right: '他的话温暖了我的心。', note: 'Khi 温暖 là động từ (“sưởi ấm”) thì mang tân ngữ trực tiếp, không thêm 很 phía trước.' },
    collocations: [['dong-tan', '温暖人心', 'wēnnuǎn rénxīn', 'sưởi ấm lòng người'], ['dong-tan', '感到温暖', 'gǎndào wēnnuǎn', 'cảm thấy ấm lòng'], ['dinh-trung', '温暖的家', 'wēnnuǎn de jiā', 'mái nhà ấm áp'], ['chu-vi', '阳光温暖', 'yángguāng wēnnuǎn', 'nắng ấm']],
    synonyms: [['暖和', 'nuǎnhuo', 'ấm (thời tiết, khẩu ngữ)'], ['温馨', 'wēnxīn', 'ấm cúng']],
    antonyms: [['寒冷', 'hánlěng', 'lạnh giá'], ['冷漠', 'lěngmò', 'lạnh nhạt']],
  },
  狗: {
    mnemonic: 'Bộ Khuyển 犭 chỉ loài chó, 句 gợi âm “gǒu”.',
    mistake: { wrong: '我家有一个狗。', right: '我家有一只狗。', note: 'Con vật nhỏ dùng 只 (chó cũng có thể dùng 条), không dùng 个.' },
    collocations: [['dong-tan', '养狗', 'yǎng gǒu', 'nuôi chó'], ['dong-tan', '遛狗', 'liù gǒu', 'dắt chó đi dạo'], ['dinh-trung', '小狗', 'xiǎogǒu', 'chó con'], ['so-luong', '一只狗', 'yì zhī gǒu', 'một con chó']],
    synonyms: [['犬', 'quǎn', 'chó (văn viết)']],
    related: [['猫', 'māo', 'con mèo']],
  },
  咖啡: {
    mnemonic: 'Hai chữ đều có bộ Khẩu 口 (thứ để uống); 加, 非 chỉ để ghi âm “kā fēi”.',
    mistake: { wrong: '我想喝一个咖啡。', right: '我想喝一杯咖啡。', note: 'Đồ uống đếm theo cốc/ly dùng 杯.' },
    collocations: [['dong-tan', '喝咖啡', 'hē kāfēi', 'uống cà phê'], ['so-luong', '一杯咖啡', 'yì bēi kāfēi', 'một ly cà phê'], ['dinh-trung', '咖啡馆', 'kāfēiguǎn', 'quán cà phê'], ['dinh-trung', '冰咖啡', 'bīng kāfēi', 'cà phê đá']],
    related: [['茶', 'chá', 'trà'], ['奶茶', 'nǎichá', 'trà sữa']],
  },
  努力: {
    mnemonic: 'Hai chữ cùng có bộ Lực 力: dồn sức gấp đôi.',
    mistake: { wrong: '他学习努力很。', right: '他学习很努力。', note: 'Phó từ chỉ mức độ (很, 非常) đứng trước tính từ, ngược với “chăm lắm” trong tiếng Việt.' },
    collocations: [['trang-trung', '努力学习', 'nǔlì xuéxí', 'chăm chỉ học'], ['trang-trung', '努力工作', 'nǔlì gōngzuò', 'làm việc chăm chỉ'], ['dong-tan', '付出努力', 'fùchū nǔlì', 'bỏ công sức'], ['chu-vi', '学习很努力', 'xuéxí hěn nǔlì', 'học rất chăm']],
    synonyms: [['认真', 'rènzhēn', 'nghiêm túc'], ['勤奋', 'qínfèn', 'cần cù']],
    antonyms: [['懒惰', 'lǎnduò', 'lười biếng'], ['放弃', 'fàngqì', 'bỏ cuộc']],
  },
  交通: {
    mnemonic: '交 (giao nhau) + 通 (thông suốt) — đường giao nhau mà vẫn đi lại thông suốt.',
    mistake: { wrong: '我坐交通去学校。', right: '我坐公共汽车去学校。', note: '交通 là hệ thống giao thông, không phải phương tiện. Phương tiện là 交通工具 hoặc tên xe cụ thể.' },
    collocations: [['dinh-trung', '交通工具', 'jiāotōng gōngjù', 'phương tiện giao thông'], ['dinh-trung', '公共交通', 'gōnggòng jiāotōng', 'giao thông công cộng'], ['dinh-trung', '交通规则', 'jiāotōng guīzé', 'luật giao thông'], ['chu-vi', '交通方便', 'jiāotōng fāngbiàn', 'đi lại thuận tiện']],
    related: [['堵车', 'dǔchē', 'tắc đường']],
  },
  坚持: {
    mnemonic: '坚: tay nắm chặt trên đất cứng; 持: tay 扌 giữ không buông.',
    mistake: { wrong: '你要坚持你的学习。', right: '你要坚持学习。', note: '坚持 đi thẳng với động từ (坚持 + V), không cần biến động từ thành danh từ.' },
    collocations: [['dong-tan', '坚持锻炼', 'jiānchí duànliàn', 'kiên trì tập luyện'], ['dong-tan', '坚持学习', 'jiānchí xuéxí', 'kiên trì học'], ['dong-bo', '坚持下去', 'jiānchí xiàqu', 'kiên trì tiếp'], ['dong-tan', '坚持意见', 'jiānchí yìjiàn', 'giữ vững ý kiến']],
    synonyms: [['坚定', 'jiāndìng', 'kiên định'], ['保持', 'bǎochí', 'duy trì']],
    antonyms: [['放弃', 'fàngqì', 'từ bỏ']],
  },
  包容: {
    mnemonic: '包: vòng tay ôm trọn; 容: mái nhà rộng như thung lũng.',
    mistake: { wrong: '请包容我今天迟到。', right: '请原谅我今天迟到了。', note: 'Xin lỗi một việc cụ thể dùng 原谅. 包容 là bao dung lâu dài với tính cách, khuyết điểm.' },
    collocations: [['dong-tan', '包容缺点', 'bāoróng quēdiǎn', 'bao dung khuyết điểm'], ['dong-tan', '包容别人', 'bāoróng biérén', 'bao dung người khác'], ['trang-trung', '互相包容', 'hùxiāng bāoróng', 'bao dung lẫn nhau'], ['dinh-trung', '包容的心', 'bāoróng de xīn', 'tấm lòng bao dung']],
    synonyms: [['宽容', 'kuānróng', 'khoan dung'], ['原谅', 'yuánliàng', 'tha thứ']],
    antonyms: [['计较', 'jìjiào', 'so đo'], ['挑剔', 'tiāoti', 'bới móc']],
  },
  融会贯通: {
    mnemonic: '融 (tan hòa) + 会 (hội tụ) + 贯 (xâu chuỗi) + 通 (thông suốt).',
    mistake: { wrong: '我融会贯通这本书。', right: '我把这本书的知识融会贯通了。', note: 'Thành ngữ này thường làm vị ngữ trong câu 把 + kiến thức + 融会贯通.' },
    collocations: [['cau-truc', '把知识融会贯通', 'bǎ zhīshi rónghuì guàntōng', 'nắm thấu kiến thức'], ['dong-bo', '学得融会贯通', 'xué de rónghuì guàntōng', 'học đến mức thông suốt'], ['trang-trung', '真正融会贯通', 'zhēnzhèng rónghuì guàntōng', 'thật sự thông thạo']],
    synonyms: [['举一反三', 'jǔ yī fǎn sān', 'suy một ra ba'], ['触类旁通', 'chù lèi páng tōng', 'hiểu một biết mười']],
    antonyms: [['死记硬背', 'sǐ jì yìng bèi', 'học vẹt'], ['一知半解', 'yì zhī bàn jiě', 'hiểu nửa vời']],
  },
  明天: {
    mnemonic: '明 = 日 + 月: qua một ngày một đêm, mặt trời mọc là ngày mai.',
    mistake: { wrong: '我去北京明天。', right: '我明天去北京。', note: 'Từ chỉ thời gian đứng trước động từ (hoặc đầu câu), không đặt cuối câu như tiếng Việt.' },
    collocations: [['dinh-trung', '明天早上', 'míngtiān zǎoshang', 'sáng mai'], ['dinh-trung', '明天的天气', 'míngtiān de tiānqì', 'thời tiết ngày mai'], ['chu-vi', '明天见', 'míngtiān jiàn', 'mai gặp nhé']],
    synonyms: [['明日', 'míngrì', 'ngày mai (văn viết)']],
    antonyms: [['昨天', 'zuótiān', 'hôm qua']],
    related: [['今天', 'jīntiān', 'hôm nay'], ['后天', 'hòutiān', 'ngày kia']],
  },
  照顾: {
    mnemonic: '照 (soi sáng) + 顾 (ngoái đầu nhìn): luôn dõi theo để chăm lo.',
    mistake: { wrong: '我在家照顾给妈妈。', right: '我在家照顾妈妈。', note: '照顾 mang tân ngữ trực tiếp, không cần 给.' },
    collocations: [['dong-tan', '照顾孩子', 'zhàogù háizi', 'chăm con'], ['dong-tan', '照顾老人', 'zhàogù lǎorén', 'chăm người già'], ['dong-tan', '照顾自己', 'zhàogù zìjǐ', 'tự chăm sóc bản thân'], ['trang-trung', '好好照顾', 'hǎohǎo zhàogù', 'chăm sóc chu đáo']],
    synonyms: [['关心', 'guānxīn', 'quan tâm'], ['照料', 'zhàoliào', 'chăm nom']],
    antonyms: [['忽视', 'hūshì', 'lơ là, bỏ mặc']],
  },
  考试: {
    mnemonic: '考 (người lớn ra đề) + 试 (hỏi để thử) = kỳ thi.',
    mistake: { wrong: '我明天考试汉语。', right: '我明天考汉语。', note: '考试 là động từ ly hợp, không mang tân ngữ. Muốn nêu môn thi dùng 考 + môn, hoặc 有 … 考试.' },
    collocations: [['dong-tan', '参加考试', 'cānjiā kǎoshì', 'dự thi'], ['dong-tan', '准备考试', 'zhǔnbèi kǎoshì', 'chuẩn bị thi'], ['dong-tan', '通过考试', 'tōngguò kǎoshì', 'thi đỗ'], ['dinh-trung', '期末考试', 'qīmò kǎoshì', 'thi cuối kỳ']],
    synonyms: [['测验', 'cèyàn', 'bài kiểm tra']],
    related: [['复习', 'fùxí', 'ôn tập'], ['成绩', 'chéngjì', 'điểm số']],
  },
  旅行: {
    mnemonic: '旅: đoàn người theo cờ; 行: bước chân trái phải — cùng nhau đi xa.',
    mistake: { wrong: '我想旅行北京。', right: '我想去北京旅行。', note: '旅行 không mang tân ngữ chỉ nơi chốn. Dùng 去 + địa điểm + 旅行.' },
    collocations: [['dinh-trung', '旅行社', 'lǚxíngshè', 'công ty du lịch'], ['dinh-trung', '旅行计划', 'lǚxíng jìhuà', 'kế hoạch du lịch'], ['trang-trung', '出国旅行', 'chūguó lǚxíng', 'du lịch nước ngoài'], ['dong-tan', '去旅行', 'qù lǚxíng', 'đi du lịch']],
    synonyms: [['旅游', 'lǚyóu', 'du lịch'], ['游览', 'yóulǎn', 'tham quan']],
  },
  聪明: {
    mnemonic: '聪: tai 耳 nghe được tất cả; 明: mặt trời và mặt trăng soi sáng.',
    mistake: { wrong: '他是很聪明。', right: '他很聪明。', note: 'Tính từ làm vị ngữ trực tiếp, không cần 是.' },
    collocations: [['trang-trung', '很聪明', 'hěn cōngming', 'rất thông minh'], ['dinh-trung', '聪明的孩子', 'cōngming de háizi', 'đứa trẻ thông minh'], ['chu-vi', '头脑聪明', 'tóunǎo cōngming', 'đầu óc nhanh nhạy']],
    synonyms: [['机灵', 'jīling', 'lanh lợi'], ['聪慧', 'cōnghuì', 'thông tuệ']],
    antonyms: [['笨', 'bèn', 'ngốc, chậm'], ['愚蠢', 'yúchǔn', 'ngu dốt']],
    formula: 'Chủ ngữ + 很 / 非常 + 聪明  |  聪明 + 的 + Danh từ',
    formulaTitle: 'Tính từ làm vị ngữ và định ngữ',
    example2: { hanzi: '这个孩子又聪明又可爱。', pinyin: 'Zhège háizi yòu cōngming yòu kě’ài.', meaning: 'Đứa bé này vừa thông minh vừa đáng yêu.' },
  },
  既然: {
    mnemonic: '既 = bát cơm 皀 + người quay đi 旡: ăn xong rồi → “đã”.',
    mistake: { wrong: '既然你累了，所以休息吧。', right: '既然你累了，就休息吧。', note: '既然 đi với 就 / 那么, không đi với 所以 (所以 đi với 因为).' },
    collocations: [['cau-truc', '既然…就…', 'jìrán… jiù…', 'đã… thì…'], ['cau-truc', '既然…那么…', 'jìrán… nàme…', 'đã… vậy thì…'], ['cau-truc', '既然如此', 'jìrán rúcǐ', 'đã như vậy thì']],
    related: [['因为', 'yīnwèi', 'bởi vì']],
    formula: '既然 + Mệnh đề (sự thật đã biết) + , + Chủ ngữ + 就 + Kết luận',
    formulaTitle: 'Câu suy luận từ một sự thật đã biết',
    example2: { hanzi: '既然下雨了，我们就在家看电影吧。', pinyin: 'Jìrán xià yǔ le, wǒmen jiù zài jiā kàn diànyǐng ba.', meaning: 'Trời đã mưa rồi thì mình ở nhà xem phim nhé.' },
  },
};

/* -------------------------------------------------------------------------- */
/* Grammar                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * "A + B  |  C + D" → [["A","B"],["C","D"]]. Alternatives are separated by
 * "|" or by a slash surrounded by two spaces; "+" separates the pills.
 */
export function parseGrammarFormula(formula: string): string[][] {
  return (formula || '')
    .split(/\s*\|\s*|\s{2,}\/\s{2,}/)
    .map((alt) =>
      alt
        .split(/\s+\+\s+/)
        .map((p) => p.trim())
        .filter(Boolean)
    )
    .filter((alt) => alt.length > 0);
}

/** Example sentences in the deck are space-separated for highlighting; show them joined. */
export function compactChineseSentence(text: string): string {
  return (text || '').replace(/(?<=[　-鿿＀-￯])\s+(?=[　-鿿＀-￯])/g, '').trim();
}

/* -------------------------------------------------------------------------- */
/* Word insight                                                                */
/* -------------------------------------------------------------------------- */

export interface WordInsight {
  mnemonic: string;
  formulaTitle: string;
  formulas: string[][];
  mistakes: GrammarMistake[];
  examples: ExampleSentence[];
  collocations: CollocationItem[];
  synonyms: WordRef[];
  antonyms: WordRef[];
  related: WordRef[];
  curated: boolean;
}

const toRefs = (list?: [string, string, string][]): WordRef[] =>
  (list || []).map(([hanzi, pinyin, meaning]) => ({ hanzi, pinyin, meaning }));

const GENERIC_MISTAKES: { test: RegExp; mistake: (w: string) => GrammarMistake }[] = [
  {
    test: /TÍNH TỪ/,
    mistake: (w) => ({ wrong: `他是很${w}。`, right: `他很${w}。`, note: 'Tính từ làm vị ngữ trực tiếp, không cần 是.' }),
  },
  {
    test: /THỜI GIAN/,
    mistake: (w) => ({ wrong: `我去学校${w}。`, right: `我${w}去学校。`, note: 'Từ chỉ thời gian đứng trước động từ, không đặt cuối câu.' }),
  },
];

export function getWordInsight(slide: VocabSlide): WordInsight {
  const curated = CURATED_WORDS[slide.hanzi];
  const meta = getHsk3VocabStandard(slide);
  const hasCuratedGrammar = hasCuratedHsk3Meta(slide.hanzi);

  const formulaText = hasCuratedGrammar ? meta.grammarFormula : curated?.formula || '';
  const formulaTitle = hasCuratedGrammar ? meta.grammarTitle : curated?.formulaTitle || '';

  const examples: ExampleSentence[] = [];
  if (slide.exampleHanzi) {
    examples.push({
      hanzi: compactChineseSentence(slide.exampleHanzi),
      pinyin: slide.examplePinyin,
      meaning: slide.exampleMeaning,
    });
  }
  const grammarExampleIsNew =
    hasCuratedGrammar &&
    compactChineseSentence(meta.grammarExampleHanzi) !== compactChineseSentence(slide.exampleHanzi);
  const second: ExampleSentence | undefined = grammarExampleIsNew
    ? {
        hanzi: compactChineseSentence(meta.grammarExampleHanzi),
        pinyin: meta.grammarExamplePinyin,
        meaning: meta.grammarExampleMeaning,
      }
    : curated?.example2 || SECOND_EXAMPLE_MAP[slide.hanzi];
  if (second && second.hanzi && second.hanzi !== examples[0]?.hanzi) {
    examples.push({ ...second, hanzi: compactChineseSentence(second.hanzi) });
  }

  const pos = (slide.partOfSpeech || '').toUpperCase();
  const genericMistake = GENERIC_MISTAKES.find((g) => g.test.test(pos));
  const mistakes = curated
    ? [curated.mistake]
    : genericMistake && slide.hanzi
    ? [genericMistake.mistake(slide.hanzi)]
    : [];

  return {
    mnemonic: curated?.mnemonic || '',
    formulaTitle,
    formulas: parseGrammarFormula(formulaText),
    mistakes,
    examples: examples.slice(0, 2),
    collocations: curated
      ? curated.collocations.map(([type, hanzi, pinyin, meaning]) => ({ type, hanzi, pinyin, meaning }))
      : [],
    synonyms: toRefs(curated?.synonyms),
    antonyms: toRefs(curated?.antonyms),
    related: toRefs(curated?.related),
    curated: Boolean(curated),
  };
}

export function hasCuratedWordInsight(hanzi: string): boolean {
  return Boolean(CURATED_WORDS[hanzi]);
}
