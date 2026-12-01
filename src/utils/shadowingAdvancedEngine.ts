/**
 * Advanced Shadowing, Tone Sandhi, Prosody, Adaptive Pinyin & Graded Content Engine
 * Inspired by Todaii Chinese & Hanzii Dict, engineered for Đôn Đôn HSK.
 */
import type { VocabSlide } from '../data/chineseData';
import { CHAR_META_DICTIONARY, SMART_HANZI_DICTIONARY } from './chineseEngine';
import { alignPinyinToChars, getPinyinTone, splitPinyinSyllables } from './lessonInsights';
import { getContextualPinyin, getPinyinSyllableArrayForHanzi } from './polyphonicTts';
import { scoreBestAlternative, type SentenceScore, type SyllableScore, toneless } from './pronunciationScoring';
import { parseHskLevel, type HskLevel } from './shadowing';

/** Nghĩa tạm khi từ điển không có từ này. Giao diện nên ẩn nó thay vì hiển thị. */
export const UNKNOWN_WORD_MEANING_VI = 'Từ vựng tiếng Trung trong ngữ cảnh câu';

export type PinyinDisplayFilter = 'all' | 'none' | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type HskUnderlineMode = 'all' | 'target-and-above' | 'none';
export type ChineseScriptMode = 'simplified' | 'traditional';
export type ShadowingTopicCategory =
  | 'all'
  | 'doi-song'
  | 'am-thuc'
  | 'du-lich'
  | 'cong-nghe'
  | 'kinh-te'
  | 'giao-duc'
  | 'thuong-mai'
  | 'xa-hoi'
  | 'the-thao';

export const SHADOWING_TOPIC_LABELS: Record<ShadowingTopicCategory, string> = {
  all: 'Tất cả chủ đề',
  'doi-song': 'Đời sống',
  'am-thuc': 'Ẩm thực',
  'du-lich': 'Du lịch',
  'cong-nghe': 'Công nghệ',
  'kinh-te': 'Kinh tế',
  'giao-duc': 'Giáo dục',
  'thuong-mai': 'Thương mại',
  'xa-hoi': 'Xã hội',
  'the-thao': 'Thể thao & Giải trí',
};

export const SHADOWING_SPEED_OPTIONS = [
  { value: 0.5, label: '0.5×', hint: 'Rất chậm' },
  { value: 0.75, label: '0.75×', hint: 'Chậm rõ âm' },
  { value: 0.9, label: '0.9×', hint: 'Vừa phải' },
  { value: 1.0, label: '1.0×', hint: 'Bản xứ' },
  { value: 1.25, label: '1.25×', hint: 'Nhanh phản xạ' },
] as const;

export interface ToneSandhiRuleHit {
  /** Word or character sequence where sandhi occurs (e.g. "你好", "不对", "一个") */
  phrase: string;
  /** Original citation pinyin (e.g. "nǐ hǎo") */
  originalPinyin: string;
  /** Spoken surface pinyin after sandhi (e.g. "ní hǎo") */
  spokenPinyin: string;
  /** Rule category */
  ruleType: 'third-tone' | 'bu-sandhi' | 'yi-sandhi';
  /** Pedagogical explanation in Vietnamese */
  explanationVi: string;
  /** Character start index in the sentence (Hanzi-only index) */
  startHanziIndex: number;
  /** Character end index (inclusive, Hanzi-only index) */
  endHanziIndex: number;
}

export interface ProsodyAnalysis {
  /** Sentence with "/" (short pause) and "//" (clause/sentence boundary) inserted */
  annotatedHanzi: string;
  /** Array of tone sandhi rules active in this sentence */
  sandhiRules: ToneSandhiRuleHit[];
  /** Hanzi-only indices that carry primary sentence stress */
  stressedHanziIndices: number[];
  /** Hanzi-only indices after which a breath pause "/" or "//" occurs */
  pauseAfterHanziIndices: Record<number, '/' | '//'>;
  /** Full spoken Pinyin string with sandhi applied */
  spokenPinyinLine: string;
}

export interface TokenizedShadowWord {
  id: string;
  hanzi: string;
  traditional: string;
  pinyin: string;
  spokenPinyin: string;
  sinoViet: string;
  meaningVi: string;
  classifier?: string;
  hskLevel: number; // 1..9 (7 means 7-9)
  isPunctuation: boolean;
  startHanziIndex: number;
  endHanziIndex: number;
  sandhiRule?: ToneSandhiRuleHit;
  isStressed: boolean;
  pauseMarkerAfter?: '/' | '//';
  chars: Array<{
    char: string;
    traditionalChar: string;
    pinyin: string;
    spokenPinyin: string;
    hanziIndex: number;
  }>;
}

export interface ThreeMetricShadowScore {
  totalScore: number;
  accuracyScore: number;
  toneScore: number;
  fluencyScore: number;
  pacingRatio: number;
  pacingFeedbackVi: string;
  sandhiMasteredCount: number;
  baseSentenceScore: SentenceScore;
}

export interface GradedShadowLine {
  id: string;
  speaker?: 'A' | 'B' | 'Narrator';
  speakerName?: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  startTimeSec: number;
  endTimeSec: number;
}

export interface GradedShadowArticle {
  id: string;
  title: string;
  titleVi: string;
  topic: Exclude<ShadowingTopicCategory, 'all'>;
  hskLevel: number; // 1..7
  format: 'news' | 'dialogue' | 'video';
  durationSec: number;
  summaryVi: string;
  grammarNote: string;
  videoThemeGradient?: string;
  keyVocab: string[];
  lines: GradedShadowLine[];
}

/* -------------------------------------------------------------------------- */
/* Simplified <-> Traditional Conversion Map (Common HSK 1-9 Characters)      */
/* -------------------------------------------------------------------------- */

const SIMP_TO_TRAD_MAP: Record<string, string> = {
  认: '認', 识: '識', 朋: '朋', 买: '買', 卖: '賣', 钱: '錢', 块: '塊', 两: '兩', 谢: '謝',
  给: '給', 饭: '飯', 馆: '館', 点: '點', 菜: '菜', 服: '服', 务: '務', 员: '員', 们: '們',
  喝: '喝', 什: '什', 么: '麼', 杯: '杯', 茶: '茶', 鸡: '雞', 蛋: '蛋', 汤: '湯', 请: '請',
  稍: '稍', 等: '等', 马: '馬', 上: '上', 来: '來', 春: '春', 节: '節', 国: '國', 最: '最',
  重: '重', 要: '要', 日: '日', 家: '家', 户: '戶', 打: '打', 扫: '掃', 房: '房', 货: '貨',
  除: '除', 夕: '夕', 晚: '晚', 全: '全', 吃: '吃', 团: '團', 圆: '圓', 孩: '孩', 喜: '喜',
  欢: '歡', 收: '收', 到: '到', 红: '紅', 包: '包', 放: '放', 烟: '煙', 花: '花', 互: '互',
  相: '相', 拜: '拜', 说: '說', 吉: '吉', 祥: '祥', 话: '話', 骑: '騎', 车: '車', 多: '多',
  近: '近', 几: '幾', 年: '年', 越: '越', 开: '開', 始: '始', 自: '自', 行: '行', 锻: '鍛',
  炼: '煉', 身: '身', 体: '體', 方: '方', 面: '面', 环: '環', 保: '保', 城: '城', 市: '市',
  增: '增', 加: '加', 道: '道', 公: '公', 共: '共', 专: '專', 建: '建', 议: '議', 时: '時',
  定: '定', 注: '注', 意: '意', 安: '安', 床: '床', 前: '前', 明: '明', 月: '月', 光: '光',
  疑: '疑', 是: '是', 地: '地', 霜: '霜', 举: '舉', 头: '頭', 望: '望', 低: '低', 思: '思',
  故: '故', 乡: '鄉', 眠: '眠', 觉: '覺', 晓: '曉', 处: '處', 闻: '聞', 啼: '啼', 鸟: '鳥',
  夜: '夜', 风: '風', 雨: '雨', 声: '聲', 落: '落', 知: '知', 少: '少', 白: '白', 依: '依',
  山: '山', 尽: '盡', 黄: '黃', 河: '河', 入: '入', 海: '海', 流: '流', 欲: '欲', 穷: '窮',
  千: '千', 里: '里', 目: '目', 更: '更', 层: '層', 楼: '樓', 锄: '鋤', 禾: '禾', 当: '當',
  午: '午', 汗: '汗', 滴: '滴', 下: '下', 土: '土', 谁: '誰', 盘: '盤', 中: '中', 餐: '餐',
  粒: '粒', 皆: '皆', 辛: '辛', 苦: '苦', 个: '個', 鹂: '鸝', 鸣: '鳴', 翠: '翠', 柳: '柳',
  鹭: '鷺', 青: '青', 天: '天', 窗: '窗', 含: '含', 西: '西', 岭: '嶺', 秋: '秋', 雪: '雪',
  门: '門', 泊: '泊', 东: '東', 吴: '吳', 万: '萬', 船: '船', 长: '長', 江: '江', 尾: '尾',
  见: '見', 饮: '飲', 水: '水', 调: '調', 歌: '歌', 选: '選', 苏: '蘇', 轼: '軾', 悲: '悲',
  离: '離', 合: '合', 阴: '陰', 晴: '晴', 缺: '缺', 但: '但', 愿: '願', 久: '久', 婵: '嬋',
  娟: '娟', 农: '農', 民: '民', 田: '田', 干: '幹', 活: '活', 只: '隻', 兔: '兔', 撞: '撞',
  树: '樹', 桩: '樁', 死: '死', 得: '得', 非: '非', 常: '常', 高: '高', 兴: '興', 从: '從',
  那: '那', 起: '起', 守: '守', 着: '著', 结: '結', 果: '果', 庄: '莊', 稼: '稼', 荒: '荒',
  没: '沒', 再: '再', 坐: '坐', 过: '過', 剑: '劍', 掉: '掉', 进: '進', 急: '急', 边: '邊',
  刻: '刻', 记: '記', 号: '號', 岸: '岸', 这: '這', 找: '找', 可: '可', 直: '直', 走: '走',
  还: '還', 留: '留', 原: '原', 事: '事', 看: '看', 变: '變', 化: '化', 像: '像', 求: '求',
  样: '樣', 早: '早', 晨: '晨', 外: '外', 叶: '葉', 慢: '慢', 端: '端', 热: '熱', 玻: '玻',
  音: '音', 被: '被', 洗: '洗', 轻: '輕', 远: '遠', 忽: '忽', 然: '然', 静: '靜', 种: '種',
  获: '獲', 学: '學', 习: '習', 汉: '漢', 语: '語', 温: '溫', 暖: '暖', 词: '詞', 典: '典',
  银: '銀', 电: '電', 脑: '腦', 机: '機', 网: '網', 络: '絡', 经: '經', 济: '濟', 发: '發',
  展: '展', 现: '現', 在: '在', 铁: '鐵', 票: '票', 贵: '貴', 便: '便', 宜: '宜', 支: '支',
  付: '付', 宝: '寶', 微: '微', 信: '信', 码: '碼', 智: '智', 能: '能',
  贸: '貿', 易: '易', 跨: '跨', 境: '境', 商: '商', 遇: '遇', 南: '南',
  北: '北', 京: '京', 奶: '奶', 糖: '糖', 冰: '冰', 站: '站', 旅: '旅', 游: '遊',
  读: '讀', 书: '書', 惯: '慣', 纸: '紙', 质: '質', 屏: '屏', 幕: '幕', 护: '護',
  眼: '眼', 健: '健', 康: '康', 运: '運', 动: '動', 跑: '跑', 步: '步', 压: '壓', 力: '力',
  坚: '堅', 持: '持', 练: '練', 师: '師', 题: '題', 难: '難', 努: '努', 功: '功', 业: '業',
};

const TRAD_TO_SIMP_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SIMP_TO_TRAD_MAP).map(([s, t]) => [t, s])
);

export function toTraditionalHanzi(text: string): string {
  return Array.from(text || '')
    .map((ch) => SIMP_TO_TRAD_MAP[ch] || ch)
    .join('');
}

export function toSimplifiedHanzi(text: string): string {
  return Array.from(text || '')
    .map((ch) => TRAD_TO_SIMP_MAP[ch] || ch)
    .join('');
}

/* -------------------------------------------------------------------------- */
/* Tone Conversion Helpers for Tone Sandhi                                    */
/* -------------------------------------------------------------------------- */

const VOWEL_TONE_TABLE: Record<string, [string, string, string, string, string]> = {
  a: ['a', 'ā', 'á', 'ǎ', 'à'],
  e: ['e', 'ē', 'é', 'ě', 'è'],
  i: ['i', 'ī', 'í', 'ǐ', 'ì'],
  o: ['o', 'ō', 'ó', 'ǒ', 'ò'],
  u: ['u', 'ū', 'ú', 'ǔ', 'ù'],
  ü: ['ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

const MARKED_TO_BASE_VOWEL: Record<string, string> = {};
for (const [base, forms] of Object.entries(VOWEL_TONE_TABLE)) {
  for (const f of forms) {
    MARKED_TO_BASE_VOWEL[f] = base;
  }
}

/**
 * Changes the tone mark of a single Pinyin syllable to `newTone` (1..4, or 0/5 for neutral).
 */
export function changeSyllableTone(syllable: string, newTone: 1 | 2 | 3 | 4 | 5): string {
  if (!syllable) return syllable;
  const chars = Array.from(syllable.normalize('NFC'));
  let replacedIdx = -1;
  let baseVowel = '';

  for (let i = 0; i < chars.length; i++) {
    const lower = chars[i].toLowerCase();
    if (MARKED_TO_BASE_VOWEL[lower] && lower !== MARKED_TO_BASE_VOWEL[lower]) {
      replacedIdx = i;
      baseVowel = MARKED_TO_BASE_VOWEL[lower];
      break;
    }
  }

  const toneIdx = newTone === 5 ? 0 : newTone;
  if (replacedIdx >= 0 && baseVowel) {
    const isUpper = chars[replacedIdx] !== chars[replacedIdx].toLowerCase();
    const nextChar = VOWEL_TONE_TABLE[baseVowel][toneIdx];
    chars[replacedIdx] = isUpper ? nextChar.toUpperCase() : nextChar;
    return chars.join('');
  }

  // If no existing mark was found, place mark on standard Pinyin nucleus rule (a > e > ou > last vowel)
  const plain = chars.join('');
  const lowerPlain = plain.toLowerCase();
  let targetPos = -1;
  if (lowerPlain.includes('a')) targetPos = lowerPlain.indexOf('a');
  else if (lowerPlain.includes('e')) targetPos = lowerPlain.indexOf('e');
  else if (lowerPlain.includes('ou')) targetPos = lowerPlain.indexOf('o');
  else {
    for (let i = lowerPlain.length - 1; i >= 0; i--) {
      if (VOWEL_TONE_TABLE[lowerPlain[i]]) {
        targetPos = i;
        break;
      }
    }
  }
  if (targetPos >= 0) {
    const v = lowerPlain[targetPos];
    const isUpper = chars[targetPos] !== v;
    const marked = VOWEL_TONE_TABLE[v][toneIdx];
    chars[targetPos] = isUpper ? marked.toUpperCase() : marked;
  }
  return chars.join('');
}

/* -------------------------------------------------------------------------- */
/* Tone Sandhi & Prosody Engine                                               */
/* -------------------------------------------------------------------------- */

const HANZI_RE = /[\u3400-\u9fff]/;
const CLAUSE_BREAK_RE = /[，、；：,:;]/;
const SENTENCE_END_RE = /[。！？!?.…]/;

const CITATION_TONE3_CHARS = new Set([
  '你', '好', '我', '很', '小', '可', '以', '水', '果', '老', '师', '早', '起', '跑',
  '洗', '澡', '手', '表', '管', '理', '展', '览', '馆', '演', '讲', '草', '稿', '友',
  '好', '理', '解', '永', '远', '美', '好', '只', '有', '旅', '游', '买', '米', '雨',
  '伞', '体', '检', '产', '品', '处', '理', '影', '响', '勇', '敢', '感', '想', '法',
  '语', '喜', '欢', '请', '等', '哪', '里', '几', '口', '姐', '每', '晚', '冷', '想',
  '把', '写', '给', '打', '久', '尺', '本', '笔', '五', '九', '两', '百', '秒',
]);

/**
 * Analyzes a Chinese sentence + Pinyin for:
 * 1. Third-tone sandhi (`3 + 3 -> 2 + 3`, e.g., `你好 nǐ hǎo -> ní hǎo`)
 * 2. `不 (bù)` sandhi before Tone 4 (`bù + 4 -> bú + 4`, e.g., `不对 bú duì`, `不要 bú yào`)
 * 3. `一 (yī)` sandhi (`yī + 4 -> yí + 4`, e.g., `一个 yí gè`; `yī + 1/2/3 -> yì`, e.g., `一天 yì tiān`)
 * 4. Prosody pause markers (`/` and `//`) and Sentence Stress indices.
 */
export function analyzeToneSandhiAndProsody(hanzi: string, pinyin: string): ProsodyAnalysis {
  const rawChars = Array.from(hanzi || '');
  const hanziRawPositions: number[] = [];
  const hanziChars: string[] = [];
  rawChars.forEach((c, rawIdx) => {
    if (HANZI_RE.test(c)) {
      hanziChars.push(c);
      hanziRawPositions.push(rawIdx);
    }
  });
  const autoSyls = getPinyinSyllableArrayForHanzi(hanzi);
  const alignedCandidate = pinyin ? alignPinyinToChars(pinyin, hanziChars.length) : null;
  const alignedSyls =
    alignedCandidate && alignedCandidate.length === hanziChars.length
      ? alignedCandidate
      : autoSyls;

  const citationSyls = hanziChars.map((ch, idx) => {
    const rawSyl = alignedSyls[idx] || autoSyls[idx] || CHAR_META_DICTIONARY[ch]?.pinyin || '';
    return rawSyl;
  });

  const spokenSyls = [...citationSyls];
  const sandhiRules: ToneSandhiRuleHit[] = [];

  for (let i = 0; i < hanziChars.length - 1; i++) {
    // Tone sandhi never crosses punctuation or pause boundaries (e.g., "你好！请问")
    const betweenSlice = rawChars.slice(hanziRawPositions[i] + 1, hanziRawPositions[i + 1]).join('');
    if (betweenSlice.trim().length > 0) {
      continue;
    }

    const ch1 = hanziChars[i];
    const ch2 = hanziChars[i + 1];
    const syl1 = citationSyls[i] || '';
    const syl2 = citationSyls[i + 1] || '';
    const tone1 = getPinyinTone(syl1);
    const tone2 = getPinyinTone(syl2);
    const base1 = toneless(syl1);

    // Rule A: 不 (bù) before Tone 4 -> bú
    if (ch1 === '不' && tone2 === 4) {
      const orig1 = changeSyllableTone(syl1 || 'bù', 4);
      const spoken1 = changeSyllableTone(syl1 || 'bù', 2);
      spokenSyls[i] = spoken1;
      sandhiRules.push({
        phrase: `${ch1}${ch2}`,
        originalPinyin: `${orig1} ${syl2}`,
        spokenPinyin: `${spoken1} ${syl2}`,
        ruleType: 'bu-sandhi',
        explanationVi: `Biến điệu của “不”: đứng trước thanh 4 (${ch2} - ${syl2}), “不 (bù)” đọc nâng lên thành thanh 2 “${spoken1}”.`,
        startHanziIndex: i,
        endHanziIndex: i + 1,
      });
      continue;
    }

    // Rule B: 一 (yī) sandhi before Tone 4 -> yí, before Tone 1/2/3 -> yì
    // Skip ordinal numbers like 第一 (dì-yī), 初一 (chūyī), 唯一 (wéiyī)
    const prevChar = i > 0 ? hanziChars[i - 1] : '';
    const isOrdinalYi = prevChar === '第' || prevChar === '初' || prevChar === '唯' || prevChar === '统';
    if (ch1 === '一' && !isOrdinalYi && (tone2 === 1 || tone2 === 2 || tone2 === 3 || tone2 === 4)) {
      const orig1 = changeSyllableTone(syl1 || 'yī', 1);
      if (tone2 === 4) {
        const spoken1 = changeSyllableTone(syl1 || 'yī', 2);
        spokenSyls[i] = spoken1;
        sandhiRules.push({
          phrase: `${ch1}${ch2}`,
          originalPinyin: `${orig1} ${syl2}`,
          spokenPinyin: `${spoken1} ${syl2}`,
          ruleType: 'yi-sandhi',
          explanationVi: `Biến điệu của “一”: đứng trước thanh 4 (${ch2} - ${syl2}), “一 (yī)” biến thành thanh 2 “${spoken1}”.`,
          startHanziIndex: i,
          endHanziIndex: i + 1,
        });
      } else {
        const spoken1 = changeSyllableTone(syl1 || 'yī', 4);
        spokenSyls[i] = spoken1;
        sandhiRules.push({
          phrase: `${ch1}${ch2}`,
          originalPinyin: `${orig1} ${syl2}`,
          spokenPinyin: `${spoken1} ${syl2}`,
          ruleType: 'yi-sandhi',
          explanationVi: `Biến điệu của “一”: đứng trước thanh ${tone2} (${ch2} - ${syl2}), “一 (yī)” biến thành thanh 4 “${spoken1}”.`,
          startHanziIndex: i,
          endHanziIndex: i + 1,
        });
      }
      continue;
    }

    // Rule C: 3 + 3 -> 2 + 3 (including cases where the input Pinyin already wrote ní hǎo for 你好)
    const isUnderlyingTone3First =
      tone1 === 3 || (tone1 === 2 && CITATION_TONE3_CHARS.has(ch1) && base1 !== 'yi' && base1 !== 'bu');
    if (isUnderlyingTone3First && tone2 === 3) {
      const orig1 = changeSyllableTone(syl1, 3);
      const spoken1 = changeSyllableTone(syl1, 2);
      spokenSyls[i] = spoken1;
      sandhiRules.push({
        phrase: `${ch1}${ch2}`,
        originalPinyin: `${orig1} ${syl2}`,
        spokenPinyin: `${spoken1} ${syl2}`,
        ruleType: 'third-tone',
        explanationVi: `Quy tắc 2 thanh 3 đi liền (3 + 3 → 2 + 3): “${ch1}${ch2}” (${orig1} ${syl2}) phát âm thực tế là “${spoken1} ${syl2}”.`,
        startHanziIndex: i,
        endHanziIndex: i + 1,
      });
    }
  }

  // Compute prosody pauses ('/' and '//') and primary sentence stress
  const pauseAfterHanziIndices: Record<number, '/' | '//'> = {};
  let hanziCursor = -1;
  let charsSinceBreak = 0;

  for (let r = 0; r < rawChars.length; r++) {
    const ch = rawChars[r];
    if (HANZI_RE.test(ch)) {
      hanziCursor += 1;
      charsSinceBreak += 1;
      // Add natural rhythmic phrase break "/" every 4-5 chars in long clauses
      const nextRaw = rawChars[r + 1] || '';
      const isBeforeConnector =
        ['因为', '所以', '虽然', '但是', '而且', '如果', '无论', '不仅', '一方面', '另一方面'].some(
          (conn) => hanzi.slice(r + 1).startsWith(conn)
        );
      if (isBeforeConnector && hanziCursor >= 1 && !pauseAfterHanziIndices[hanziCursor]) {
        pauseAfterHanziIndices[hanziCursor] = '/';
        charsSinceBreak = 0;
      } else if (
        charsSinceBreak >= 5 &&
        HANZI_RE.test(nextRaw) &&
        hanziChars.length - hanziCursor >= 3 &&
        !pauseAfterHanziIndices[hanziCursor]
      ) {
        pauseAfterHanziIndices[hanziCursor] = '/';
        charsSinceBreak = 0;
      }
    } else if (CLAUSE_BREAK_RE.test(ch) && hanziCursor >= 0) {
      pauseAfterHanziIndices[hanziCursor] = '/';
      charsSinceBreak = 0;
    } else if (SENTENCE_END_RE.test(ch) && hanziCursor >= 0) {
      pauseAfterHanziIndices[hanziCursor] = '//';
      charsSinceBreak = 0;
    }
  }
  if (hanziChars.length > 0 && !pauseAfterHanziIndices[hanziChars.length - 1]) {
    pauseAfterHanziIndices[hanziChars.length - 1] = '//';
  }

  // Determine stressed Hanzi indices (adverbs of degree, negations, question words, or main predicate)
  const stressedSet = new Set<number>();
  const STRESS_KEYWORDS = [
    '最', '非常', '特别', '真', '太', '一定', '必须', '千万', '从来', '越来越',
    '什么', '怎么', '为什么', '多少', '哪', '几', '不', '没', '别',
  ];
  for (const kw of STRESS_KEYWORDS) {
    let pos = 0;
    while (pos < hanziChars.length) {
      const joined = hanziChars.join('');
      const hit = joined.indexOf(kw, pos);
      if (hit === -1) break;
      for (let k = 0; k < kw.length; k++) stressedSet.add(hit + k);
      pos = hit + kw.length;
    }
  }
  // If no explicit stress keyword, stress the penultimate content word
  if (stressedSet.size === 0 && hanziChars.length >= 2) {
    stressedSet.add(Math.max(0, hanziChars.length - 2));
  }

  // Build annotatedHanzi string with '/' and '//'
  let annotatedHanzi = '';
  let hIdx = -1;
  for (let r = 0; r < rawChars.length; r++) {
    const ch = rawChars[r];
    annotatedHanzi += ch;
    if (HANZI_RE.test(ch)) {
      hIdx += 1;
      const nextRaw = rawChars[r + 1] || '';
      // If pause marker is directly on this character and next char is Hanzi, insert " / "
      if (pauseAfterHanziIndices[hIdx] === '/' && HANZI_RE.test(nextRaw)) {
        annotatedHanzi += ' / ';
      }
    } else if (CLAUSE_BREAK_RE.test(ch)) {
      annotatedHanzi += ' / ';
    } else if (SENTENCE_END_RE.test(ch)) {
      annotatedHanzi += ' // ';
    }
  }

  return {
    annotatedHanzi: annotatedHanzi.replace(/\s+/g, ' ').trim(),
    sandhiRules,
    stressedHanziIndices: Array.from(stressedSet).sort((a, b) => a - b),
    pauseAfterHanziIndices,
    spokenPinyinLine: spokenSyls.filter(Boolean).join(' '),
  };
}

/* -------------------------------------------------------------------------- */
/* Word-level Tokenizer + Adaptive Pinyin & HSK Level Highlighter             */
/* -------------------------------------------------------------------------- */

const CORE_WORD_META: Record<
  string,
  { pinyin: string; sinoViet: string; meaningVi: string; hsk: number; classifier?: string }
> = {
  你好: { pinyin: 'nǐ hǎo', sinoViet: 'nhĩ hảo', meaningVi: 'xin chào', hsk: 1 },
  请问: { pinyin: 'qǐngwèn', sinoViet: 'thỉnh vấn', meaningVi: 'xin hỏi (lịch sự)', hsk: 1 },
  一共: { pinyin: 'yígòng', sinoViet: 'nhất cộng', meaningVi: 'tổng cộng, hết thảy', hsk: 2 },
  我: { pinyin: 'wǒ', sinoViet: 'ngã', meaningVi: 'tôi, mình', hsk: 1 },
  你: { pinyin: 'nǐ', sinoViet: 'nhĩ', meaningVi: 'bạn, anh, chị', hsk: 1 },
  他: { pinyin: 'tā', sinoViet: 'tha', meaningVi: 'anh ấy, ông ấy', hsk: 1 },
  她: { pinyin: 'tā', sinoViet: 'tha', meaningVi: 'cô ấy, bà ấy', hsk: 1 },
  我们: { pinyin: 'wǒmen', sinoViet: 'ngã môn', meaningVi: 'chúng tôi, chúng ta', hsk: 1 },
  你们: { pinyin: 'nǐmen', sinoViet: 'nhĩ môn', meaningVi: 'các bạn', hsk: 1 },
  他们: { pinyin: 'tāmen', sinoViet: 'tha môn', meaningVi: 'họ, bọn họ', hsk: 1 },
  叫: { pinyin: 'jiào', sinoViet: 'khiếu', meaningVi: 'gọi là, tên là', hsk: 1 },
  什么: { pinyin: 'shénme', sinoViet: 'thập ma', meaningVi: 'cái gì, gì', hsk: 1 },
  名字: { pinyin: 'míngzi', sinoViet: 'danh tự', meaningVi: 'tên, họ tên', hsk: 1, classifier: '个 (gè)' },
  高兴: { pinyin: 'gāoxìng', sinoViet: 'cao hứng', meaningVi: 'vui vẻ, phấn khởi', hsk: 1 },
  认识: { pinyin: 'rènshi', sinoViet: 'nhận thức', meaningVi: 'quen biết, nhận ra', hsk: 1 },
  越南: { pinyin: 'Yuènán', sinoViet: 'Việt Nam', meaningVi: 'Việt Nam', hsk: 1 },
  中国: { pinyin: 'Zhōngguó', sinoViet: 'Trung Quốc', meaningVi: 'Trung Quốc', hsk: 1 },
  北京: { pinyin: 'Běijīng', sinoViet: 'Bắc Kinh', meaningVi: 'Bắc Kinh', hsk: 1 },
  上海: { pinyin: 'Shànghǎi', sinoViet: 'Thượng Hải', meaningVi: 'Thượng Hải', hsk: 1 },
  学习: { pinyin: 'xuéxí', sinoViet: 'học tập', meaningVi: 'học, học tập', hsk: 1 },
  汉语: { pinyin: 'Hànyǔ', sinoViet: 'Hán ngữ', meaningVi: 'tiếng Trung, tiếng Hán', hsk: 1, classifier: '门 (mén)' },
  老师: { pinyin: 'lǎoshī', sinoViet: 'lão sư', meaningVi: 'giáo viên, thầy cô', hsk: 1, classifier: '位 (wèi)' },
  朋友: { pinyin: 'péngyou', sinoViet: 'bằng hữu', meaningVi: 'bạn bè', hsk: 1, classifier: '个 / 位' },
  苹果: { pinyin: 'píngguǒ', sinoViet: 'bình quả', meaningVi: 'quả táo', hsk: 1, classifier: '个 / 斤' },
  多少钱: { pinyin: 'duōshao qián', sinoViet: 'đa thiểu tiền', meaningVi: 'bao nhiêu tiền', hsk: 1 },
  谢谢: { pinyin: 'xièxie', sinoViet: 'tạ tạ', meaningVi: 'cảm ơn', hsk: 1 },
  奶茶: { pinyin: 'nǎichá', sinoViet: 'nãi trà', meaningVi: 'trà sữa', hsk: 1, classifier: '杯 (bēi)' },
  今天: { pinyin: 'jīntiān', sinoViet: 'kim thiên', meaningVi: 'hôm nay', hsk: 1 },
  明天: { pinyin: 'míngtiān', sinoViet: 'minh thiên', meaningVi: 'ngày mai', hsk: 1 },
  现在: { pinyin: 'xiànzài', sinoViet: 'hiện tại', meaningVi: 'bây giờ, hiện nay', hsk: 1 },
  喜欢: { pinyin: 'xǐhuan', sinoViet: 'hỷ hoan', meaningVi: 'thích, yêu thích', hsk: 1 },
  服务员: { pinyin: 'fúwùyuán', sinoViet: 'phục vụ viên', meaningVi: 'nhân viên phục vụ', hsk: 2, classifier: '位 (wèi)' },
  点菜: { pinyin: 'diǎn cài', sinoViet: 'điểm thái', meaningVi: 'gọi món', hsk: 2 },
  鸡蛋: { pinyin: 'jīdàn', sinoViet: 'kê đản', meaningVi: 'trứng gà', hsk: 2, classifier: '个 (gè)' },
  马上: { pinyin: 'mǎshàng', sinoViet: 'mã thượng', meaningVi: 'ngay lập tức', hsk: 2 },
  一起: { pinyin: 'yìqǐ', sinoViet: 'nhất khởi', meaningVi: 'cùng nhau', hsk: 2 },
  已经: { pinyin: 'yǐjīng', sinoViet: 'dĩ kinh', meaningVi: 'đã... rồi', hsk: 2 },
  因为: { pinyin: 'yīnwèi', sinoViet: 'nhân vi', meaningVi: 'bởi vì', hsk: 2 },
  所以: { pinyin: 'suǒyǐ', sinoViet: 'sở dĩ', meaningVi: 'cho nên', hsk: 2 },
  非常: { pinyin: 'fēicháng', sinoViet: 'phi thường', meaningVi: 'vô cùng, rất', hsk: 2 },
  准备: { pinyin: 'zhǔnbèi', sinoViet: 'chuẩn bị', meaningVi: 'chuẩn bị', hsk: 2 },
  高铁: { pinyin: 'gāotiě', sinoViet: 'cao thiết', meaningVi: 'tàu cao tốc', hsk: 2, classifier: '趟 / 列' },
  方便: { pinyin: 'fāngbiàn', sinoViet: 'phương tiện', meaningVi: 'thuận tiện, tiện lợi', hsk: 3 },
  春节: { pinyin: 'Chūnjié', sinoViet: 'Xuân Tiết', meaningVi: 'Tết Nguyên đán', hsk: 3, classifier: '个 (gè)' },
  重要: { pinyin: 'zhòngyào', sinoViet: 'trọng yếu', meaningVi: 'quan trọng', hsk: 3 },
  节日: { pinyin: 'jiérì', sinoViet: 'tiết nhật', meaningVi: 'ngày lễ', hsk: 3, classifier: '个 (gè)' },
  打扫: { pinyin: 'dǎsǎo', sinoViet: 'đả tảo', meaningVi: 'quét dọn, dọn dẹp', hsk: 3 },
  文化: { pinyin: 'wénhuà', sinoViet: 'văn hóa', meaningVi: 'văn hóa', hsk: 3, classifier: '种 (zhǒng)' },
  感兴趣: { pinyin: 'gǎn xìngqù', sinoViet: 'cảm hứng thú', meaningVi: 'có hứng thú', hsk: 3 },
  虽然: { pinyin: 'suīrán', sinoViet: 'tuy nhiên', meaningVi: 'tuy rằng, mặc dù', hsk: 3 },
  但是: { pinyin: 'dànshì', sinoViet: 'đãn thị', meaningVi: 'nhưng, thế nhưng', hsk: 3 },
  努力: { pinyin: 'nǔlì', sinoViet: 'nỗ lực', meaningVi: 'cố gắng, nỗ lực', hsk: 3 },
  成功: { pinyin: 'chénggōng', sinoViet: 'thành công', meaningVi: 'thành công', hsk: 3 },
  温暖: { pinyin: 'wēnnuǎn', sinoViet: 'ôn noãn', meaningVi: 'ấm áp, đầm ấm', hsk: 3 },
  习惯: { pinyin: 'xíguàn', sinoViet: 'tập quán', meaningVi: 'thói quen, quen với', hsk: 3, classifier: '个 / 种' },
  电子: { pinyin: 'diànzǐ', sinoViet: 'điện tử', meaningVi: 'điện tử', hsk: 3 },
  阅读: { pinyin: 'yuèdú', sinoViet: 'duyệt đọc', meaningVi: 'đọc hiểu, đọc sách', hsk: 4 },
  锻炼: { pinyin: 'duànliàn', sinoViet: 'đoàn luyện', meaningVi: 'rèn luyện, tập luyện', hsk: 4 },
  环保: { pinyin: 'huánbǎo', sinoViet: 'hoàn bảo', meaningVi: 'bảo vệ môi trường', hsk: 4 },
  城市: { pinyin: 'chéngshì', sinoViet: 'thành thị', meaningVi: 'thành phố', hsk: 3, classifier: '座 (zuò)' },
  安全: { pinyin: 'ānquán', sinoViet: 'an toàn', meaningVi: 'an toàn', hsk: 4 },
  无论: { pinyin: 'wúlùn', sinoViet: 'vô luận', meaningVi: 'bất luận, dù cho', hsk: 4 },
  困难: { pinyin: 'kùnnan', sinoViet: 'khốn nạn', meaningVi: 'khó khăn', hsk: 4, classifier: '个 / 种' },
  放弃: { pinyin: 'fàngqì', sinoViet: 'phóng khí', meaningVi: 'từ bỏ, bỏ cuộc', hsk: 4 },
  坚持: { pinyin: 'jiānchí', sinoViet: 'kiên trì', meaningVi: 'kiên trì, bền bỉ', hsk: 4 },
  科技: { pinyin: 'kējì', sinoViet: 'khoa kỹ', meaningVi: 'khoa học công nghệ', hsk: 4 },
  发展: { pinyin: 'fāzhǎn', sinoViet: 'phát triển', meaningVi: 'phát triển', hsk: 4 },
  支付: { pinyin: 'zhīfù', sinoViet: 'chi phó', meaningVi: 'thanh toán, chi trả', hsk: 4 },
  现金: { pinyin: 'xiànjīn', sinoViet: 'hiện kim', meaningVi: 'tiền mặt', hsk: 4 },
  扫码: { pinyin: 'sǎo mǎ', sinoViet: 'tảo mã', meaningVi: 'quét mã QR', hsk: 4 },
  谨慎: { pinyin: 'jǐnshèn', sinoViet: 'cẩn thận', meaningVi: 'thận trọng, cẩn trọng', hsk: 5 },
  抱怨: { pinyin: 'bàoyuàn', sinoViet: 'báo oán', meaningVi: 'than phiền, oán trách', hsk: 5 },
  珍惜: { pinyin: 'zhēnxī', sinoViet: 'trân tích', meaningVi: 'trân trọng, quý trọng', hsk: 5 },
  资源: { pinyin: 'zīyuán', sinoViet: 'tư nguyên', meaningVi: 'tài nguyên', hsk: 5, classifier: '种 (zhǒng)' },
  跨境: { pinyin: 'kuàjìng', sinoViet: 'khoa cảnh', meaningVi: 'xuyên biên giới', hsk: 5 },
  电商: { pinyin: 'diànshāng', sinoViet: 'điện thương', meaningVi: 'thương mại điện tử', hsk: 5, classifier: '家 (jiā)' },
  机遇: { pinyin: 'jīyù', sinoViet: 'cơ ngộ', meaningVi: 'cơ hội, vận hội', hsk: 5, classifier: '个 (gè)' },
  合作: { pinyin: 'hézuò', sinoViet: 'hợp tác', meaningVi: 'hợp tác', hsk: 4 },
  挫折: { pinyin: 'cuòzhé', sinoViet: 'tỏa chiết', meaningVi: 'thất bại, trắc trở', hsk: 6 },
  积极: { pinyin: 'jījí', sinoViet: 'tích cực', meaningVi: 'tích cực', hsk: 4 },
  乐观: { pinyin: 'lèguān', sinoViet: 'lạc quan', meaningVi: 'lạc quan', hsk: 5 },
  人工智能: { pinyin: 'réngōng zhìnéng', sinoViet: 'nhân công trí năng', meaningVi: 'trí tuệ nhân tạo (AI)', hsk: 6 },
  深入浅出: { pinyin: 'shēnrù qiǎnchū', sinoViet: 'thâm nhập thiển xuất', meaningVi: 'sâu sắc mà dễ hiểu', hsk: 6 },
  城市化: { pinyin: 'chéngshìhuà', sinoViet: 'thành thị hóa', meaningVi: 'đô thị hóa', hsk: 6 },
  取决于: { pinyin: 'qǔjué yú', sinoViet: 'thủ quyết vu', meaningVi: 'phụ thuộc vào', hsk: 6 },
  音乐: { pinyin: 'yīnyuè', sinoViet: 'âm nhạc', meaningVi: 'âm nhạc', hsk: 2 },
  乐器: { pinyin: 'yuèqì', sinoViet: 'nhạc khí', meaningVi: 'nhạc cụ', hsk: 3 },
  快乐: { pinyin: 'kuàilè', sinoViet: 'khoái lạc', meaningVi: 'vui vẻ, hạnh phúc', hsk: 2 },
  觉得: { pinyin: 'juéde', sinoViet: 'giác đắc', meaningVi: 'cảm thấy', hsk: 2 },
  银行: { pinyin: 'yínháng', sinoViet: 'ngân hàng', meaningVi: 'ngân hàng', hsk: 3 },
  旅行: { pinyin: 'lǚxíng', sinoViet: 'lữ hành', meaningVi: 'du lịch', hsk: 2 },
  长大: { pinyin: 'zhǎngdà', sinoViet: 'trưởng đại', meaningVi: 'lớn lên, trưởng thành', hsk: 3 },
  睡觉: { pinyin: 'shuìjiào', sinoViet: 'thụy giáo', meaningVi: 'đi ngủ', hsk: 1 },
  视频: { pinyin: 'shìpín', sinoViet: 'thị tần', meaningVi: 'video', hsk: 2 },
  主题: { pinyin: 'zhǔtí', sinoViet: 'chủ đề', meaningVi: 'chủ đề', hsk: 3 },
  分享: { pinyin: 'fēnxiǎng', sinoViet: 'phân hưởng', meaningVi: 'chia sẻ', hsk: 3 },
  内容: { pinyin: 'nèiróng', sinoViet: 'nội dung', meaningVi: 'nội dung', hsk: 3 },
  表达: { pinyin: 'biǎodá', sinoViet: 'biểu đạt', meaningVi: 'diễn đạt, bày tỏ', hsk: 3 },
  方式: { pinyin: 'fāngshì', sinoViet: 'phương thức', meaningVi: 'cách thức, phương thức', hsk: 3 },
  生活: { pinyin: 'shēnghuó', sinoViet: 'sinh hoạt', meaningVi: 'cuộc sống, đời sống', hsk: 2 },
  美食: { pinyin: 'měishí', sinoViet: 'mỹ thực', meaningVi: 'ẩm thực, món ngon', hsk: 3 },
  电影: { pinyin: 'diànyǐng', sinoViet: 'điện ảnh', meaningVi: 'bộ phim, điện ảnh', hsk: 2 },
  故事: { pinyin: 'gùshi', sinoViet: 'cố sự', meaningVi: 'câu chuyện', hsk: 3 },
  细节: { pinyin: 'xìjié', sinoViet: 'tế tiết', meaningVi: 'chi tiết', hsk: 4 },
  场景: { pinyin: 'chǎngjǐng', sinoViet: 'trường cảnh', meaningVi: 'bối cảnh, khung cảnh', hsk: 4 },
  看点: { pinyin: 'kàndiǎn', sinoViet: 'khán điểm', meaningVi: 'điểm đáng chú ý', hsk: 4 },
  画面: { pinyin: 'huàmiàn', sinoViet: 'họa diện', meaningVi: 'hình ảnh, khung hình', hsk: 4 },
  展示: { pinyin: 'zhǎnshì', sinoViet: 'triển thị', meaningVi: 'thể hiện, trình bày', hsk: 4 },
  观察: { pinyin: 'guānchá', sinoViet: 'quan sát', meaningVi: 'quan sát', hsk: 4 },
  理解: { pinyin: 'lǐjiě', sinoViet: 'lý giải', meaningVi: 'hiểu, thông cảm', hsk: 3 },
  核心: { pinyin: 'héxīn', sinoViet: 'hạch tâm', meaningVi: 'cốt lõi, trọng tâm', hsk: 4 },
  意思: { pinyin: 'yìsi', sinoViet: 'ý tứ', meaningVi: 'ý nghĩa', hsk: 2 },
  总结: { pinyin: 'zǒngjié', sinoViet: 'tổng kết', meaningVi: 'tổng kết, tóm lại', hsk: 4 },
  关键: { pinyin: 'guānjiàn', sinoViet: 'quan kiện', meaningVi: 'mấu chốt, chìa khóa', hsk: 4 },
  印象: { pinyin: 'yìnxiàng', sinoViet: 'ấn tượng', meaningVi: 'ấn tượng', hsk: 4 },
  话题: { pinyin: 'huàtí', sinoViet: 'thoại đề', meaningVi: 'chủ đề trò chuyện', hsk: 3 },
  运动: { pinyin: 'yùndòng', sinoViet: 'vận động', meaningVi: 'vận động, thể thao', hsk: 2 },
  健康: { pinyin: 'jiànkāng', sinoViet: 'kiện khang', meaningVi: 'khỏe mạnh, sức khỏe', hsk: 3 },
  大脑: { pinyin: 'dànǎo', sinoViet: 'đại não', meaningVi: 'não bộ', hsk: 4 },
  跑步: { pinyin: 'pǎobù', sinoViet: 'bào bộ', meaningVi: 'chạy bộ', hsk: 2 },
  散步: { pinyin: 'sànbù', sinoViet: 'tản bộ', meaningVi: 'đi dạo', hsk: 4 },
  身体: { pinyin: 'shēntǐ', sinoViet: 'thân thể', meaningVi: 'cơ thể, sức khỏe', hsk: 2 },
  压力: { pinyin: 'yālì', sinoViet: 'áp lực', meaningVi: 'áp lực', hsk: 4 },
  医生: { pinyin: 'yīshēng', sinoViet: 'y sinh', meaningVi: 'bác sĩ', hsk: 1 },
  建议: { pinyin: 'jiànyì', sinoViet: 'kiến nghị', meaningVi: 'khuyên, đề xuất', hsk: 4 },
  年轻人: { pinyin: 'niánqīngrén', sinoViet: 'niên khinh nhân', meaningVi: 'người trẻ tuổi', hsk: 3 },
  睡眠: { pinyin: 'shuìmián', sinoViet: 'thụy miên', meaningVi: 'giấc ngủ', hsk: 4 },
  心情: { pinyin: 'xīnqíng', sinoViet: 'tâm tình', meaningVi: 'tâm trạng', hsk: 4 },
  创作者: { pinyin: 'chuàngzuòzhě', sinoViet: 'sáng tác giả', meaningVi: 'nhà sáng tạo nội dung', hsk: 4 },
  华语: { pinyin: 'Huáyǔ', sinoViet: 'Hoa ngữ', meaningVi: 'tiếng Hoa, Hoa ngữ', hsk: 3 },
  歌词: { pinyin: 'gēcí', sinoViet: 'ca từ', meaningVi: 'lời bài hát', hsk: 3 },
};

export function lookupWordMeta(
  word: string,
  slides: VocabSlide[] = []
): {
  hanzi: string;
  traditional: string;
  pinyin: string;
  sinoViet: string;
  meaningVi: string;
  classifier?: string;
  hskLevel: number;
} {
  const clean = (word || '').trim();
  const slideHit = slides.find((s) => s.hanzi === clean);
  if (slideHit) {
    return {
      hanzi: clean,
      traditional: toTraditionalHanzi(clean),
      pinyin: slideHit.pinyin,
      sinoViet: slideHit.hanViet || '',
      meaningVi: slideHit.meaning,
      classifier: undefined,
      hskLevel: parseHskLevel(slideHit.hskLevel) || 3,
    };
  }
  const coreHit = CORE_WORD_META[clean];
  if (coreHit) {
    return {
      hanzi: clean,
      traditional: toTraditionalHanzi(clean),
      pinyin: coreHit.pinyin,
      sinoViet: coreHit.sinoViet,
      meaningVi: coreHit.meaningVi,
      classifier: coreHit.classifier,
      hskLevel: coreHit.hsk,
    };
  }
  const smartHit = SMART_HANZI_DICTIONARY[clean];
  if (smartHit) {
    return {
      hanzi: clean,
      traditional: toTraditionalHanzi(clean),
      pinyin: smartHit.pinyin,
      sinoViet: smartHit.hanViet || '',
      meaningVi: smartHit.meaning,
      classifier: undefined,
      hskLevel: parseHskLevel(smartHit.hskLevel) || 3,
    };
  }
  if (clean.length === 1 && CHAR_META_DICTIONARY[clean]) {
    const chMeta = CHAR_META_DICTIONARY[clean];
    return {
      hanzi: clean,
      traditional: toTraditionalHanzi(clean),
      pinyin: getContextualPinyin(clean) || chMeta.pinyin,
      sinoViet: chMeta.hanViet || '',
      meaningVi: chMeta.meaning || 'Chữ Hán thông dụng',
      classifier: undefined,
      hskLevel: 2,
    };
  }
  return {
    hanzi: clean,
    traditional: toTraditionalHanzi(clean),
    pinyin: getContextualPinyin(clean),
    sinoViet: Array.from(clean)
      .map((c) => CHAR_META_DICTIONARY[c]?.hanViet || '')
      .filter(Boolean)
      .join(' '),
    meaningVi:
      Array.from(clean)
        .map((c) => CHAR_META_DICTIONARY[c]?.meaning || '')
        .filter(Boolean)
        .join(' · ') || UNKNOWN_WORD_MEANING_VI,
    hskLevel: clean.length >= 4 ? 5 : 2,
  };
}

/**
 * Determines whether Pinyin should be visible on a token given the user's Adaptive Pinyin filter:
 * - `'all'`: show Pinyin for all words
 * - `'none'`: hide Pinyin for all words
 * - `number (1..7)`: show Pinyin ONLY for words with `hskLevel >= filter` (Adaptive Masking)
 */
export function shouldDisplayTokenPinyin(wordHskLevel: number, filter: PinyinDisplayFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'none') return false;
  return wordHskLevel >= filter;
}

/**
 * Returns the Tailwind CSS underline color class for a word based on its HSK level.
 */
export function getHskUnderlineClass(
  wordHskLevel: number,
  mode: HskUnderlineMode,
  learnerTargetLevel: number = 3
): string {
  if (mode === 'none') return '';
  if (mode === 'target-and-above' && wordHskLevel < learnerTargetLevel) return '';
  switch (wordHskLevel) {
    case 1:
      return ' decoration-emerald-500/80 underline decoration-2 underline-offset-4';
    case 2:
      return ' decoration-sky-500/80 underline decoration-2 underline-offset-4';
    case 3:
      return ' decoration-amber-500/85 underline decoration-2 underline-offset-4';
    case 4:
      return ' decoration-violet-500/85 underline decoration-2 underline-offset-4';
    case 5:
      return ' decoration-rose-500/85 underline decoration-2 underline-offset-4';
    case 6:
    default:
      return ' decoration-fuchsia-500/90 underline decoration-2 underline-offset-4';
  }
}

export function getHskBadgeClass(wordHskLevel: number): string {
  switch (wordHskLevel) {
    case 1:
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30';
    case 2:
      return 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30';
    case 3:
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30';
    case 4:
      return 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30';
    case 5:
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30';
    default:
      return 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/30';
  }
}

/**
 * Greedy maximum-matching word tokenizer for Shadowing sentences with full HSK level,
 * Simplified/Traditional script, Tone Sandhi, and Prosody alignment.
 * Always guarantees 100% character Pinyin coverage via `pinyin-pro` (`{ toneType: 'symbol', type: 'array' }`).
 */
export function tokenizeShadowSentenceWithHsk(
  hanzi: string,
  pinyin: string,
  slides: VocabSlide[] = []
): {
  words: TokenizedShadowWord[];
  prosody: ProsodyAnalysis;
} {
  const autoSyls = getPinyinSyllableArrayForHanzi(hanzi);
  const rawChars = Array.from(hanzi || '');
  const hanziOnly = rawChars.filter((c) => HANZI_RE.test(c));
  const alignedCandidate = pinyin ? alignPinyinToChars(pinyin, hanziOnly.length) : null;
  const alignedCitationSyls =
    alignedCandidate && alignedCandidate.length === hanziOnly.length
      ? alignedCandidate
      : autoSyls;
  const resolvedFullPinyin = alignedCitationSyls.join(' ');
  const prosody = analyzeToneSandhiAndProsody(hanzi, resolvedFullPinyin);
  const alignedSpokenSyls = splitPinyinSyllables(prosody.spokenPinyinLine);

  const knownVocabSet = new Set<string>([
    ...Object.keys(CORE_WORD_META),
    ...Object.keys(SMART_HANZI_DICTIONARY),
    ...slides.map((s) => s.hanzi),
  ]);

  const words: TokenizedShadowWord[] = [];
  let cursor = 0;
  let hanziIdx = 0;

  while (cursor < rawChars.length) {
    const ch = rawChars[cursor];
    if (!HANZI_RE.test(ch)) {
      words.push({
        id: `punct-${cursor}`,
        hanzi: ch,
        traditional: ch,
        pinyin: '',
        spokenPinyin: '',
        sinoViet: '',
        meaningVi: '',
        hskLevel: 1,
        isPunctuation: true,
        startHanziIndex: -1,
        endHanziIndex: -1,
        isStressed: false,
        chars: [],
      });
      cursor += 1;
      continue;
    }

    // Try greedy match of length 4 -> 3 -> 2 -> 1
    let matchedLen = 1;
    for (const len of [4, 3, 2]) {
      if (cursor + len <= rawChars.length) {
        const candidate = rawChars.slice(cursor, cursor + len).join('');
        if (
          Array.from(candidate).every((c) => HANZI_RE.test(c)) &&
          knownVocabSet.has(candidate)
        ) {
          matchedLen = len;
          break;
        }
      }
    }

    const wordStr = rawChars.slice(cursor, cursor + matchedLen).join('');
    const startH = hanziIdx;
    const endH = hanziIdx + matchedLen - 1;
    const charItems = Array.from(wordStr).map((c, offset) => {
      const hIndex = startH + offset;
      const charPy =
        autoSyls[hIndex] ||
        alignedCitationSyls[hIndex] ||
        CHAR_META_DICTIONARY[c]?.pinyin ||
        getContextualPinyin(c);
      return {
        char: c,
        traditionalChar: toTraditionalHanzi(c),
        pinyin: charPy,
        spokenPinyin:
          alignedSpokenSyls[hIndex] ||
          charPy,
        hanziIndex: hIndex,
      };
    });

    const meta = lookupWordMeta(wordStr, slides);
    const sandhiRule = prosody.sandhiRules.find(
      (r) => r.startHanziIndex <= endH && r.endHanziIndex >= startH
    );
    const isStressed = charItems.some((ci) =>
      prosody.stressedHanziIndices.includes(ci.hanziIndex)
    );
    const pauseMarkerAfter = prosody.pauseAfterHanziIndices[endH];

    const tokenPinyin = charItems
      .map((c) => c.pinyin)
      .filter(Boolean)
      .join(' ') || meta.pinyin || getContextualPinyin(wordStr);
    const tokenSpokenPinyin = charItems
      .map((c) => c.spokenPinyin)
      .filter(Boolean)
      .join(' ') || tokenPinyin;

    words.push({
      id: `word-${cursor}-${wordStr}`,
      hanzi: wordStr,
      traditional: meta.traditional,
      pinyin: tokenPinyin,
      spokenPinyin: tokenSpokenPinyin,
      sinoViet: meta.sinoViet,
      meaningVi: meta.meaningVi,
      classifier: meta.classifier,
      hskLevel: meta.hskLevel,
      isPunctuation: false,
      startHanziIndex: startH,
      endHanziIndex: endH,
      sandhiRule,
      isStressed,
      pauseMarkerAfter,
      chars: charItems,
    });

    cursor += matchedLen;
    hanziIdx += matchedLen;
  }

  return { words, prosody };
}

/**
 * Calculates the percentage of words in a passage that belong to `<= learnerHskLevel`.
 */
export function computePassageHskCoverage(
  lines: Array<{ hanzi: string; pinyin?: string }>,
  learnerHskLevel: number,
  slides: VocabSlide[] = []
): {
  coveragePercent: number;
  totalWords: number;
  withinLevelWords: number;
  levelBreakdown: Record<number, number>;
} {
  let totalWords = 0;
  let withinLevelWords = 0;
  const levelBreakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  for (const line of lines) {
    const { words } = tokenizeShadowSentenceWithHsk(line.hanzi, line.pinyin || '', slides);
    for (const w of words) {
      if (w.isPunctuation) continue;
      totalWords += 1;
      const bucket = Math.min(6, Math.max(1, w.hskLevel));
      levelBreakdown[bucket] = (levelBreakdown[bucket] || 0) + 1;
      if (w.hskLevel <= learnerHskLevel) {
        withinLevelWords += 1;
      }
    }
  }

  const coveragePercent =
    totalWords > 0 ? Math.round((withinLevelWords / totalWords) * 100) : 100;

  return {
    coveragePercent,
    totalWords,
    withinLevelWords,
    levelBreakdown,
  };
}

/* -------------------------------------------------------------------------- */
/* 3-Metric Pronunciation, Tone Sandhi & Fluency/Pacing Evaluator             */
/* -------------------------------------------------------------------------- */

export function evaluateShadowingTake3Metrics(params: {
  targetHanzi: string;
  targetPinyin: string;
  alternatives: string[];
  spokenDurationMs?: number;
  expectedDurationMs?: number;
}): ThreeMetricShadowScore {
  const {
    targetHanzi,
    targetPinyin,
    alternatives,
    spokenDurationMs = 2400,
    expectedDurationMs = 2400,
  } = params;

  const base = scoreBestAlternative(targetHanzi, targetPinyin, alternatives);
  const prosody = analyzeToneSandhiAndProsody(targetHanzi, targetPinyin);
  const syllables: SyllableScore[] = base.syllables;

  if (syllables.length === 0) {
    return {
      totalScore: 0,
      accuracyScore: 0,
      toneScore: 0,
      fluencyScore: 0,
      pacingRatio: 1,
      pacingFeedbackVi: 'Chưa nhận được âm thanh',
      sandhiMasteredCount: 0,
      baseSentenceScore: base,
    };
  }

  // 1. Accuracy Score (Segmental initial/final matching)
  const segmentalScores = syllables.map((s) => {
    if (s.reason === 'exact' || s.reason === 'homophone') return 100;
    if (s.reason === 'tone') return 92; // Segmental initial+final was right!
    if (s.reason === 'initial' || s.reason === 'final') return 68;
    if (s.reason === 'substituted') return 45;
    return 15;
  });
  const accuracyScore = Math.round(
    segmentalScores.reduce((a, b) => a + b, 0) / segmentalScores.length
  );

  // 2. Tone & Tone Sandhi Score
  const toneScores = syllables.map((s) => {
    if (s.reason === 'exact' || s.reason === 'homophone') return 100;
    if (s.reason === 'initial' || s.reason === 'final') return 78;
    if (s.reason === 'tone') return 58;
    if (s.reason === 'substituted') return 40;
    return 15;
  });
  const toneScore = Math.round(
    toneScores.reduce((a, b) => a + b, 0) / toneScores.length
  );

  // Count how many tone sandhi phrases were pronounced accurately
  const sandhiMasteredCount = prosody.sandhiRules.filter((rule) => {
    for (let k = rule.startHanziIndex; k <= rule.endHanziIndex; k++) {
      const syl = syllables[k];
      if (!syl || syl.status === 'bad') return false;
    }
    return true;
  }).length;

  // 3. Fluency & Pacing Score
  const safeExpected = Math.max(600, expectedDurationMs);
  const safeSpoken = Math.max(400, spokenDurationMs);
  const pacingRatio = Math.round((safeSpoken / safeExpected) * 100) / 100;
  const missingRatio =
    syllables.filter((s) => s.reason === 'missing').length / syllables.length;

  let pacingPenalty = 0;
  let pacingFeedbackVi = 'Tốc độ đọc vừa phải';
  if (pacingRatio > 1.45) {
    pacingPenalty = Math.min(28, Math.round((pacingRatio - 1.35) * 40));
    pacingFeedbackVi = 'Đọc hơi ngập ngừng — hãy nối liền các cụm từ trước dấu ngắt "/"';
  } else if (pacingRatio < 0.65) {
    pacingPenalty = Math.min(20, Math.round((0.7 - pacingRatio) * 35));
    pacingFeedbackVi = 'Đọc hơi vội — chú ý giữ đủ độ ngân của thanh 1 và thanh 3';
  }

  const fluencyScore = Math.max(
    20,
    Math.min(100, Math.round(100 - missingRatio * 65 - pacingPenalty))
  );

  const totalScore = Math.round(
    accuracyScore * 0.45 + toneScore * 0.35 + fluencyScore * 0.2
  );

  return {
    totalScore: base.score === 100 && pacingPenalty === 0 ? 100 : totalScore,
    accuracyScore,
    toneScore,
    fluencyScore,
    pacingRatio,
    pacingFeedbackVi,
    sandhiMasteredCount,
    baseSentenceScore: base,
  };
}

/* -------------------------------------------------------------------------- */
/* 7 Graded Multi-Topic Articles, Dialogues & Video Transcripts (HSK 1 - 6)   */
/* -------------------------------------------------------------------------- */

export const TODAII_GRADED_SHADOWING_ARTICLES: GradedShadowArticle[] = [
  {
    id: 'todaii-hsk1-milk-tea',
    title: '在北京买奶茶',
    titleVi: 'Mua trà sữa ở Bắc Kinh (Hội thoại phân vai A/B)',
    topic: 'am-thuc',
    hskLevel: 1,
    format: 'dialogue',
    durationSec: 22,
    summaryVi: 'Hội thoại sơ cấp HSK 1 cực dễ giữa khách hàng và nhân viên quán trà sữa, luyện biến điệu “你好”, “一杯”, “不要”.',
    grammarNote: 'Biến điệu chữ 一 (yì bēi) trước thanh 1 và 不 (bú yào) trước thanh 4.',
    keyVocab: ['你好', '奶茶', '多少钱', '谢谢'],
    lines: [
      {
        id: 'mt-1',
        speaker: 'A',
        speakerName: 'Nhân viên (店员)',
        hanzi: '你好！请问你想喝什么奶茶？',
        pinyin: 'Nǐ hǎo! Qǐngwèn nǐ xiǎng hē shénme nǎichá?',
        meaning: 'Xin chào! Xin hỏi bạn muốn uống trà sữa gì?',
        startTimeSec: 0,
        endTimeSec: 5,
      },
      {
        id: 'mt-2',
        speaker: 'B',
        speakerName: 'Khách hàng (顾客)',
        hanzi: '我要一杯热奶茶，不要太甜。',
        pinyin: 'Wǒ yào yì bēi rè nǎichá, bú yào tài tián.',
        meaning: 'Tôi lấy một cốc trà sữa nóng, đừng ngọt quá.',
        startTimeSec: 5,
        endTimeSec: 11,
      },
      {
        id: 'mt-3',
        speaker: 'A',
        speakerName: 'Nhân viên (店员)',
        hanzi: '好的，一共十五块钱。',
        pinyin: 'Hǎo de, yígòng shíwǔ kuài qián.',
        meaning: 'Vâng, tổng cộng mười lăm đồng.',
        startTimeSec: 11,
        endTimeSec: 16,
      },
      {
        id: 'mt-4',
        speaker: 'B',
        speakerName: 'Khách hàng (顾客)',
        hanzi: '给你钱，谢谢你！',
        pinyin: 'Gěi nǐ qián, xièxie nǐ!',
        meaning: 'Gửi bạn tiền, cảm ơn bạn!',
        startTimeSec: 16,
        endTimeSec: 22,
      },
    ],
  },
  {
    id: 'todaii-hsk2-highspeed-train',
    title: '坐高铁去上海旅行',
    titleVi: 'Đi tàu cao tốc du lịch Thượng Hải',
    topic: 'du-lich',
    hskLevel: 2,
    format: 'news',
    durationSec: 28,
    summaryVi: 'Bản tin ngắn HSK 2 về trải nghiệm đi tàu cao tốc ở Trung Quốc nhanh, đúng giờ và tiện lợi.',
    grammarNote: 'Cấu trúc “从 A 到 B” (từ A đến B) và biến điệu “一起 (yìqǐ)”, “不贵 (bú guì)”.',
    keyVocab: ['高铁', '上海', '一起', '非常', '准备'],
    lines: [
      {
        id: 'hst-1',
        speaker: 'Narrator',
        hanzi: '周末我和朋友一起坐高铁去上海。',
        pinyin: 'Zhōumò wǒ hé péngyou yìqǐ zuò gāotiě qù Shànghǎi.',
        meaning: 'Cuối tuần tôi và bạn cùng đi tàu cao tốc tới Thượng Hải.',
        startTimeSec: 0,
        endTimeSec: 7,
      },
      {
        id: 'hst-2',
        speaker: 'Narrator',
        hanzi: '从北京到上海只要四个多小时。',
        pinyin: 'Cóng Běijīng dào Shànghǎi zhǐ yào sì gè duō xiǎoshí.',
        meaning: 'Từ Bắc Kinh đến Thượng Hải chỉ mất hơn bốn tiếng đồng hồ.',
        startTimeSec: 7,
        endTimeSec: 14,
      },
      {
        id: 'hst-3',
        speaker: 'Narrator',
        hanzi: '车票不太贵，坐在车上也非常舒服。',
        pinyin: 'Chēpiào bú tài guì, zuò zài chē shàng yě fēicháng shūfu.',
        meaning: 'Vé tàu không đắt lắm, ngồi trên tàu cũng vô cùng thoải mái.',
        startTimeSec: 14,
        endTimeSec: 21,
      },
      {
        id: 'hst-4',
        speaker: 'Narrator',
        hanzi: '我们已经准备好去外滩拍照了。',
        pinyin: 'Wǒmen yǐjīng zhǔnbèi hǎo qù Wàitān pāizhào le.',
        meaning: 'Chúng tôi đã chuẩn bị sẵn sàng đi Bến Thượng Hải chụp ảnh rồi.',
        startTimeSec: 21,
        endTimeSec: 28,
      },
    ],
  },
  {
    id: 'todaii-hsk3-ebook-habit',
    title: '年轻人的电子阅读习惯',
    titleVi: 'Thói quen đọc sách điện tử của giới trẻ',
    topic: 'doi-song',
    hskLevel: 3,
    format: 'news',
    durationSec: 32,
    summaryVi: 'Bản tin văn hóa HSK 3 phân tích xu hướng đọc sách trên điện thoại và máy đọc sách khi đi tàu điện ngầm.',
    grammarNote: 'Liên từ “虽然… 但是…” (tuy… nhưng…) và cấu trúc “越来越…” (ngày càng…).',
    keyVocab: ['电子', '习惯', '方便', '虽然', '但是'],
    lines: [
      {
        id: 'eb-1',
        speaker: 'Narrator',
        hanzi: '现在，越来越多的年轻人喜欢在手机上看书。',
        pinyin: 'Xiànzài, yuè lái yuè duō de niánqīngrén xǐhuan zài shǒujī shàng kàn shū.',
        meaning: 'Hiện nay, ngày càng nhiều người trẻ thích đọc sách trên điện thoại.',
        startTimeSec: 0,
        endTimeSec: 8,
      },
      {
        id: 'eb-2',
        speaker: 'Narrator',
        hanzi: '电子书不但很方便，而且比纸质书更便宜。',
        pinyin: 'Diànzǐshū búdàn hěn fāngbiàn, érqiě bǐ zhǐzhìshū gèng piányi.',
        meaning: 'Sách điện tử không những rất tiện lợi mà còn rẻ hơn sách giấy.',
        startTimeSec: 8,
        endTimeSec: 16,
      },
      {
        id: 'eb-3',
        speaker: 'Narrator',
        hanzi: '虽然屏幕看久了会累，但是大家养成了每天阅读的习惯。',
        pinyin: 'Suīrán píngmù kàn jiǔ le huì lèi, dànshì dàjiā yǎngchéng le měitiān yuèdú de xíguàn.',
        meaning: 'Tuy nhìn màn hình lâu sẽ mỏi, nhưng mọi người đã hình thành thói quen đọc mỗi ngày.',
        startTimeSec: 16,
        endTimeSec: 24,
      },
      {
        id: 'eb-4',
        speaker: 'Narrator',
        hanzi: '只要坚持学习，每天二十分钟也能收获很多知识。',
        pinyin: 'Zhǐyào jiānchí xuéxí, měitiān èrshí fēnzhōng yě néng shōuhuò hěn duō zhīshi.',
        meaning: 'Chỉ cần kiên trì học tập, mỗi ngày 20 phút cũng thu hoạch được nhiều kiến thức.',
        startTimeSec: 24,
        endTimeSec: 32,
      },
    ],
  },
  {
    id: 'todaii-hsk4-cashless-city',
    title: '无现金支付与智慧生活',
    titleVi: 'Thanh toán không tiền mặt & Đời sống thông minh',
    topic: 'cong-nghe',
    hskLevel: 4,
    format: 'video',
    durationSec: 36,
    videoThemeGradient: 'from-sky-900/80 via-indigo-950/90 to-slate-950',
    summaryVi: 'Video phụ đề tương tác HSK 4 về cách người dân dùng mã QR để đi tàu, mua đồ ăn và thanh toán viện phí.',
    grammarNote: 'Cấu trúc “无论… 都…” (bất luận… đều…) và “不仅… 而且…” (không chỉ… mà còn…).',
    keyVocab: ['支付', '现金', '扫码', '科技', '安全'],
    lines: [
      {
        id: 'cl-1',
        speaker: 'A',
        speakerName: 'MC Lâm (主持人)',
        hanzi: '在中国城市生活，出门不带现金已经很普遍了。',
        pinyin: 'Zài Zhōngguó chéngshì shēnghuó, chūmén bú dài xiànjīn yǐjīng hěn pǔbiàn le.',
        meaning: 'Sống ở các thành phố Trung Quốc, ra đường không mang tiền mặt đã rất phổ biến.',
        startTimeSec: 0,
        endTimeSec: 9,
      },
      {
        id: 'cl-2',
        speaker: 'B',
        speakerName: 'Du học sinh Minh (留学生)',
        hanzi: '对，无论是坐地铁还是买水果，只要打开手机扫码就行。',
        pinyin: 'Duì, wúlùn shì zuò dìtiě háishi mǎi shuǐguǒ, zhǐyào dǎkāi shǒujī sǎo mǎ jiù xíng.',
        meaning: 'Đúng vậy, dù đi tàu điện ngầm hay mua hoa quả, chỉ cần mở điện thoại quét mã là được.',
        startTimeSec: 9,
        endTimeSec: 18,
      },
      {
        id: 'cl-3',
        speaker: 'A',
        speakerName: 'MC Lâm (主持人)',
        hanzi: '移动支付不仅节省了时间，而且提高了交易的安全性。',
        pinyin: 'Yídòng zhīfù bùjǐn jiéshěng le shíjiān, érqiě tígāo le jiāoyì de ānquánxìng.',
        meaning: 'Thanh toán di động không chỉ tiết kiệm thời gian mà còn nâng cao độ an toàn giao dịch.',
        startTimeSec: 18,
        endTimeSec: 27,
      },
      {
        id: 'cl-4',
        speaker: 'B',
        speakerName: 'Du học sinh Minh (留学生)',
        hanzi: '科技的发展确实让我们的日常生活越来越温暖便捷。',
        pinyin: 'Kējì de fāzhǎn quèshí ràng wǒmen de rìcháng shēnghuó yuè lái yuè wēnnuǎn biànjié.',
        meaning: 'Sự phát triển công nghệ thực sự làm cuộc sống hàng ngày càng thêm ấm áp, tiện lợi.',
        startTimeSec: 27,
        endTimeSec: 36,
      },
    ],
  },
  {
    id: 'todaii-hsk5-crossborder-ecommerce',
    title: '中越跨境电商的新机遇',
    titleVi: 'Vận hội mới của Thương mại điện tử xuyên biên giới Việt – Trung',
    topic: 'kinh-te',
    hskLevel: 5,
    format: 'news',
    durationSec: 40,
    summaryVi: 'Bản tin Kinh tế – Thương mại HSK 5 về nông sản Việt Nam và chuỗi cung ứng số hóa.',
    grammarNote: 'Cấu trúc “随着…” (cùng với…), “只有… 才…” (chỉ có… mới…).',
    keyVocab: ['跨境', '电商', '机遇', '合作', '资源'],
    lines: [
      {
        id: 'cb-1',
        speaker: 'Narrator',
        hanzi: '随着数字经济的发展，中越跨境电商迎来了新的发展机遇。',
        pinyin: 'Suízhe shùzì jīngjì de fāzhǎn, Zhōng-Yuè kuàjìng diànshāng yínglái le xīn de fāzhǎn jīyù.',
        meaning: 'Cùng với sự phát triển kinh tế số, thương mại điện tử xuyên biên giới Trung – Việt đón vận hội mới.',
        startTimeSec: 0,
        endTimeSec: 10,
      },
      {
        id: 'cb-2',
        speaker: 'Narrator',
        hanzi: '越南的咖啡、榴莲等热带水果在网络平台上非常受欢迎。',
        pinyin: 'Yuènán de kāfēi, liúlián děng rèdài shuǐguǒ zài wǎngluò píngtái shàng fēicháng shòu huānyíng.',
        meaning: 'Cà phê, sầu riêng và trái cây nhiệt đới Việt Nam rất được ưa chuộng trên các nền tảng mạng.',
        startTimeSec: 10,
        endTimeSec: 20,
      },
      {
        id: 'cb-3',
        speaker: 'Narrator',
        hanzi: '双方企业通过加强物流合作，大幅缩短了运输时间。',
        pinyin: 'Shuāngfāng qǐyè tōngguò jiāqiáng wùliú hézuò, dàfú suōduǎn le yùnshū shíjiān.',
        meaning: 'Doanh nghiệp hai bên thông qua tăng cường hợp tác logistics đã rút ngắn mạnh thời gian vận chuyển.',
        startTimeSec: 20,
        endTimeSec: 30,
      },
      {
        id: 'cb-4',
        speaker: 'Narrator',
        hanzi: '只有珍惜合作资源并不断创新，才能在国际市场上实现双赢。',
        pinyin: 'Zhǐyǒu zhēnxī hézuò zīyuán bìng búduàn chuàngxīn, cái néng zài guójì shìchǎng shàng shíxiàn shuāngyíng.',
        meaning: 'Chỉ có trân trọng nguồn lực hợp tác và không ngừng đổi mới mới đạt được đôi bên cùng thắng trên thị trường quốc tế.',
        startTimeSec: 30,
        endTimeSec: 40,
      },
    ],
  },
  {
    id: 'todaii-hsk6-ai-language-education',
    title: '人工智能如何改变语言学习',
    titleVi: 'Trí tuệ nhân tạo thay đổi việc học ngôn ngữ như thế nào',
    topic: 'giao-duc',
    hskLevel: 6,
    format: 'video',
    durationSec: 44,
    videoThemeGradient: 'from-emerald-950/90 via-teal-900/85 to-slate-950',
    summaryVi: 'Chuyên đề Học thuật & Video Podcast HSK 6 về cá nhân hóa lộ trình học phát âm và từ vựng bằng AI.',
    grammarNote: 'Thành ngữ “深入浅出” và cấu trúc “取决于…” (phụ thuộc vào…).',
    keyVocab: ['人工智能', '深入浅出', '挫折', '乐观', '取决于'],
    lines: [
      {
        id: 'ai-1',
        speaker: 'Narrator',
        hanzi: '近年来，人工智能技术为语言教育提供了深入浅出的解决方案。',
        pinyin: 'Jìnnián lái, réngōng zhìnéng jìshù wèi yǔyán jiàoyù tígōng le shēnrù qiǎnchū de jiějué fāng’àn.',
        meaning: 'Những năm gần đây, công nghệ AI đã mang lại giải pháp sâu sắc mà dễ tiếp cận cho giáo dục ngôn ngữ.',
        startTimeSec: 0,
        endTimeSec: 11,
      },
      {
        id: 'ai-2',
        speaker: 'Narrator',
        hanzi: '系统能够实时分析学习者的声调偏误，并给出针对性的反馈。',
        pinyin: 'Xìtǒng nénggòu shíshí fēnxī xuéxízhě de shēngdiào piānwù, bìng gěichū zhēnduìxìng de fǎnkuì.',
        meaning: 'Hệ thống có thể phân tích lỗi thanh điệu theo thời gian thực và đưa ra phản hồi sát sườn.',
        startTimeSec: 11,
        endTimeSec: 22,
      },
      {
        id: 'ai-3',
        speaker: 'Narrator',
        hanzi: '面对发音挫折时，保持积极乐观的心态至关重要。',
        pinyin: 'Miànduì fāyīn cuòzhé shí, bǎochí jījí lèguān de xīntài zhìguān zhòngyào.',
        meaning: 'Khi đối mặt với trắc trở trong phát âm, giữ tâm thế tích cực lạc quan là vô cùng quan trọng.',
        startTimeSec: 22,
        endTimeSec: 33,
      },
      {
        id: 'ai-4',
        speaker: 'Narrator',
        hanzi: '最终的语言流利度往往取决于每天坚持练习的态度。',
        pinyin: 'Zuìzhōng de yǔyán liúlìdù wǎngwǎng qǔjué yú měitiān jiānchí liànxí de tàidu.',
        meaning: 'Độ lưu loát ngôn ngữ cuối cùng thường phụ thuộc vào thái độ kiên trì luyện tập mỗi ngày.',
        startTimeSec: 33,
        endTimeSec: 44,
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* BinBin AI Shadowing Passage & Role-Play Generator (Deterministic + Hybrid) */
/* -------------------------------------------------------------------------- */

export function generateAiShadowingPassageLocally(params: {
  hskLevel: number;
  topic: Exclude<ShadowingTopicCategory, 'all'>;
  format: 'dialogue' | 'news';
  targetWords: string[];
}): GradedShadowArticle {
  const { hskLevel, topic, format, targetWords } = params;
  const words = targetWords.filter(Boolean).slice(0, 4);
  const w1 = words[0] || (hskLevel <= 2 ? '汉语' : '温暖');
  const w2 = words[1] || (hskLevel <= 2 ? '朋友' : '坚持');
  const w3 = words[2] || (hskLevel <= 2 ? '学习' : '成功');
  const topicLabel = SHADOWING_TOPIC_LABELS[topic] || 'Đời sống';

  if (format === 'dialogue') {
    const lines: GradedShadowLine[] = [
      {
        id: 'ai-gen-1',
        speaker: 'A',
        speakerName: 'Vai A (Bạn học)',
        hanzi: `你好！最近你在忙什么？我们一起练习${w1}吧！`,
        pinyin: getContextualPinyin(`你好！最近你在忙什么？我们一起练习${w1}吧！`),
        meaning: `Xin chào! Dạo này bạn bận gì thế? Chúng mình cùng luyện tập "${w1}" nhé!`,
        startTimeSec: 0,
        endTimeSec: 6,
      },
      {
        id: 'ai-gen-2',
        speaker: 'B',
        speakerName: 'Vai B (Bạn đóng vai)',
        hanzi: `好啊，我每天都和${w2}一起跟读中文句子。`,
        pinyin: getContextualPinyin(`好啊，我每天都和${w2}一起跟读中文句子。`),
        meaning: `Được chứ, mỗi ngày mình đều cùng "${w2}" đọc nhại câu tiếng Trung.`,
        startTimeSec: 6,
        endTimeSec: 12,
      },
      {
        id: 'ai-gen-3',
        speaker: 'A',
        speakerName: 'Vai A (Bạn học)',
        hanzi: `怪不得你的发音越来越好，声调也很清楚！`,
        pinyin: 'Guàibude nǐ de fāyīn yuè lái yuè hǎo, shēngdiào yě hěn qīngchu!',
        meaning: 'Thảo nào phát âm của bạn ngày càng hay, thanh điệu cũng rất rõ ràng!',
        startTimeSec: 12,
        endTimeSec: 18,
      },
      {
        id: 'ai-gen-4',
        speaker: 'B',
        speakerName: 'Vai B (Bạn đóng vai)',
        hanzi: `只要我们不放弃，继续${w3}，就一定能说得很流利。`,
        pinyin: getContextualPinyin(`只要我们不放弃，继续${w3}，就一定能说得很流利。`),
        meaning: `Chỉ cần chúng ta không bỏ cuộc, tiếp tục "${w3}", nhất định sẽ nói thật lưu loát.`,
        startTimeSec: 18,
        endTimeSec: 25,
      },
    ];
    return {
      id: `ai-shadow-${Date.now()}`,
      title: `AI 情景对话：${topicLabel}`,
      titleVi: `Hội thoại AI Phân vai (${topicLabel} · HSK ${hskLevel})`,
      topic,
      hskLevel,
      format: 'dialogue',
      durationSec: 25,
      summaryVi: `Hội thoại phân vai A/B tự động lồng ghép từ vựng cần ôn (${[w1, w2, w3].join(', ')}).`,
      grammarNote: 'Chú ý biến điệu “你好 (ní hǎo)”, “一起 (yìqǐ)”, “不放弃 (bú fàngqì)” và “一定 (yídìng)”.',
      keyVocab: [w1, w2, w3],
      lines,
    };
  }

  const lines: GradedShadowLine[] = [
    {
      id: 'ai-news-1',
      speaker: 'Narrator',
      hanzi: `在日常生活中，${w1}是一个值得我们关注的话题。`,
      pinyin: getContextualPinyin(`在日常生活中，${w1}是一个值得我们关注的话题。`),
      meaning: `Trong đời sống hàng ngày, "${w1}" là một chủ đề đáng để chúng ta quan tâm.`,
      startTimeSec: 0,
      endTimeSec: 7,
    },
    {
      id: 'ai-news-2',
      speaker: 'Narrator',
      hanzi: `不少人认为，良好的${w2}能够带来积极的变化。`,
      pinyin: getContextualPinyin(`不少人认为，良好的${w2}能够带来积极的变化。`),
      meaning: `Không ít người cho rằng "${w2}" tốt đẹp có thể mang lại những thay đổi tích cực.`,
      startTimeSec: 7,
      endTimeSec: 14,
    },
    {
      id: 'ai-news-3',
      speaker: 'Narrator',
      hanzi: `无论遇到什么困难，我们都不要轻易放弃${w3}。`,
      pinyin: getContextualPinyin(`无论遇到什么困难，我们都不要轻易放弃${w3}。`),
      meaning: `Dù gặp phải khó khăn gì, chúng ta cũng đừng dễ dàng từ bỏ "${w3}".`,
      startTimeSec: 14,
      endTimeSec: 21,
    },
  ];

  return {
    id: `ai-shadow-${Date.now()}`,
    title: `AI 主题短文：${topicLabel}`,
    titleVi: `Bản tin ngắn AI (${topicLabel} · HSK ${hskLevel})`,
    topic,
    hskLevel,
    format: 'news',
    durationSec: 21,
    summaryVi: `Bản tin ngắn HSK ${hskLevel} chủ đề ${topicLabel} lồng ghép từ vựng SRS: ${[w1, w2, w3].join(', ')}.`,
    grammarNote: 'Chú ý ngắt nhịp sau dấu phẩy và biến điệu chữ 一, 不.',
    keyVocab: [w1, w2, w3],
    lines,
  };
}
