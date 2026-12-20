import { strict as assert } from 'node:assert';
import test from 'node:test';
import { pitchHint, pitchProfile, pitchTrace } from './toneShape';

function speech(base: number, rise: number, duration = .6) {
  let phase = 0;
  const length = 16000 * duration;
  const pcm = Float32Array.from({ length }, (_, i) => {
    phase += 2 * Math.PI * base * 2 ** (rise / 12 * i / length) / 16000;
    return .25 * Math.sin(phase) + .1;
  });
  return pitchTrace(pcm, 16000);
}

test('Loại thành phần một chiều và tránh nhận giọng trầm thành đỉnh hơn 500 Hz', () => {
  assert.deepEqual(pitchTrace(new Float32Array(16000).fill(.12), 16000), []);
  const low = speech(78, 0);
  assert.ok(low.length > 20);
  assert.ok(low.every(x => Math.abs(2 ** (x / 12) - 78) < 1));
});

test('Đối chiếu đường giọng theo quãng, chịu được khác biệt về âm vực và tốc độ đọc', () => {
  const model = pitchProfile(speech(210, 6), 1)!;
  const other = pitchProfile(speech(105, 6, .9), 1)!;
  const falling = pitchProfile(speech(190, -6), 1)!;
  const even = pitchProfile(speech(150, 0), 1)!;
  assert.match(pitchHint(model, other)!, /gần mẫu/);
  assert.match(pitchHint(model, falling)!, /nâng giọng/);
  assert.match(pitchHint(falling, model)!, /hạ giọng/);
  assert.match(pitchHint(even, falling)!, /giữ giọng/);
});

test('Bỏ qua tín hiệu yếu, nhiễu và các lượt quá lệch độ dài', () => {
  const signal = speech(150, 2);
  for (const frames of [[], signal.slice(0, 8), [NaN, ...signal], signal.map((x, i) => i % 2 ? x + 7 : x)]) {
    assert.equal(pitchProfile(frames, 1), null);
  }
  assert.equal(pitchProfile(signal.slice(0, 12), 5), null);
  const clean = pitchProfile(signal, 1)!;
  assert.deepEqual(pitchProfile([signal[0] + 12, ...signal], 1), clean);
  assert.equal(pitchHint(clean, pitchProfile(speech(150, 2, 2), 1)!), null);
});
