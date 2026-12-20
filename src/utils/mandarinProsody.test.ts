import assert from 'node:assert/strict';
import test from 'node:test';
import { mandarinPhrases } from './mandarinPhrasing';
import { contextualPlaybackText, getContextualPinyin } from './polyphonicTts';
import { cancelChineseSpeech, getIsSpeaking, setPreferredChineseVoice, speakChineseAsync } from './speech';
import { analyzeConnectedTones } from './toneSandhi';

test('Khoảng cách dàn trang giữ nguyên cách đọc chữ đa âm, biến điệu và vị trí tô sáng', () => {
  const input = ' 我 在 银\u00a0行 听 音\u200b乐 。\n 你\u202f好！';
  const parts = mandarinPhrases(input, 1);
  assert.deepEqual(parts.map(p => p.text), ['我在银行听音乐。', '你好！']);
  for (const p of parts) assert.equal(p.offsets.map(i => input[i]).join(''), p.text);
  assert.equal(getContextualPinyin(input), 'wǒ zài yín háng tīng yīn yuè. nǐ hǎo!');
  assert.equal(getContextualPinyin('银，行。音\n乐'), 'yín, xíng. yīn lè');
  assert.deepEqual(analyzeConnectedTones('你\u202f好', ['nǐ', 'hǎo']).spoken, ['ní', 'hǎo']);
  assert.equal(contextualPlaybackText('行', '我在银 行工作。'), '我在银 行工作。');
  assert.equal(contextualPlaybackText('你', '你好！'), '你好！');
  assert.equal(contextualPlaybackText('你', '你，去吗？'), '你');
});

test('Đọc chậm không ngắt giữa giờ, số tiền hoặc từ ghép trong câu dài', () => {
  for (const amount of ['8:30', '８：３０', '12,000', 'HSK 3.0']) {
    const line = '他每天都对我们说请同学们明天下午' + amount + '到教学楼集合然后我们一起做作业。';
    const chunks = mandarinPhrases(line, 0.5);
    assert.ok(chunks.some(c => c.text.includes(amount)), amount);
  }
  const long = '我' + '银行'.repeat(60) + '。';
  const paragraphs = mandarinPhrases(long, 0.5);
  assert.ok(paragraphs.length > 1);
  assert.ok(paragraphs.every(p => !p.text.endsWith('银') && !p.text.startsWith('行')));
  assert.equal(paragraphs.map(p => p.text).join(''), long);
  assert.deepEqual(mandarinPhrases('你好.谢谢。', 1).map(p => p.text), ['你好.', '谢谢。']);
});

test('Phát riêng từ nếu cách đọc nối âm giống hệt khi đứng trong câu', () => {
  assert.equal(contextualPlaybackText('你好', '你好，我是小明。'), '你好');
  assert.equal(contextualPlaybackText('水果', '我喜欢买水果。'), '水果');
  assert.equal(contextualPlaybackText('水', '我喜欢买水果。'), '我喜欢买水果。');
  assert.equal(contextualPlaybackText('水果', '我喜欢买水果。', 'shuí guǒ'), '水果');
  assert.equal(getContextualPinyin('我在8:30到。价格12,000.50元。'), 'wǒ zài 8:30 dào. jià gé 12,000.50 yuán.');
});

const local = { name: 'Local Mandarin', lang: 'zh-CN', localService: true } as SpeechSynthesisVoice;
const remote = { name: 'Network Neural', lang: 'zh-CN', localService: false } as SpeechSynthesisVoice;
function mockPlayback(t: test.TestContext) {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, SpeechSynthesisUtterance: g.SpeechSynthesisUtterance, Audio: g.Audio };
  const spoken: SpeechSynthesisUtterance[] = [];
  const clips: Clip[] = [];
  class Clip {
    constructor(public src: string) { clips.push(this); }
    async play() {}
    pause() {}
    onplaying?: () => void;
    onerror?: () => void;
  }
  const synth = Object.assign(new EventTarget(), {
    cancel() {},
    getVoices: () => [remote, local],
    speak: (u: SpeechSynthesisUtterance) => spoken.push(u),
  });
  g.window = { speechSynthesis: synth };
  g.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
  g.Audio = Clip;
  t.after(() => {
    cancelChineseSpeech();
    setPreferredChineseVoice(null);
    Object.assign(g, before);
  });
  return { synth, clips, spoken };
}

test('Khi bản thu và giọng mạng đều chưa phát được, dùng giọng Phổ thông cục bộ', async t => {
  const { clips, spoken } = mockPlayback(t);
  let missing = 0;
  const run = speakChineseAsync('茶', .6, { onUnavailable: () => missing++ });
  clips[0].onerror?.();
  assert.equal(spoken[0].voice, remote);
  spoken[0].onerror?.({} as SpeechSynthesisErrorEvent);
  assert.equal(spoken[1]?.voice, local);
  assert.equal(spoken[1].rate, .6);
  spoken[1].onend?.({} as SpeechSynthesisEvent);
  await run;
  assert.equal(missing, 0);
});

test('Không lặp lại phần đã nghe nếu giọng máy hay bản thu gặp lỗi giữa câu', async t => {
  const { clips, spoken } = mockPlayback(t);
  let missing = 0, starts = 0;
  const opts = { onStart: () => starts++, onUnavailable: () => missing++ };
  setPreferredChineseVoice(remote.name);
  const first = speakChineseAsync('茶', .75, opts);
  spoken[0].onstart?.({} as SpeechSynthesisEvent);
  spoken[0].onerror?.({} as SpeechSynthesisErrorEvent);
  assert.equal(clips.length, 0);
  await first;
  setPreferredChineseVoice(null);
  const second = speakChineseAsync('茶', .75, opts);
  clips[0].onplaying?.();
  clips[0].onerror?.();
  assert.equal(spoken.length, 1);
  await second;
  assert.equal(starts, 2);
  assert.equal(missing, 2);
  assert.equal(getIsSpeaking(), false);
});

test('Khi máy chỉ tải tiếng Anh trước, chờ giọng Trung và bỏ qua yêu cầu đã hủy', async t => {
  const { synth, spoken } = mockPlayback(t);
  synth.getVoices = () => [{ ...local, lang: 'en-US' }];
  const first = speakChineseAsync('再试一遍读这句话。');
  const second = speakChineseAsync('今天也是学习的好日子。');
  synth.getVoices = () => [local];
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, '今天也是学习的好日子。');
  spoken[0].onend?.({} as SpeechSynthesisEvent);
  await Promise.all([first, second]);
});

test('Cả lượt thoại có bản thu vẫn được nối âm đúng khi chọn giọng trên thiết bị', async t => {
  const { spoken, clips } = mockPlayback(t);
  setPreferredChineseVoice(local.name);
  const text = '太 棒 了！那我们 明天早上七点 在 车站门口见。';
  const offsets: number[] = [];
  const run = speakChineseAsync(text, 1, { onBoundary: i => offsets.push(i) });
  assert.equal(spoken[0].text, text.replaceAll(' ', ''));
  spoken[0].onboundary?.({ charIndex: 2 } as SpeechSynthesisEvent);
  spoken[0].onend?.({} as SpeechSynthesisEvent);
  await run;
  assert.equal(clips.length, 0);
  assert.deepEqual(offsets, [text.indexOf('了')]);
});
