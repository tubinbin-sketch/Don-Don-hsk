// Estimate the relative pitch of one sustained syllable. Unvoiced frames are discarded.
export function pitchTrace(samples: Float32Array, rate: number): number[] {
  if (rate < 4000 || !Number.isFinite(rate)) return [];
  const stride = Math.max(1, Math.round(rate / 12000));
  const hz = rate / stride;
  const size = Math.floor(hz * .04);
  const limit = Math.floor(hz / 70);
  const frame = new Float32Array(size + limit);
  const result: number[] = [];
  for (let offset = 0; offset + frame.length * stride < Math.min(rate * 4, samples.length); offset += Math.round(rate * .016)) {
    let energy = 0;
    for (let j = 0; j < frame.length; j++) {
      frame[j] = samples[offset + j * stride];
      energy += frame[j] ** 2;
    }
    if (energy / frame.length < .00003) continue;
    let prev = 0;
    for (let lag = Math.floor(hz / 510); lag <= limit; lag++) {
      let cross = 0, scale = 0;
      for (let i = 0; i < size; i++) {
        const x = frame[i], y = frame[i + lag];
        cross += x * y;
        scale += x * x + y * y;
      }
      const corr = 2 * cross / scale;
      if (corr < prev && prev > .74) {
        result.push(12 * Math.log2(hz / (lag - 1)));
        break;
      }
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
