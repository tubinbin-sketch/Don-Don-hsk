import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzePolyphonicWord, contextualPlaybackText, getContextualPinyin, speakWordWithContext } from './polyphonicTts';
import {
  cancelChineseSpeech, evaluateChinesePronunciation, getIsSpeaking, listChineseVoices, practiceChinesePronunciationWithMic,
  selectBestChineseVoice, setPreferredChineseVoice, speakChineseAsync,
} from './speech';

test('Cùng một chữ có thể đọc khác nhau trong một câu, dấu câu tách hai cụm từ', () => {
  const { matchedChars } = analyzePolyphonicWord('银行和旅行，睡觉和觉得');
  assert.deepEqual(matchedChars.map(x => x.activeReading), ['háng', 'xíng', 'jiào', 'jué', 'de']);
  assert.equal(getContextualPinyin('还，书'), 'hái, shū');
  assert.equal(getContextualPinyin('我得走了。'), 'wǒ děi zǒu le.');
  assert.equal(getContextualPinyin('把书还给我。'), 'bǎ shū huán gěi wǒ.');
  assert.equal(getContextualPinyin('我还给你买了'), 'wǒ hái gěi nǐ mǎi le');
  assert.equal(getContextualPinyin('穿着衣服'), 'chuān zhe yī fu');
  assert.equal(contextualPlaybackText('明', '他很聪明'), '他很聪明');
  assert.equal(contextualPlaybackText('行', '银行和旅行', 'xíng'), '行');
  assert.equal(contextualPlaybackText('行', '银行和旅行', 'háng'), '银行和旅行');
  assert.equal(contextualPlaybackText('你', '你好', 'ní'), '你好');
  assert.equal(contextualPlaybackText('去', '下雨天'), '去');
});

const voice = (name: string, lang: string) => ({ name, lang, localService: true } as SpeechSynthesisVoice);
const mainland = voice('Premium Mandarin', 'cmn_Hans_CN');
const taiwan = voice('Google 國語', 'zh-TW');

test('Ưu tiên tiếng Phổ thông đại lục, tôn trọng lựa chọn thủ công và lọc giọng địa phương', () => {
  assert.equal(selectBestChineseVoice([taiwan, voice('Chinese', 'zh-CN'), mainland]), mainland);
  assert.equal(selectBestChineseVoice([voice('Sin-Ji', 'zh'), voice('Natural', 'zh-yue'),
    voice('广东话', 'zh-CN'), voice('Natural', 'zh-Hant-HK'), voice('English', 'en-US')]), null);
  try {
    setPreferredChineseVoice(taiwan.name);
    assert.equal(selectBestChineseVoice([mainland, taiwan]), taiwan);
  } finally { setPreferredChineseVoice(null); }
});

test('Chờ tải giọng, hủy lượt cũ, giữ tốc độ và dùng bản đọc khi giọng máy lỗi', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, Audio: g.Audio, SpeechSynthesisUtterance: g.SpeechSynthesisUtterance };
  const spoken: SpeechSynthesisUtterance[] = [];
  const clips: Recording[] = [];
  class Recording {
    duration = 2;
    onplaying?: () => void;
    onended?: () => void;
    playbackRate = 1;
    preservesPitch = false;
    constructor(public src: string) { clips.push(this); }
    async play() { this.onplaying?.(); }
    pause() {}
  }
  const synth = Object.assign(new EventTarget(), {
    cancel() {},
    getVoices: (): SpeechSynthesisVoice[] => [],
    speak: (utterance: SpeechSynthesisUtterance) => spoken.push(utterance),
  });
  g.window = { speechSynthesis: synth };
  g.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
  g.Audio = Recording;
  try {
    const first = speakChineseAsync('银行和旅行');
    const second = speakChineseAsync('明早要去旅行。', 0.75);
    await first;
    assert.equal(spoken.length, 0);
    synth.getVoices = () => [mainland, taiwan];
    synth.dispatchEvent(new Event('voiceschanged'));
    synth.dispatchEvent(new Event('voiceschanged'));
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].text, '明早要去旅行。');
    assert.equal(spoken[0].voice, mainland);
    assert.equal(spoken[0].lang, 'cmn-Hans-CN');
    assert.equal(spoken[0].rate, 0.75);
    spoken[0].onend?.({} as SpeechSynthesisEvent);
    await second;
    setPreferredChineseVoice(taiwan.name);
    let ms: number | undefined;
    const fallback = speakChineseAsync('茶', 0.5, { onStart: duration => { ms = duration; } });
    assert.equal(spoken[1].voice, taiwan);
    spoken[1].onerror?.({} as SpeechSynthesisErrorEvent);
    assert.equal(ms, 4000);
    assert.ok(clips[0].preservesPitch);
    clips[0].onended?.();
    await fallback;
    setPreferredChineseVoice(null);
    synth.getVoices = () => { throw new Error('unavailable'); };
    assert.deepEqual(listChineseVoices(), []);
    let unavailable = 0;
    await speakChineseAsync('再试一遍读这句话。', 1, { onUnavailable: () => unavailable++ });
    assert.equal(unavailable, 1);
    assert.equal(spoken.length, 2, 'Không dùng giọng mặc định khi chưa xác nhận được ngôn ngữ');
    speakWordWithContext('茶', '请喝茶。');
    assert.equal(clips.length, 2);
    assert.equal(getIsSpeaking(), true);
    clips[1].onended?.();
    assert.equal(getIsSpeaking(), false);
  } finally {
    cancelChineseSpeech();
    setPreferredChineseVoice(null);
    Object.assign(g, before);
  }
});

test('Luyện đọc liên tục giữ kết quả sau khoảng lặng, không nhân đôi chữ hoặc chấm hai lần', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = g.window;
  let instance: Recognition;
  class Recognition {
    continuous = false;
    starts = 0;
    onresult?: (event: unknown) => void;
    onend?: () => void;
    start() { instance = this; this.starts++; }
    stop() { this.onend?.(); }
    say(transcript: string) {
      this.onresult?.({ results: [Object.assign([{ transcript }], { isFinal: true })] });
    }
  }
  const seen: string[] = [];
  const scores: number[] = [];
  g.window = { SpeechRecognition: Recognition, setTimeout, clearTimeout };
  try {
    const stop = practiceChinesePronunciationWithMic({
      targetHanzi: '你好', continuousUntilStop: true,
      onInterimTranscript: text => seen.push(text), onResult: r => scores.push(r.score),
    });
    assert.ok(instance!.continuous);
    instance!.say('你');
    instance!.onend?.();
    assert.equal(instance!.starts, 2);
    instance!.say('好');
    assert.equal(scores.length, 0);
    stop();
    stop();
    assert.deepEqual(seen, ['你', '你好']);
    assert.deepEqual(scores, [evaluateChinesePronunciation('你好', '你好').score]);
  } finally { g.window = before; }
});

test('Đọc ngược hoặc bỏ chữ lặp không được chấm đúng cả câu', () => {
  assert.notEqual(evaluateChinesePronunciation('好你', '你好').tier, 'excellent');
  const repeated = evaluateChinesePronunciation('看！', '看看！');
  assert.deepEqual(repeated.charMatches.map(ch => ch.isMatched), [true, false, true]);
  assert.notEqual(evaluateChinesePronunciation('lu', '绿', 'lǜ').tier, 'excellent');
  assert.equal(evaluateChinesePronunciation('lv', '绿', 'lǜ').tier, 'excellent');
  assert.equal(evaluateChinesePronunciation('你好', '你好！').tier, 'excellent');
});
