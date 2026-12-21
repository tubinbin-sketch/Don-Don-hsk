import { alignPinyinToChars, getPinyinTone } from '../../utils/pinyinSyllables';
import { analyzeConnectedTones } from '../../utils/toneSandhi';

// These are reading targets, never a classification of the learner's audio.
export function toneTargets(hanzi: string, pinyin: string) {
  const chars = hanzi.match(/\p{Script=Han}/gu) ?? [];
  const aligned = alignPinyinToChars(pinyin, chars.length);
  // Completely unmarked custom text is ambiguous. Don't call every syllable light.
  if (!aligned?.length || aligned.every(s => getPinyinTone(s) === 5 && !s.endsWith('5'))) return [];
  const { citation, spoken, connected } = analyzeConnectedTones(hanzi, aligned);
  return spoken.map((reading, i) => {
    const tone = getPinyinTone(reading);
    const next = connected[i] ? spoken[i + 1] : undefined;
    const lowThird = tone === 3 && next && [1, 2, 4].includes(getPinyinTone(next));
    const cue = tone === 1 ? 'Giữ cao và ngang đến hết âm.'
      : tone === 2 ? 'Bắt đầu ở tầm giữa, nâng dần giọng ở nửa sau.'
      : tone === 4 ? 'Bắt đầu cao, hạ nhanh và dứt khoát.'
      : tone === 5 ? 'Đọc nhẹ và ngắn, không nhấn vào âm này.'
      : lowThird ? 'Hạ thấp rồi nối sang “' + next + '”, không cần nâng lên.'
      : 'Hạ xuống thấp. Khi đọc riêng hoặc trước chỗ ngắt, nâng nhẹ ở cuối.';
    return {
      citation: citation[i], reading, cue, listenOnly: getPinyinTone(citation[i]) === 5,
      label: tone === 5 ? 'Thanh nhẹ' : lowThird ? 'Nửa thanh 3' : 'Thanh ' + tone,
    };
  });
}
