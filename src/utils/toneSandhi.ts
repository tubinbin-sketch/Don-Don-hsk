import { isLayoutGap } from './mandarinPhrasing';
import { alignPinyinToChars, changeSyllableTone, getPinyinTone } from './pinyinSyllables';

export interface ToneSandhiRuleHit {
  phrase: string;
  originalPinyin: string;
  spokenPinyin: string;
  ruleType: 'third-tone' | 'bu-sandhi' | 'yi-sandhi' | 'neutral-tone';
  explanationVi: string;
  /** Inclusive indices among Hanzi only, excluding punctuation. */
  startHanziIndex: number;
  endHanziIndex: number;
}

// Some lessons already spell the surface reading (e.g. ní hǎo). Only
// reconstruct citation tones for known third tones, never any rising tone.
const THIRD_TONES = new Set('你好我很小可以水果老早起跑洗澡手表管理展览馆演讲草稿友理解永远美只有旅买米雨伞体检产品处理影响勇敢感想法语请等哪里几口姐每晚冷把写给打久尺本笔五九两百秒');

// Prosodic word boundaries in the practice recordings. For example, the
// tones in 影响 | 理解 change within each word, not across the two words.
const PHRASE_BREAKS = [
  '上午|九点', '下午|五点|以前', '也|可以', '正好|可以', '采访里|有几', '影响|理解',
  '我|很好', '你|很好', '我|可以', '你|可以', '买|水果', '買|水果', '小|老虎',
];

// Use the unstressed, conversational reading only for clear constructions.
// Sequences such as 一百一 and 不一不二 are not verb reduplications.
const LIGHT_YI = new Set('看想试試找等听聽读讀写寫说說问問走坐吃喝学學猜尝嘗帮幫练練玩用算查数數比摸转轉休笑');
const LIGHT_BU = new Set('是有要会會能可去来來行好对對喜欢歡怕想敢看懂吃喝买買开開回说說做听聽远遠贵貴大小冷热熱忙累快慢难難美爱愛');
const POTENTIALS = new Set([
  '对不起', '對不起', '听不懂', '聽不懂', '看不懂', '看不见', '看不見',
  '听不见', '聽不見', '来不及', '來不及', '买不起', '買不起', '做不到', '睡不着', '睡不著',
]);

/** Apply connected speech only within an unbroken run of aligned Hanzi. */
export function analyzeConnectedTones(hanzi: string, readings: readonly string[]) {
  const matches = Array.from(hanzi.matchAll(/\p{Script=Han}/gu));
  const chars = matches.map(m => m[0]);
  const citation = [...readings];
  const spoken = [...readings];
  const sandhiRules: ToneSandhiRuleHit[] = [];
  const connected = matches.map((m, i) =>
    i + 1 < matches.length && isLayoutGap(hanzi.slice(m.index + m[0].length, matches[i + 1].index))
  );
  const result = { citation, spoken, sandhiRules, connected };
  if (chars.length !== readings.length) return result;

  // Only separate adjacent third tones at these boundaries. Keep all
  // character indices stable for highlighting, even across punctuation.
  const plain = chars.join('');
  for (const phrase of PHRASE_BREAKS) {
    const parts = phrase.split('|');
    const joined = parts.join('');
    for (let offset = plain.indexOf(joined); offset >= 0; offset = plain.indexOf(joined, offset + 1)) {
      const i = Array.from(plain.slice(0, offset)).length;
      if (!connected.slice(i, i + joined.length - 1).every(Boolean)) continue;
      let cursor = i - 1;
      for (const part of parts.slice(0, -1)) {
        cursor += part.length;
        connected[cursor] = false;
      }
    }
  }

  // Work right to left so a pre-marked group like qíng géi wǒ is recognized
  // before deciding where its third-tone sequence begins.
  for (let i = chars.length - 1; i >= 0; i--) {
    const tone = getPinyinTone(readings[i]);
    if (chars[i] === '一' && (tone === 2 || tone === 4)) {
      citation[i] = changeSyllableTone(readings[i], 1);
    } else if (chars[i] === '不' && tone === 2) {
      citation[i] = changeSyllableTone(readings[i], 4);
    } else if (tone === 2 && THIRD_TONES.has(chars[i]) && connected[i] && getPinyinTone(citation[i + 1]) === 3) {
      citation[i] = changeSyllableTone(readings[i], 3);
    }
    spoken[i] = citation[i];
  }

  const tones = citation.map(getPinyinTone);
  function record(ruleType: ToneSandhiRuleHit['ruleType'], start: number, end: number, explanationVi: string) {
    sandhiRules.push({
      ruleType, explanationVi, startHanziIndex: start, endHanziIndex: end,
      phrase: chars.slice(start, end + 1).join(''),
      originalPinyin: citation.slice(start, end + 1).join(' '),
      spokenPinyin: spoken.slice(start, end + 1).join(' '),
    });
  }

  // Save the rule spans until all tones are known. In 一把伞, 把 is a
  // third tone underlyingly but becomes bá in the displayed example 一把.
  const pending: Parameters<typeof record>[] = [];
  for (let i = 0; i < chars.length - 1; i++) {
    if (!connected[i]) continue;
    const nextTone = tones[i + 1];
    const next = chars[i + 1];
    const prev = connected[i - 1] ? chars[i - 1] : '';
    const triple = prev + chars[i] + next;
    const lightYi = chars[i] === '一' && tones[i] === 1 && prev === next && LIGHT_YI.has(prev);
    const lightBu = chars[i] === '不' && tones[i] === 4 && (POTENTIALS.has(triple) || (prev === next && LIGHT_BU.has(prev)));
    if (lightYi || lightBu) {
      spoken[i] = changeSyllableTone(citation[i], 5);
      pending.push(['neutral-tone', i - 1, i + 1,
        'Trong ' + triple + ', ' + chars[i] + ' thường đọc ngắn và nhẹ (' + spoken[i] + ') khi nói tự nhiên.']);
    } else if (chars[i] === '一' && tones[i] === 1) {
      // Ordinals, dates, sequences of digits and fixed readings like 唯一.
      const weekday = prev === '周' || (connected[i - 2] && /^(星期|礼拜|禮拜)$/.test(chars[i - 2] + prev));
      const grade = next === '年' && connected[i + 1] && /[级級]/.test(chars[i + 2]);
      if (weekday || grade || prev === '万' || prev === '萬' || /[第初唯统統〇零一二三四五六七八九十]/.test(prev) ||
          /[〇零一二三四五六七八九月号號楼樓]/.test(next) || (prev === '月' && next === '日')) continue;
      // 个 can be unstressed in 一个, but its citation tone still governs 一.
      const following = nextTone === 5 && /[个個]/.test(next) ? 4 : nextTone;
      if (following === 5) continue;
      spoken[i] = changeSyllableTone(citation[i], following === 4 ? 2 : 4);
      pending.push(['yi-sandhi', i, i + 1, following !== nextTone
        ? 'Trong ' + chars[i] + next + ', ' + next + ' có thanh gốc là thanh 4 nên 一 đọc là yí dù âm sau đọc nhẹ.'
        : 'Trước ' + next + ' (thanh ' + following + '), 一 (yī) đọc thành ' + spoken[i] + '.']);
    } else if (chars[i] === '不' && tones[i] === 4 && nextTone === 4) {
      spoken[i] = changeSyllableTone(citation[i], 2);
      pending.push(['bu-sandhi', i, i + 1, 'Trước ' + next + ' (thanh 4), 不 (bù) đọc thành ' + spoken[i] + '.']);
    } else if (tones[i] === 3 && nextTone === 3) {
      // A longer run may be phrased several ways. Show one connected
      // reading as a group, not overlapping pairs with contradictory marks.
      const start = i;
      while (connected[i] && tones[i + 1] === 3) {
        spoken[i] = changeSyllableTone(citation[i], 2);
        i++;
      }
      pending.push(['third-tone', start, i, i === start + 1
        ? 'Khi hai thanh 3 đứng liền nhau, âm đầu đọc thành thanh 2.'
        : 'Có nhiều cách ngắt nhóm thanh 3. Ở cách đọc liền này, các âm trước âm cuối đọc thành thanh 2.']);
    }
  }
  for (const rule of pending) record(...rule);
  return result;
}

export interface ToneSandhiAnalysis {
  hasSandhi: boolean;
  ruleBadge: string;
  ruleTitle: string;
  originalPinyin: string;
  spokenPinyin: string;
  explanationVi: string;
  exampleHint: string;
}

export function getToneNumberFromPinyin(syllable: string): 1 | 2 | 3 | 4 | 0 {
  const tone = getPinyinTone(syllable);
  return tone === 5 ? 0 : tone;
}

/** Analyze the word itself, never borrowing a following tone from an example. */
export function analyzeToneSandhi(
  hanzi: string,
  pinyin: string,
  _exampleHanzi = '',
  _examplePinyin = ''
): ToneSandhiAnalysis {
  const cleanHanzi = (hanzi || '').trim();
  const cleanPinyin = (pinyin || '').trim();
  const readings = alignPinyinToChars(cleanPinyin, cleanHanzi.match(/\p{Script=Han}/gu)?.length ?? 0);
  if (!readings?.length) {
    return {
      hasSandhi: false, ruleBadge: '', ruleTitle: '',
      originalPinyin: cleanPinyin, spokenPinyin: cleanPinyin,
      explanationVi: '', exampleHint: '',
    };
  }
  const { citation, spoken, sandhiRules, connected } = analyzeConnectedTones(cleanHanzi, readings);
  const originalPinyin = citation.join(' ');
  const spokenPinyin = spoken.join(' ');
  if (sandhiRules.length) {
    const first = sandhiRules[0];
    const title = sandhiRules.length > 1
      ? 'Biến điệu khi đọc liền'
      : {
        'neutral-tone': 'Thanh nhẹ khi đọc liền',
        'yi-sandhi': 'Biến điệu chữ 一',
        'bu-sandhi': 'Biến điệu chữ 不',
        'third-tone': first.endHanziIndex === first.startHanziIndex + 1 ? 'Biến điệu 3 + 3 → 2 + 3' : 'Biến điệu nhóm thanh 3',
      }[first.ruleType];
    return {
      hasSandhi: true,
      ruleBadge: title,
      ruleTitle: title,
      originalPinyin,
      spokenPinyin,
      explanationVi: sandhiRules.map(rule => rule.explanationVi).join(' '),
      exampleHint: `${cleanHanzi} (${originalPinyin} → ${spokenPinyin})`,
    };
  }

  const toneNumbers = citation.map(getToneNumberFromPinyin);
  const half = toneNumbers.findIndex((tone, i) => tone === 3 && connected[i] && [1, 2, 4].includes(toneNumbers[i + 1]));
  if (half !== -1) {
    return {
      hasSandhi: true,
      ruleBadge: 'Nửa thanh 3 (半三声)',
      ruleTitle: 'Nửa thanh 3',
      originalPinyin,
      spokenPinyin,
      explanationVi: `Hạ giọng ở “${citation[half]}” rồi nối sang “${citation[half + 1]}”, không cần nâng giọng ở cuối âm.`,
      exampleHint: '首都 (shǒudū) · 语言 (yǔyán) · 努力 (nǔlì)',
    };
  }

  const neutral = toneNumbers.findIndex((tone, i) => tone === 0 && connected[i - 1] && toneNumbers[i - 1] !== 0);
  if (neutral !== -1) {
    return {
      hasSandhi: true,
      ruleBadge: 'Thanh nhẹ (轻声)',
      ruleTitle: 'Thanh nhẹ',
      originalPinyin,
      spokenPinyin,
      explanationVi: `Đọc “${citation[neutral]}” ngắn và nhẹ theo cao độ của âm trước.`,
      exampleHint: '咱们 (zánmen) · 朋友 (péngyou) · 暖和 (nuǎnhuo)',
    };
  }

  const toneDescription = toneNumbers.map(t => t === 0 ? 'Thanh nhẹ' : `Thanh ${t}`).join(' + ');
  return {
    hasSandhi: false,
    ruleBadge: 'Chuẩn thanh điệu HSK 3.0',
    ruleTitle: `Giữ thanh gốc (${toneDescription})`,
    originalPinyin,
    spokenPinyin,
    explanationVi: `Giữ thanh gốc khi đọc “${cleanHanzi}” (${originalPinyin}).`,
    exampleHint: 'Nghe mẫu rồi nhắc lại.',
  };
}

/** A compact hint for dictionary cards. Ignore incomplete or unmarked input. */
export function getToneReadingHint(hanzi: string, pinyin: string) {
  const result = analyzeToneSandhi(hanzi, pinyin);
  return result.hasSandhi ? result : null;
}
