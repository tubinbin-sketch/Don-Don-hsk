import { buildRound, connectedTones, pairedTones, singleTones, type ToneWord } from './toneDrill';
import { shuffle } from '../../utils/pictureQuiz';
import type { SoundKey } from '../../utils/soundReview';

export type ModelSound = Pick<ToneWord, 'hanzi' | 'reading' | 'meaning'>;
type Pair = { contrast: string; tip: string; models: [ModelSound, ModelSound] };

function pair(contrast: string, tip: string, a: string[], b: string[]): Pair {
  const model = ([hanzi, reading, meaning]: string[]) => ({ hanzi, reading, meaning });
  return { contrast, tip, models: [model(a), model(b)] };
}

const zh = 'Với zh, nâng đầu lưỡi về phía sau lợi trên. Với z, đưa lưỡi về trước, sát mặt sau răng trên. Cả hai đều ít bật hơi.';
const ch = 'Cả hai âm đều bật hơi. Với ch, nâng đầu lưỡi ra sau lợi trên. Với c, đưa đầu lưỡi về trước, gần răng trên.';
const sh = 'Với sh, nâng đầu lưỡi về phía sau lợi trên. Với s, hạ đầu lưỡi sát răng dưới, để hơi đi qua khe hẹp phía trước.';
const nl = 'Cả hai đều chạm lợi trên. Với n, hơi thoát qua mũi. Với l, hơi thoát hai bên lưỡi. Chạm nhẹ cánh mũi để cảm nhận sự khác biệt.';
const finals = 'Kết thúc an bằng đầu lưỡi chạm lợi trên. Với ang, giữ đầu lưỡi thấp và nâng gốc lưỡi chạm ngạc mềm. Không bật thêm âm g.';

// Hold the tone fixed so the learner can listen for the consonant or final.
export const soundPairs: Pair[] = [
  pair('zh / z', zh, ['站', 'zhàn', 'nhà ga'], ['赞', 'zàn', 'khen']),
  pair('zh / z', zh, ['张', 'zhāng', 'tờ, tấm'], ['脏', 'zāng', 'bẩn']),
  pair('ch / c', ch, ['出', 'chū', 'ra'], ['粗', 'cū', 'thô']),
  pair('ch / c', ch, ['叉', 'chā', 'cái nĩa'], ['擦', 'cā', 'lau']),
  pair('sh / s', sh, ['山', 'shān', 'núi'], ['三', 'sān', 'ba']),
  pair('sh / s', sh, ['是', 'shì', 'là'], ['四', 'sì', 'bốn']),
  pair('n / l', nl, ['南', 'nán', 'phía nam'], ['蓝', 'lán', 'xanh lam']),
  pair('n / l', nl, ['女', 'nǚ', 'nữ'], ['旅', 'lǚ', 'chuyến đi']),
  pair('an / ang', finals, ['班', 'bān', 'lớp'], ['帮', 'bāng', 'giúp']),
  pair('an / ang', finals, ['饭', 'fàn', 'cơm'], ['放', 'fàng', 'đặt xuống']),
];

export const contrasts = [...new Set(soundPairs.map(row => row.contrast))];
export const toneModels = [...singleTones, ...pairedTones, ...connectedTones];
const pairsByWord = new Map(soundPairs.flatMap(row => row.models.map(model => [model.hanzi, row] as const)));
const tonesByWord = new Map(toneModels.map(model => [model.hanzi, model]));

// Restoring a saved lesson must not build and reshuffle the quiz on the dashboard.
export function isKnownSound(key: SoundKey) {
  return key.kind === 'pair' ? pairsByWord.has(key.word) : key.kind === 'tone' && tonesByWord.has(key.word);
}
export type SoundPrompt = {
  key: SoundKey; label: string; target: ModelSound; tip: string;
  options: string[]; answer: string; models: ModelSound[];
};

export function toneLabel(pattern: string) {
  return 'Thanh ' + pattern.split('-').map(t => t === '5' ? 'nhẹ' : t).join(' + ');
}

export function modelForSound(key: SoundKey): ModelSound | undefined {
  return key.kind === 'pair' ? pairsByWord.get(key.word)?.models.find(model => model.hanzi === key.word) : tonesByWord.get(key.word);
}

export function soundPrompt(key: SoundKey): SoundPrompt | null {
  if (key.kind === 'pair') {
    const pair = pairsByWord.get(key.word);
    const target = modelForSound(key);
    if (!pair || !target) return null;
    return { key, label: pair.contrast, target, tip: pair.tip, options: pair.models.map(m => m.reading),
      answer: target.reading, models: pair.models };
  }
  const target = tonesByWord.get(key.word);
  if (!target) return null;
  const { answer, options } = buildRound([target])[0];
  const label = target.citation ? 'Đọc liền' : 'Thanh điệu';
  return { key, target, label, tip: target.tip, options: options.map(toneLabel), answer: toneLabel(answer), models: [target] };
}

export function pairRound(contrast: string): SoundKey[] {
  const rows = soundPairs.filter(row => row.contrast === contrast);
  return shuffle(rows.flatMap(row => row.models.map(m => ({ kind: 'pair' as const, word: m.hanzi }))));
}
