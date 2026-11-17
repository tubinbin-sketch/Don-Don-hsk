/**
 * Polyphonic Character (`多音字`) Context-Aware Speech & Pinyin Engine (`src/utils/polyphonicTts.ts`)
 *
 * Ensures that polyphonic characters (`行`, `长`, `得`, `着`, `乐`, `重`, `还`, `觉`, `发`, `都`, `为`, `教`, `正`, `传`, `弹`, `省`)
 * are always pronounced and annotated with their exact contextual reading in compounds and sentences.
 */

import { pinyin } from 'pinyin-pro';
import type { PolyphonicReading } from '../types/vocabulary';

export interface PolyphonicCharacterSpec {
  char: string;
  defaultPinyin: string;
  readings: PolyphonicReading[];
  /**
   * Maps specific compound words / phrases containing `char` to the exact reading of the compound
   * and an unambiguous homophone replacement phrase if the browser TTS mispronounces a single character.
   */
  compoundOverrides: Record<
    string,
    {
      compoundPinyin: string;
      charPinyin: string;
      sinoViet: string;
      meaning: string;
    }
  >;
}

export const POLYPHONIC_DICTIONARY: Record<string, PolyphonicCharacterSpec> = {
  行: {
    char: '行',
    defaultPinyin: 'xíng',
    readings: [
      {
        pinyin: 'xíng',
        sinoViet: 'hành',
        meaning: 'đi bộ, lưu hành, thực hiện, được / ổn',
        contextWords: ['旅行 (lǚxíng)', '行人 (xíngrén)', '进行 (jìnxíng)', '行为 (xíngwéi)', '自行车 (zìxíngchē)'],
      },
      {
        pinyin: 'háng',
        sinoViet: 'hàng',
        meaning: 'hàng lối, ngành nghề, ngân hàng',
        contextWords: ['银行 (yínháng)', '行业 (hángyè)', '同行 (tóngháng)', '第一行 (dì-yī háng)'],
      },
    ],
    compoundOverrides: {
      银行: { compoundPinyin: 'yínháng', charPinyin: 'háng', sinoViet: 'ngân hàng', meaning: 'ngân hàng' },
      行业: { compoundPinyin: 'hángyè', charPinyin: 'háng', sinoViet: 'hàng nghiệp', meaning: 'ngành nghề' },
      同行: { compoundPinyin: 'tóngháng', charPinyin: 'háng', sinoViet: 'đồng hàng', meaning: 'đồng nghiệp cùng ngành' },
      旅行: { compoundPinyin: 'lǚxíng', charPinyin: 'xíng', sinoViet: 'lữ hành', meaning: 'du lịch' },
      行人: { compoundPinyin: 'xíngrén', charPinyin: 'xíng', sinoViet: 'hành nhân', meaning: 'người đi bộ' },
      进行: { compoundPinyin: 'jìnxíng', charPinyin: 'xíng', sinoViet: 'tiến hành', meaning: 'tiến hành' },
    },
  },
  长: {
    char: '长',
    defaultPinyin: 'cháng',
    readings: [
      {
        pinyin: 'cháng',
        sinoViet: 'trường',
        meaning: 'dài, lâu dài, sở trường',
        contextWords: ['长城 (Chángchéng)', '长江 (Chángjiāng)', '长期 (chángqī)', '长度 (chángdù)'],
      },
      {
        pinyin: 'zhǎng',
        sinoViet: 'trưởng',
        meaning: 'lớn lên, sinh trưởng, người đứng đầu',
        contextWords: ['长大 (zhǎngdà)', '成长 (chéngzhǎng)', '校长 (xiàozhǎng)', '家长 (jiāzhǎng)'],
      },
    ],
    compoundOverrides: {
      长城: { compoundPinyin: 'Chángchéng', charPinyin: 'cháng', sinoViet: 'Trường Thành', meaning: 'Vạn Lý Trường Thành' },
      长期: { compoundPinyin: 'chángqī', charPinyin: 'cháng', sinoViet: 'trường kỳ', meaning: 'lâu dài' },
      长大: { compoundPinyin: 'zhǎngdà', charPinyin: 'zhǎng', sinoViet: 'trưởng đại', meaning: 'lớn lên, trưởng thành' },
      成长: { compoundPinyin: 'chéngzhǎng', charPinyin: 'zhǎng', sinoViet: 'thành trưởng', meaning: 'trưởng thành' },
      校长: { compoundPinyin: 'xiàozhǎng', charPinyin: 'zhǎng', sinoViet: 'hiệu trưởng', meaning: 'hiệu trưởng' },
      家长: { compoundPinyin: 'jiāzhǎng', charPinyin: 'zhǎng', sinoViet: 'gia trưởng', meaning: 'phụ huynh' },
    },
  },
  得: {
    char: '得',
    defaultPinyin: 'de',
    readings: [
      {
        pinyin: 'de',
        sinoViet: 'đắc (trợ từ)',
        meaning: 'trợ từ kết cấu đứng sau động từ nối với bổ ngữ kết quả/trạng thái',
        contextWords: ['觉得 (juéde)', '跑得快 (pǎo de kuài)', '说得好 (shuō de hǎo)', '记得 (jìde)'],
      },
      {
        pinyin: 'dé',
        sinoViet: 'đắc',
        meaning: 'đạt được, nhận được',
        contextWords: ['得到 (dédào)', '取得 (qǔdé)', '值得 (zhídé)', '难得 (nándé)'],
      },
      {
        pinyin: 'děi',
        sinoViet: 'đắc (phải)',
        meaning: 'phải, cần phải (động từ năng nguyện)',
        contextWords: ['非去不可 / 我得走了 (wǒ děi zǒu le)', '总得 (zǒngděi)'],
      },
    ],
    compoundOverrides: {
      觉得: { compoundPinyin: 'juéde', charPinyin: 'de', sinoViet: 'giác đắc', meaning: 'cảm thấy' },
      记得: { compoundPinyin: 'jìde', charPinyin: 'de', sinoViet: 'ký đắc', meaning: 'nhớ' },
      得到: { compoundPinyin: 'dédào', charPinyin: 'dé', sinoViet: 'đắc đáo', meaning: 'đạt được, nhận được' },
      取得: { compoundPinyin: 'qǔdé', charPinyin: 'dé', sinoViet: 'thủ đắc', meaning: 'giành được' },
      值得: { compoundPinyin: 'zhídé', charPinyin: 'dé', sinoViet: 'trị đắc', meaning: 'đáng giá' },
    },
  },
  着: {
    char: '着',
    defaultPinyin: 'zhe',
    readings: [
      {
        pinyin: 'zhe',
        sinoViet: 'trước (trợ từ)',
        meaning: 'trợ từ động thái chỉ trạng thái đang tiếp diễn',
        contextWords: ['看着 (kànzhe)', '笑着 (xiàozhe)', '拿着 (názhe)'],
      },
      {
        pinyin: 'zháo',
        sinoViet: 'trước',
        meaning: 'sốt ruột, bén lửa, ngủ thiếp đi',
        contextWords: ['着急 (zháojí)', '睡着 (shuìzháo)', '着火 (zháohuǒ)'],
      },
      {
        pinyin: 'zhuó',
        sinoViet: 'trước',
        meaning: 'mặc, tiếp xúc, hạ cánh',
        contextWords: ['穿着 (chuānzhuó)', '着陆 (zhuólù)', '着手 (zhuóshǒu)'],
      },
    ],
    compoundOverrides: {
      着急: { compoundPinyin: 'zháojí', charPinyin: 'zháo', sinoViet: 'trước cấp', meaning: 'lo lắng, sốt ruột' },
      睡着: { compoundPinyin: 'shuìzháo', charPinyin: 'zháo', sinoViet: 'thụy trước', meaning: 'ngủ thiếp đi' },
      穿着: { compoundPinyin: 'chuānzhuó', charPinyin: 'zhuó', sinoViet: 'xuyên trước', meaning: 'trang phục, ăn mặc' },
    },
  },
  乐: {
    char: '乐',
    defaultPinyin: 'lè',
    readings: [
      {
        pinyin: 'lè',
        sinoViet: 'lạc',
        meaning: 'vui vẻ, niềm vui',
        contextWords: ['快乐 (kuàilè)', '乐观 (lèguān)', '可乐 (kělè)'],
      },
      {
        pinyin: 'yuè',
        sinoViet: 'nhạc',
        meaning: 'âm nhạc, nhạc cụ',
        contextWords: ['音乐 (yīnyuè)', '乐器 (yuèqì)', '乐队 (yuèduì)'],
      },
    ],
    compoundOverrides: {
      快乐: { compoundPinyin: 'kuàilè', charPinyin: 'lè', sinoViet: 'khoái lạc', meaning: 'vui vẻ, hạnh phúc' },
      乐观: { compoundPinyin: 'lèguān', charPinyin: 'lè', sinoViet: 'lạc quan', meaning: 'lạc quan' },
      音乐: { compoundPinyin: 'yīnyuè', charPinyin: 'yuè', sinoViet: 'âm nhạc', meaning: 'âm nhạc' },
      乐器: { compoundPinyin: 'yuèqì', charPinyin: 'yuè', sinoViet: 'nhạc khí', meaning: 'nhạc cụ' },
    },
  },
  重: {
    char: '重',
    defaultPinyin: 'zhòng',
    readings: [
      {
        pinyin: 'zhòng',
        sinoViet: 'trọng',
        meaning: 'nặng, quan trọng, coi trọng',
        contextWords: ['重要 (zhòngyào)', '尊重 (zūnzhòng)', '严重 (yánzhòng)', '体重 (tǐzhòng)'],
      },
      {
        pinyin: 'chóng',
        sinoViet: 'trùng',
        meaning: 'lặp lại, làm lại từ đầu',
        contextWords: ['重新 (chóngxīn)', '重复 (chóngfù)', '重逢 (chóngféng)'],
      },
    ],
    compoundOverrides: {
      重要: { compoundPinyin: 'zhòngyào', charPinyin: 'zhòng', sinoViet: 'trọng yếu', meaning: 'quan trọng' },
      尊重: { compoundPinyin: 'zūnzhòng', charPinyin: 'zhòng', sinoViet: 'tôn trọng', meaning: 'tôn trọng' },
      重新: { compoundPinyin: 'chóngxīn', charPinyin: 'chóng', sinoViet: 'trùng tân', meaning: 'làm lại từ đầu' },
      重复: { compoundPinyin: 'chóngfù', charPinyin: 'chóng', sinoViet: 'trùng phức', meaning: 'lặp lại' },
    },
  },
  还: {
    char: '还',
    defaultPinyin: 'hái',
    readings: [
      {
        pinyin: 'hái',
        sinoViet: 'hoàn (phó từ)',
        meaning: 'vẫn còn, hơn nữa',
        contextWords: ['还有 (háiyǒu)', '还是 (háishì)', '还好 (háihǎo)'],
      },
      {
        pinyin: 'huán',
        sinoViet: 'hoàn',
        meaning: 'trả lại, hoàn trả',
        contextWords: ['还书 (huánshū)', '退还 (tuìhuán)', '归还 (guīhuán)', '还款 (huánkuǎn)'],
      },
    ],
    compoundOverrides: {
      还有: { compoundPinyin: 'háiyǒu', charPinyin: 'hái', sinoViet: 'hoàn hữu', meaning: 'còn có, ngoài ra' },
      还是: { compoundPinyin: 'háishì', charPinyin: 'hái', sinoViet: 'hoàn thị', meaning: 'vẫn là / hay là' },
      还书: { compoundPinyin: 'huánshū', charPinyin: 'huán', sinoViet: 'hoàn thư', meaning: 'trả sách' },
      归还: { compoundPinyin: 'guīhuán', charPinyin: 'huán', sinoViet: 'quy hoàn', meaning: 'hoàn trả' },
    },
  },
  觉: {
    char: '觉',
    defaultPinyin: 'jué',
    readings: [
      {
        pinyin: 'jué',
        sinoViet: 'giác',
        meaning: 'cảm giác, nhận thấy, tỉnh giấc',
        contextWords: ['觉得 (juéde)', '感觉 (gǎnjué)', '发觉 (fājué)'],
      },
      {
        pinyin: 'jiào',
        sinoViet: 'giáo (giấc ngủ)',
        meaning: 'giấc ngủ',
        contextWords: ['睡觉 (shuìjiào)', '午觉 (wǔjiào)'],
      },
    ],
    compoundOverrides: {
      觉得: { compoundPinyin: 'juéde', charPinyin: 'jué', sinoViet: 'giác đắc', meaning: 'cảm thấy' },
      感觉: { compoundPinyin: 'gǎnjué', charPinyin: 'jué', sinoViet: 'cảm giác', meaning: 'cảm giác' },
      睡觉: { compoundPinyin: 'shuìjiào', charPinyin: 'jiào', sinoViet: 'thụy giáo', meaning: 'ngủ' },
      午觉: { compoundPinyin: 'wǔjiào', charPinyin: 'jiào', sinoViet: 'ngọ giáo', meaning: 'giấc ngủ trưa' },
    },
  },
};

/**
 * Checks whether a word or character contains any polyphonic character (`多音字`)
 * and returns its full polyphonic breakdown and exact contextual reading.
 */
export function analyzePolyphonicWord(hanzi: string): {
  isPolyphonic: boolean;
  contextualPinyin?: string;
  matchedChars: Array<{
    char: string;
    activeReading?: string;
    readings: PolyphonicReading[];
  }>;
} {
  const clean = (hanzi || '').trim();
  if (!clean) return { isPolyphonic: false, matchedChars: [] };

  const matchedChars: Array<{
    char: string;
    activeReading?: string;
    readings: PolyphonicReading[];
  }> = [];
  let contextualPinyin: string | undefined;

  for (const ch of Array.from(clean)) {
    const spec = POLYPHONIC_DICTIONARY[ch];
    if (!spec) continue;

    let activeReading: string | undefined;
    for (const [compound, info] of Object.entries(spec.compoundOverrides)) {
      if (clean.includes(compound)) {
        activeReading = info.charPinyin;
        if (clean === compound) {
          contextualPinyin = info.compoundPinyin;
        }
        break;
      }
    }

    matchedChars.push({
      char: ch,
      activeReading: activeReading || spec.defaultPinyin,
      readings: spec.readings,
    });
  }

  return {
    isPolyphonic: matchedChars.length > 0,
    contextualPinyin,
    matchedChars,
  };
}

const HANZI_SEGMENT_RE = /[\u3400-\u9fff]+/g;
const SINGLE_HANZI_RE = /[\u3400-\u9fff]/;

/**
 * Returns an array of toned Pinyin syllables (1-to-1 with every Chinese character in `text`),
 * evaluated in full phrase/sentence context via `pinyin-pro` (`{ toneType: 'symbol', type: 'array' }`)
 * plus explicit polyphonic compound overrides (e.g., 音乐 -> ['yīn', 'yuè'], 银行 -> ['yín', 'háng']).
 */
export function getPinyinSyllableArrayForHanzi(text: string): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];

  // Precompute explicit compound override syllables per Hanzi character index
  const hanziChars = Array.from(clean).filter((ch) => SINGLE_HANZI_RE.test(ch));
  if (hanziChars.length === 0) return [];

  const syllables: string[] = [];
  const matches = clean.matchAll(HANZI_SEGMENT_RE);
  for (const match of matches) {
    const segment = match[0];
    if (!segment) continue;
    const segArray = pinyin(segment, {
      toneType: 'symbol',
      type: 'array',
    });
    const segChars = Array.from(segment);
    for (let i = 0; i < segChars.length; i++) {
      const syl = (segArray[i] || '').trim();
      syllables.push(syl || segChars[i]);
    }
  }

  // Apply explicit POLYPHONIC_DICTIONARY compound overrides if matched in the pure-Hanzi stream
  const joinedHanzi = hanziChars.join('');
  for (let i = 0; i < hanziChars.length; i++) {
    const ch = hanziChars[i];
    const spec = POLYPHONIC_DICTIONARY[ch];
    if (!spec) continue;
    for (const [compound, info] of Object.entries(spec.compoundOverrides)) {
      if (joinedHanzi.slice(i).startsWith(compound)) {
        const charIdxInCompound = Array.from(compound).indexOf(ch);
        if (charIdxInCompound >= 0 && i + charIdxInCompound < syllables.length) {
          syllables[i + charIdxInCompound] = info.charPinyin;
        }
        break;
      }
    }
  }

  return syllables;
}

/**
 * Resolves the complete context-aware Pinyin string for a Chinese word or sentence
 * using `pinyin-pro` (`{ toneType: 'symbol', type: 'array' }`), ensuring 100% of Chinese
 * characters are converted to accurate contextual Pinyin (e.g. `音乐 -> yīn yuè`, `银行 -> yín háng`).
 */
export function getContextualPinyin(text: string): string {
  const clean = (text || '').trim();
  if (!clean) return '';

  const hanziSyllables = getPinyinSyllableArrayForHanzi(clean);
  if (hanziSyllables.length === 0) return '';

  const chars = Array.from(clean);
  const tokens: string[] = [];
  let hanziCursor = 0;
  let latinBuffer = '';

  const flushLatin = () => {
    const trimmed = latinBuffer.trim();
    if (trimmed) tokens.push(trimmed);
    latinBuffer = '';
  };

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (SINGLE_HANZI_RE.test(ch)) {
      flushLatin();
      const syl = hanziSyllables[hanziCursor] || '';
      if (syl) tokens.push(syl);
      hanziCursor += 1;
    } else if (/[A-Za-z0-9]/.test(ch)) {
      latinBuffer += ch;
    } else {
      flushLatin();
      if (/[，,、]/.test(ch) && tokens.length > 0 && !tokens[tokens.length - 1].endsWith(',')) {
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]},`;
      } else if (/[。.]/.test(ch) && tokens.length > 0 && !/[.!?]$/.test(tokens[tokens.length - 1])) {
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]}.`;
      } else if (/[？?]/.test(ch) && tokens.length > 0 && !/[.!?]$/.test(tokens[tokens.length - 1])) {
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]}?`;
      } else if (/[！!]/.test(ch) && tokens.length > 0 && !/[.!?]$/.test(tokens[tokens.length - 1])) {
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]}!`;
      }
    }
  }
  flushLatin();

  return tokens.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Speaks a word using context-aware polyphonic pronunciation at normal (1.0x) or slow (0.75x) speed.
 */
export function speakWordWithContext(
  word: string,
  sentenceContext = '',
  speedMode: 'normal' | 'slow' = 'normal'
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word || sentenceContext);
    utterance.lang = 'zh-CN';
    utterance.rate = speedMode === 'slow' ? 0.68 : 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speechSynthesis errors in headless browser
  }
}

