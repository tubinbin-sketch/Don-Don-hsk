// Pitch in semitones for up to four seconds of speech. Discard unvoiced frames.
export function pitchTrace(samples: Float32Array, rate: number): number[] {
  if (rate < 4000 || !Number.isFinite(rate)) return [];
  const stride = Math.max(1, Math.round(rate / 12000));
  const hz = rate / stride;
  const size = Math.floor(hz * .04);
  const limit = Math.floor(hz / 70);
  const frame = new Float32Array(size + limit);
  const result: number[] = [];
  for (let offset = 0; offset + frame.length * stride < Math.min(rate * 4, samples.length); offset += Math.round(rate * .016)) {
    let mean = 0;
    for (let j = 0; j < frame.length; j++) {
      frame[j] = samples[offset + j * stride];
      mean += frame[j];
    }
    mean /= frame.length;
    let energy = 0;
    for (let j = 0; j < frame.length; j++) {
      frame[j] -= mean;
      energy += frame[j] ** 2;
    }
    if (energy / frame.length < .00003) continue;
    // Require a local maximum. On low voices the correlation can still be
    // falling from lag zero at the first candidate, giving a false ~510 Hz.
    let prev = NaN, before = NaN;
    for (let lag = Math.ceil(hz / 510) - 1; lag <= limit; lag++) {
      let cross = 0, scale = 0;
      for (let i = 0; i < size; i++) {
        const x = frame[i], y = frame[i + lag];
        cross += x * y;
        scale += x * x + y * y;
      }
      const corr = 2 * cross / scale;
      if (corr < prev && prev >= before && prev > .74) {
        result.push(12 * Math.log2(hz / (lag - 1)));
        break;
      }
      before = prev;
      prev = corr;
    }
  }
  return result;
}

function median(values: number[]) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

export const toneShape = [
  [], [0, 0, 0, 0, 0], [0, -.5, 1, 3, 5], [0, -2, -3, -1, 2], [0, -1, -3, -5, -7], [],
];
export const toneAdvice = ['', 'Giữ giọng cao và ngang.', 'Bắt đầu vừa, nâng dần giọng ở cuối.',
  'Đọc riêng âm này, hạ giọng xuống thấp rồi nâng lên.', 'Bắt đầu cao rồi hạ dứt khoát.', 'Đọc nhẹ, ngắn và tự nhiên.'];

export function gradeContour(trace: number[], tone: number) {
  const target = toneShape[tone];
  if (!target?.length || trace.length < 9) return null;
  const center = median(trace);
  const clear = trace.filter(x => Math.abs(x - center) <= 9);
  if (clear.length < Math.max(9, trace.length * .7)) return null;
  const points = target.map((_, i) => median(clear.slice(Math.floor(i * clear.length / 5), Math.floor((i + 1) * clear.length / 5))));
  const relative = points.map(p => p - points[0]);
  const deviation = relative.slice(1).reduce((sum, p, i) => sum + Math.abs(p - target[i + 1]), 0) / 4;
  return { points: relative, score: Math.max(0, Math.round(100 - 17 * deviation)) };
}

// Compare changes within the same voice. Absolute pitch differs between speakers.
export function contourFeedback(tone: number, points: number[]) {
  if (points.length !== 5 || !points.every(Number.isFinite)) return '';
  const end = points[4], middle = Math.min(...points.slice(1, 4));
  if (tone === 1 && Math.max(...points) - Math.min(...points) > 2) {
    return 'Giọng còn dao động. Giữ đều từ đầu đến cuối âm.';
  }
  if (tone === 2 && end < 3) return end < 0 ? 'Bạn đang hạ giọng. Thử nâng giọng ở nửa sau âm.' : 'Cuối âm còn ngang. Nâng giọng cao hơn một chút.';
  if (tone === 3) {
    if (middle > -1.5) return 'Phần giữa chưa xuống thấp. Thử hạ giọng trước khi nâng lên.';
    if (end - middle < 2) return 'Bạn đã hạ giọng. Khi đọc riêng, thử nâng lên rõ hơn ở cuối.';
  }
  if (tone === 4 && end > -4) return 'Bắt đầu cao hơn rồi hạ nhanh và dứt khoát ở cuối âm.';
  return toneAdvice[tone] || '';
}

/** A short phrase, aligned by proportion of voiced frames, not word boundaries. */
export type PitchProfile = { points: number[]; frames: number };

export function pitchProfile(trace: number[], syllables: number): PitchProfile | null {
  if (!Number.isInteger(syllables) || syllables < 1 || syllables > 8 || !trace.every(Number.isFinite)) return null;
  // Reject sustained octave errors or a fragment of a longer utterance.
  const minimum = Math.max(10, 5 * syllables);
  if (trace.length < minimum) return null;
  const center = median(trace);
  const clear = trace.filter(x => Math.abs(x - center) < 10);
  if (clear.length < Math.max(minimum, trace.length * .75)) return null;
  const jumps = clear.filter((x, i) => i && Math.abs(x - clear[i - 1]) > 4);
  if (jumps.length > clear.length * .2) return null;

  // Smooth local variations and remove the speaker's natural register.
  const radius = Math.max(1, Math.floor(clear.length / 24));
  const contour = Array.from({ length: 13 }, (_, i) => {
    const position = Math.max(radius, Math.min(clear.length - 1 - radius, Math.round((clear.length - 1) * i / 12)));
    return median(clear.slice(position - radius, position + radius + 1));
  });
  const baseline = median(contour);
  return { points: contour.map(x => x - baseline), frames: clear.length };
}

/** Compare short changes rather than absolute hertz, never infer a syllable or a grade. */
export function pitchHint(model: PitchProfile, attempt: PitchProfile): string | null {
  const ratio = attempt.frames / model.frames;
  if (ratio < .45 || ratio > 2.4) return null;
  const sections = ['đầu', 'giữa', 'cuối'];
  const changes = (profile: PitchProfile, i: number) => profile.points[i * 4 + 4] - profile.points[i * 4];
  const [largest] = sections.map((name, i) => {
    const expected = changes(model, i);
    const difference = changes(attempt, i) - expected;
    return { name, expected, difference };
  }).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  const { name, expected, difference } = largest;
  if (Math.abs(difference) < 2) return 'Độ lên xuống khá gần mẫu. Nghe lại hai bản để đối chiếu từng âm.';
  const action = Math.abs(expected) < 1.5 ? 'giữ giọng đều hơn'
    : expected > 0 ? (difference < 0 ? 'nâng giọng rõ hơn' : 'nâng giọng nhẹ hơn')
    : (difference > 0 ? 'hạ giọng rõ hơn' : 'hạ giọng nhẹ hơn');
  return 'Ở đoạn ' + name + ', thử ' + action + ' rồi nghe lại.';
}
