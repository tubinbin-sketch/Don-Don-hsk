/**
 * Syllable-by-syllable pronunciation scoring for Shadowing.
 *
 * The Web Speech API returns text, not audio features, so "pronunciation" is
 * judged from what the recogniser heard: the same character, a homophone
 * (same syllable — the learner said it right, the recogniser picked another
 * character), the same syllable with another tone, a typical Vietnamese
 * confusion (z/zh, n/l, an/ang…) or nothing at all.
 */
import { CHAR_META_DICTIONARY, SMART_HANZI_DICTIONARY } from './chineseEngine';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import { alignPinyinToChars, getPinyinTone, splitPinyinSyllables } from './pinyinSyllables';
import { SHADOWING_LIBRARY } from './shadowing';

export type SyllableStatus = 'good' | 'warn' | 'bad';
export type SyllableReason = 'exact' | 'homophone' | 'tone' | 'initial' | 'final' | 'substituted' | 'missing';

export interface SyllableScore {
  char: string;
  pinyin: string;
  score: number;
  status: SyllableStatus;
  reason: SyllableReason;
  /** What the recogniser heard in this position, if anything. */
  heard: string;
  heardPinyin: string;
}

export interface SentenceScore {
  score: number;
  syllables: SyllableScore[];
  transcript: string;
}

const HANZI_RE = /[\u3400-\u9fff]/;

/* -------------------------------------------------------------------------- */
/* Pinyin index                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Frequent characters the recogniser substitutes for one another. Only the
 * syllable matters for scoring, so the list is grouped by reading.
 */
const HOMOPHONE_GROUPS: Record<string, string> = {
  tā: '他她它塌', zài: '在再载', de: '的得地', zuò: '做作坐座', shì: '是事市试式室视世势适', nà: '那纳娜',
  nǎ: '哪', ma: '吗嘛', ne: '呢', ba: '吧', le: '了', yǐ: '以已乙椅', jìn: '进近劲尽', hé: '和合河何盒',
  hěn: '很狠', yī: '一衣医依', qī: '七期妻欺', qǐ: '起启企', qì: '气汽器弃', jī: '机鸡几基积', jǐ: '几己挤',
  jì: '记计寄季既纪技际', zhī: '只知之支织', zhǐ: '只纸指止', zhì: '至志制治质', yǒu: '有友', yòu: '又右幼',
  shí: '十时实石食识', shǐ: '使始史', xiè: '谢写血', xiě: '写', xiǎng: '想响享', xiàng: '向像象项相',
  xiāng: '香乡相箱', jiā: '家加佳', jià: '假价架嫁', jiào: '叫教较觉', jiāo: '交教焦', jiǎo: '脚角饺',
  gōng: '工公功宫攻', guò: '过', guó: '国', huì: '会汇惠慧', huí: '回', mǎi: '买', mài: '卖迈', mǎ: '马码',
  mā: '妈', lǐ: '里理礼李', lì: '力立利历例丽', lái: '来', míng: '明名鸣', mín: '民', rén: '人仁',
  rèn: '认任', tiān: '天添', tián: '甜田填', diǎn: '点典', diàn: '电店', nián: '年', niàn: '念',
  hǎo: '好', hào: '号好', kàn: '看', kǎo: '考烤', chī: '吃', chá: '茶查察', wǒ: '我', nǐ: '你',
  men: '们', shuō: '说', xué: '学', xuě: '雪', xiào: '笑校效', xiǎo: '小晓', yuè: '月越乐阅',
  shuǐ: '水', shuì: '睡税', fàn: '饭范犯', fāng: '方芳', fáng: '房防', fàng: '放', zǒu: '走',
  pǎo: '跑', kāi: '开', guān: '关官观', dōu: '都', duō: '多', dà: '大', tài: '太态', zhè: '这',
  měi: '美每', mèi: '妹', méi: '没梅煤', péng: '朋', ài: '爱', ān: '安', wèn: '问',
  wén: '文闻', tīng: '听厅', tíng: '停庭', shēng: '生声升', shèng: '剩胜', chéng: '成城程', zhōng: '中钟',
  zhòng: '重众', qián: '前钱', qiān: '千', zǎo: '早', xīn: '心新辛', xìn: '信',
  gāo: '高', gào: '告', shàng: '上', xià: '下夏', zuó: '昨', jīn: '今金斤', jīng: '京经惊精',
  yǔ: '雨语与', yù: '玉遇预育', yú: '鱼于', huā: '花', huà: '话画化', shū: '书输叔舒', shù: '树数',
  tóng: '同童', tòng: '痛', biàn: '便变遍', bié: '别', bái: '白', bǎi: '百摆', chē: '车',
  ér: '儿而', èr: '二', liǎng: '两', sān: '三', sì: '四寺似', wǔ: '五午舞', liù: '六', bā: '八巴',
  jiǔ: '九久酒', líng: '零铃', dì: '第地弟',
};

let pinyinIndex: Map<string, string[]> | null = null;

function addReading(index: Map<string, string[]>, char: string, pinyin: string) {
  const syl = (pinyin || '').trim().toLowerCase().normalize('NFC');
  if (!char || !syl || !HANZI_RE.test(char)) return;
  const list = index.get(char) || [];
  if (!list.includes(syl)) list.push(syl);
  index.set(char, list);
}

function addAligned(index: Map<string, string[]>, hanzi: string, pinyin: string) {
  const chars = Array.from(hanzi || '').filter((c) => HANZI_RE.test(c));
  const syls = alignPinyinToChars(pinyin, chars.length);
  if (!syls) return;
  chars.forEach((c, i) => addReading(index, c, syls[i]));
}

/** char → known readings ("wēn"), built once from the app's own data. */
export function getPinyinIndex(): Map<string, string[]> {
  if (pinyinIndex) return pinyinIndex;
  const index = new Map<string, string[]>();
  for (const [reading, chars] of Object.entries(HOMOPHONE_GROUPS)) {
    for (const c of Array.from(chars)) addReading(index, c, reading);
  }
  for (const [char, meta] of Object.entries(CHAR_META_DICTIONARY)) addReading(index, char, meta.pinyin);
  for (const [word, entry] of Object.entries(SMART_HANZI_DICTIONARY)) addAligned(index, word, entry.pinyin);
  for (const s of INITIAL_VOCAB_SLIDES) {
    addAligned(index, s.hanzi, s.pinyin);
    addAligned(index, s.exampleHanzi, s.examplePinyin);
  }
  for (const s of SHADOWING_LIBRARY) addAligned(index, s.hanzi, s.pinyin);
  pinyinIndex = index;
  return index;
}

/** Register readings from the sentence being practised (custom passages, lesson words). */
export function rememberReadings(hanzi: string, pinyin: string) {
  addAligned(getPinyinIndex(), hanzi, pinyin);
}

/* -------------------------------------------------------------------------- */
/* Normalisation                                                               */
/* -------------------------------------------------------------------------- */

const DIGITS: Record<string, string> = { '0': '零', '1': '一', '2': '二', '3': '三', '4': '四', '5': '五', '6': '六', '7': '七', '8': '八', '9': '九' };

/** Remove punctuation/spaces, full-width forms and digits → Chinese numerals. */
export function normalizeTranscript(text: string): string {
  return (text || '')
    .normalize('NFKC')
    .replace(/[0-9]/g, (d) => DIGITS[d])
    .replace(/[\s.,!?;:'"“”‘’()（）、，。！？；：…—\-·]/g, '')
    .trim();
}

export function toneless(syllable: string): string {
  return (syllable || '')
    .normalize('NFD')
    .replace(/u\u0308|u:/gi, 'v')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[1-5]$/, '');
}

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];

export function splitInitialFinal(syllable: string): { initial: string; final: string } {
  const t = toneless(syllable);
  const initial = INITIALS.find((i) => t.startsWith(i)) || '';
  return { initial, final: t.slice(initial.length) };
}

/** Pairs Vietnamese speakers commonly merge. */
const INITIAL_CONFUSIONS = [
  ['z', 'zh'], ['c', 'ch'], ['s', 'sh'], ['n', 'l'], ['b', 'p'], ['d', 't'], ['g', 'k'],
  ['j', 'q'], ['z', 'c'], ['zh', 'ch'], ['x', 's'], ['x', 'sh'], ['r', 'l'], ['r', 'y'], ['h', 'f'],
];
const FINAL_CONFUSIONS = [
  ['an', 'ang'], ['en', 'eng'], ['in', 'ing'], ['ian', 'iang'], ['uan', 'uang'], ['un', 'ong'],
  ['u', 'v'], ['ue', 've'], ['e', 'o'], ['ie', 'ei'], ['ou', 'u'], ['iu', 'ou'],
];
const pairHit = (pairs: string[][], a: string, b: string) => pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/* -------------------------------------------------------------------------- */
/* Scoring                                                                     */
/* -------------------------------------------------------------------------- */

function compareSyllables(target: string, heardChar: string, targetChar: string): { score: number; reason: SyllableReason; heardPinyin: string } {
  if (heardChar === targetChar) return { score: 100, reason: 'exact', heardPinyin: target };
  const readings = /^[a-zü]+[1-5]?$/i.test(heardChar) || /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(heardChar)
    ? [heardChar.toLowerCase()]
    : getPinyinIndex().get(heardChar) || [];
  if (readings.length === 0) return { score: 40, reason: 'substituted', heardPinyin: '' };

  const tTone = getPinyinTone(target);
  const tBase = toneless(target);
  let best: { score: number; reason: SyllableReason; heardPinyin: string } = { score: 40, reason: 'substituted', heardPinyin: readings[0] };
  for (const r of readings) {
    const base = toneless(r);
    const tone = getPinyinTone(r);
    let cand: { score: number; reason: SyllableReason } = { score: 40, reason: 'substituted' };
    if (base === tBase) {
      // Unmarked input is optional, but an explicit 5 specifies a neutral tone.
      const unspecified = (tone === 5 && !r.endsWith('5')) || (tTone === 5 && !target.endsWith('5'));
      cand = tone === tTone || unspecified ? { score: 95, reason: 'homophone' } : { score: 72, reason: 'tone' };
    } else {
      const a = splitInitialFinal(target);
      const b = splitInitialFinal(r);
      if (a.final === b.final && pairHit(INITIAL_CONFUSIONS, a.initial, b.initial)) cand = { score: 66, reason: 'initial' };
      else if (a.initial === b.initial && (pairHit(FINAL_CONFUSIONS, a.final, b.final) || a.final.replace(/g$/, '') === b.final.replace(/g$/, ''))) cand = { score: 64, reason: 'final' };
    }
    if (cand.score > best.score) best = { ...cand, heardPinyin: r };
  }
  return best;
}

const statusOf = (score: number): SyllableStatus => (score >= 85 ? 'good' : score >= 60 ? 'warn' : 'bad');

/**
 * Align the heard characters to the target with a weighted LCS and score each
 * target syllable. `transcript` may be hanzi or pinyin.
 */
export function scoreSentence(targetHanzi: string, targetPinyin: string, transcript: string): SentenceScore {
  const targetChars = Array.from(targetHanzi || '').filter((c) => HANZI_RE.test(c));
  const syllables = (alignPinyinToChars(targetPinyin, targetChars.length) || targetChars.map((c) => getPinyinIndex().get(c)?.[0] || '')).map((p) =>
    p.toLowerCase()
  );

  const raw = (transcript || '').trim();
  const isLatin = raw.length > 0 && !HANZI_RE.test(raw) && /[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/.test(raw);
  const heard: string[] = isLatin ? splitPinyinSyllables(raw.toLowerCase()) : Array.from(normalizeTranscript(raw)).filter((c) => HANZI_RE.test(c));

  const n = targetChars.length;
  const m = heard.length;
  // dp[i][j] = best total score aligning target[0..i) with heard[0..j)
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const pair = (i: number, j: number) => compareSyllables(syllables[i], heard[j], targetChars[i]);
  const cache: ({ score: number; reason: SyllableReason; heardPinyin: string } | undefined)[][] = Array.from({ length: n }, () => new Array(m));
  const get = (i: number, j: number) => (cache[i][j] ||= pair(i, j));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const c = get(i - 1, j - 1);
      const take = c.score >= 60 ? dp[i - 1][j - 1] + c.score : dp[i - 1][j - 1] + c.score * 0.5;
      dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1], take);
    }
  }
  // Backtrack
  const assigned: (number | null)[] = new Array(n).fill(null);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const c = get(i - 1, j - 1);
    const take = c.score >= 60 ? dp[i - 1][j - 1] + c.score : dp[i - 1][j - 1] + c.score * 0.5;
    if (Math.abs(dp[i][j] - take) < 1e-9 && take > Math.max(dp[i - 1][j], dp[i][j - 1]) - 1e-9) {
      assigned[i - 1] = j - 1;
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  const scored: SyllableScore[] = targetChars.map((ch, idx) => {
    const k = assigned[idx];
    if (k === null || k === undefined) {
      return { char: ch, pinyin: syllables[idx] || '', score: 20, status: 'bad', reason: 'missing', heard: '', heardPinyin: '' };
    }
    const c = get(idx, k);
    return {
      char: ch,
      pinyin: syllables[idx] || '',
      score: c.score,
      status: statusOf(c.score),
      reason: c.reason,
      heard: heard[k],
      heardPinyin: c.heardPinyin,
    };
  });
  const avg = scored.length ? scored.reduce((a, b) => a + b.score, 0) / scored.length : 0;
  // Extra words the learner added cost a little.
  const extra = Math.max(0, m - scored.filter((s) => s.reason !== 'missing').length);
  const score = Math.max(0, Math.min(100, Math.round(avg - extra * 3)));
  return { score, syllables: scored, transcript: raw };
}

/** Pick the best of the recogniser's alternatives. */
export function scoreBestAlternative(targetHanzi: string, targetPinyin: string, alternatives: string[]): SentenceScore {
  const candidates = alternatives.filter((a) => a && a.trim());
  if (candidates.length === 0) return scoreSentence(targetHanzi, targetPinyin, '');
  return candidates
    .map((a) => scoreSentence(targetHanzi, targetPinyin, a))
    .reduce((best, cur) => (cur.score > best.score ? cur : best));
}

/* -------------------------------------------------------------------------- */
/* Tips for Vietnamese learners                                                */
/* -------------------------------------------------------------------------- */

export interface PronunciationTip {
  title: string;
  mouth: string;
  tip: string;
  example?: string;
}

const RETROFLEX: PronunciationTip = {
  title: 'Âm uốn lưỡi zh · ch · sh · r',
  mouth: 'Cong đầu lưỡi lên chạm (hoặc gần chạm) phần nướu cứng phía sau răng trên, môi hơi tròn.',
  tip: 'Người Việt hay đọc thành “tr/s” bẹt. Giữ lưỡi cong khi bật âm: zh ≈ “tr” không bật hơi, ch ≈ “tr” bật mạnh hơi, sh ≈ “s” cong lưỡi.',
  example: '知道 zhīdào · 吃饭 chīfàn · 是 shì',
};
const DENTAL: PronunciationTip = {
  title: 'Âm đầu lưỡi z · c · s',
  mouth: 'Đầu lưỡi đặt thẳng sau răng cửa dưới, lưỡi phẳng, không cong.',
  tip: 'z ≈ “ch” nhẹ của tiếng Việt nhưng lưỡi phẳng; c giống z nhưng bật một luồng hơi mạnh; s là “x” của tiếng Việt.',
  example: '早 zǎo · 菜 cài · 四 sì',
};
const ASPIRATED: PronunciationTip = {
  title: 'Âm bật hơi p · t · k · q · c · ch',
  mouth: 'Đặt tờ giấy trước miệng: âm bật hơi phải làm giấy rung mạnh.',
  tip: 'Tiếng Việt “t, p” gần như không bật hơi. Với p/t/k/q/c/ch, hãy đẩy mạnh luồng hơi ra ngay khi mở miệng — t giống “th” của tiếng Việt.',
  example: '跑 pǎo · 他 tā · 看 kàn · 去 qù',
};
const UNASPIRATED: PronunciationTip = {
  title: 'Âm không bật hơi b · d · g · j · z · zh',
  mouth: 'Môi/lưỡi chặn hơi rồi mở nhẹ, không thổi hơi ra.',
  tip: 'b, d, g trong pinyin là âm câm (vô thanh): b gần “p” Việt không bật hơi, d gần “t”, g gần “c/k”. Đừng đọc như “b, đ, g” tiếng Việt.',
  example: '爸爸 bàba · 大 dà · 狗 gǒu',
};
const NL: PronunciationTip = {
  title: 'Phân biệt n và l',
  mouth: 'n: đầu lưỡi chặn nướu, hơi đi qua mũi. l: đầu lưỡi chạm nướu, hơi đi hai bên lưỡi.',
  tip: 'Bịt mũi thử đọc: nếu âm bị nghẹt là n, vẫn rõ là l.',
  example: '你 nǐ · 里 lǐ · 女 nǚ · 绿 lǜ',
};
const JQX: PronunciationTip = {
  title: 'Âm mặt lưỡi j · q · x',
  mouth: 'Mặt lưỡi áp lên ngạc cứng, đầu lưỡi tì sau răng dưới, khóe miệng kéo nhẹ như cười.',
  tip: 'j ≈ “ch” mềm, q ≈ “ch” bật hơi, x ≈ “x” nhưng lưỡi áp lên ngạc. Sau j/q/x, “u” thật ra là “ü”.',
  example: '家 jiā · 去 qù · 谢谢 xièxie',
};
const UMLAUT: PronunciationTip = {
  title: 'Nguyên âm ü (yu, ju, qu, xu, nü, lü)',
  mouth: 'Đọc “i” rồi giữ nguyên lưỡi, chu tròn môi lại.',
  tip: 'Người Việt hay đọc thành “uy”. Âm ü là một âm liền, môi tròn từ đầu đến cuối.',
  example: '去 qù · 雨 yǔ · 女 nǚ',
};
const NASAL: PronunciationTip = {
  title: 'Vần mũi -n và -ng',
  mouth: '-n: kết thúc bằng đầu lưỡi chạm nướu trên. -ng: cuống lưỡi nâng lên, miệng mở hơn.',
  tip: 'Tiếng Việt “an/ang” khác cách phát âm này. Kéo dài vần một chút và để ý vị trí lưỡi khi kết thúc.',
  example: '看 kàn ↔ 抗 kàng · 心 xīn ↔ 星 xīng',
};
const ER: PronunciationTip = {
  title: 'Âm e (喝, 饿, 了)',
  mouth: 'Miệng mở vừa, môi không tròn, lưỡi lùi về sau.',
  tip: 'Không đọc thành “e” hay “ê” tiếng Việt; gần với “ơ” nhưng lưỡi lùi sâu hơn.',
  example: '喝 hē · 饿 è · 哥哥 gēge',
};
const TONE: Record<number, PronunciationTip> = {
  1: { title: 'Thanh 1 (ˉ) — cao, đều', mouth: 'Giữ giọng ở mức cao, phẳng như hát một nốt.', tip: 'Người Việt dễ hạ giọng ở cuối. Giữ cao và đều đến hết âm.', example: '妈 mā · 天 tiān' },
  2: { title: 'Thanh 2 (ˊ) — đi lên', mouth: 'Từ giọng trung bình đẩy lên cao, như hỏi “hả?”.', tip: 'Giống dấu sắc kéo dài, đi lên dứt khoát, không gãy giọng như dấu hỏi.', example: '来 lái · 学 xué' },
  3: { title: 'Thanh 3 (ˇ) — xuống thấp rồi lên', mouth: 'Hạ giọng thật thấp, hơi trầm ở cổ họng.', tip: 'Trong câu thường chỉ đọc nửa thanh (thấp, không lên). Hai thanh 3 liền nhau: thanh đầu đổi thành thanh 2 — 你好 → ní hǎo.', example: '你好 ní hǎo · 很好 hén hǎo' },
  4: { title: 'Thanh 4 (ˋ) — rơi mạnh', mouth: 'Từ cao rơi thẳng xuống, dứt khoát.', tip: 'Giống dấu nặng nhưng bắt đầu từ cao. Đừng kéo dài.', example: '是 shì · 去 qù' },
  5: { title: 'Thanh nhẹ', mouth: 'Đọc ngắn, nhẹ, theo độ cao của âm trước.', tip: 'Không nhấn. 了, 的, 吗, 们 và âm thứ hai trong 妈妈, 谢谢 là thanh nhẹ.', example: '谢谢 xièxie · 我们 wǒmen' },
};

export function getPronunciationTips(s: Pick<SyllableScore, 'pinyin' | 'reason' | 'heardPinyin'>, nextPinyin?: string): PronunciationTip[] {
  const tips: PronunciationTip[] = [];
  const { initial, final } = splitInitialFinal(s.pinyin);
  const heard = s.heardPinyin ? splitInitialFinal(s.heardPinyin) : null;
  const tone = getPinyinTone(s.pinyin);

  if (s.reason === 'tone') {
    if (tone === 3 && nextPinyin && getPinyinTone(nextPinyin) === 3) tips.push(TONE[3]);
    else tips.push(TONE[tone]);
  }
  const consider = (i: string) => {
    if (['zh', 'ch', 'sh', 'r'].includes(i)) return RETROFLEX;
    if (['z', 'c', 's'].includes(i)) return DENTAL;
    if (['n', 'l'].includes(i)) return NL;
    if (['j', 'q', 'x'].includes(i)) return JQX;
    if (['p', 't', 'k'].includes(i)) return ASPIRATED;
    if (['b', 'd', 'g'].includes(i)) return UNASPIRATED;
    return null;
  };
  if (s.reason === 'initial' && heard) {
    const pair = [initial, heard.initial];
    if (pair.some((x) => ['p', 't', 'k', 'q', 'c', 'ch'].includes(x)) && pair.some((x) => ['b', 'd', 'g', 'j', 'z', 'zh'].includes(x))) tips.push(ASPIRATED);
    const t = consider(initial);
    if (t && !tips.includes(t)) tips.push(t);
  }
  if (s.reason === 'final' || /n$|ng$/.test(final)) {
    if (s.reason === 'final' && /n$|ng$/.test(final)) tips.push(NASAL);
  }
  if (/^(v|ve|van|vn)$/.test(final) || ((['j', 'q', 'x', 'y'].includes(initial)) && final.startsWith('u'))) tips.push(UMLAUT);
  if (final === 'e' && !tips.includes(ER) && s.reason !== 'exact') tips.push(ER);

  if (tips.length === 0) {
    const t = consider(initial);
    if (t) tips.push(t);
    tips.push(TONE[tone]);
  }
  return tips.slice(0, 2);
}

export const REASON_LABELS: Record<SyllableReason, string> = {
  exact: 'Chuẩn',
  homophone: 'Đúng âm (máy ghi chữ đồng âm)',
  tone: 'Sai thanh điệu',
  initial: 'Lẫn phụ âm đầu',
  final: 'Lẫn vần',
  substituted: 'Máy nghe ra chữ khác',
  missing: 'Thiếu âm / chưa nghe thấy',
};
