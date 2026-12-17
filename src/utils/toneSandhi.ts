import { changeSyllableTone, getPinyinTone } from './pinyinSyllables';

export interface ToneSandhiRuleHit {
  phrase: string;
  originalPinyin: string;
  spokenPinyin: string;
  ruleType: 'third-tone' | 'bu-sandhi' | 'yi-sandhi';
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
const PHRASE_BREAKS = ['上午|九点', '下午|五点|以前', '也|可以', '正好|可以', '采访里|有几', '影响|理解'];

/** Apply connected speech only within an unbroken run of aligned Hanzi. */
export function analyzeConnectedTones(hanzi: string, readings: readonly string[]) {
  const matches = Array.from(hanzi.matchAll(/[\u3400-\u9fff]/g));
  const chars = matches.map(m => m[0]);
  const citation = [...readings];
  const spoken = [...readings];
  const sandhiRules: ToneSandhiRuleHit[] = [];
  const connected = matches.map((m, i) =>
    i + 1 < matches.length && /^[ \t]*$/.test(hanzi.slice(m.index + 1, matches[i + 1].index))
  );
  const result = { citation, spoken, sandhiRules, connected };
  if (chars.length !== readings.length) return result;

  // Only separate adjacent third tones at these boundaries. Keep all
  // character indices stable for highlighting, even across punctuation.
  const plain = chars.join('');
  for (const phrase of PHRASE_BREAKS) {
    const parts = phrase.split('|');
    const joined = parts.join('');
    for (let i = plain.indexOf(joined); i >= 0; i = plain.indexOf(joined, i + 1)) {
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

  for (let i = 0; i < chars.length - 1; i++) {
    if (!connected[i]) continue;
    const nextTone = tones[i + 1];
    const next = chars[i + 1];
    if (chars[i] === '一' && tones[i] === 1) {
      // Ordinals, dates, sequences of digits and fixed readings like 唯一.
      const prev = connected[i - 1] ? chars[i - 1] : '';
      const weekday = prev === '周' || (connected[i - 2] && /^(星期|礼拜|禮拜)$/.test(chars[i - 2] + prev));
      const grade = next === '年' && connected[i + 1] && /[级級]/.test(chars[i + 2]);
      if (weekday || grade || prev === '万' || prev === '萬' || /[第初唯统統〇零一二三四五六七八九十]/.test(prev) ||
          /[〇零一二三四五六七八九月号號楼樓]/.test(next) || (prev === '月' && next === '日')) continue;
      // 个 can be unstressed in 一个, but its citation tone still governs 一.
      const following = nextTone === 5 && /[个個]/.test(next) ? 4 : nextTone;
      if (following === 5) continue;
      spoken[i] = changeSyllableTone(citation[i], following === 4 ? 2 : 4);
      record('yi-sandhi', i, i + 1, `Trước ${next} (thanh ${following}), 一 (yī) đọc thành ${spoken[i]}.`);
    } else if (chars[i] === '不' && tones[i] === 4 && nextTone === 4) {
      spoken[i] = changeSyllableTone(citation[i], 2);
      record('bu-sandhi', i, i + 1, `Trước ${next} (thanh 4), 不 (bù) đọc thành ${spoken[i]}.`);
    } else if (tones[i] === 3 && nextTone === 3) {
      // A longer run may be phrased several ways. Show one connected
      // reading as a group, not overlapping pairs with contradictory marks.
      const start = i;
      while (connected[i] && tones[i + 1] === 3) {
        spoken[i] = changeSyllableTone(citation[i], 2);
        i++;
      }
      record('third-tone', start, i, i === start + 1
        ? 'Khi hai thanh 3 đứng liền nhau, âm đầu đọc thành thanh 2.'
        : 'Có nhiều cách ngắt nhóm thanh 3. Ở cách đọc liền này, các âm trước âm cuối đọc thành thanh 2.');
    }
  }
  return result;
}
