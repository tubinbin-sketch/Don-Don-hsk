import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import dictionaryTracks from '../data/dictionaryAudio.json';
import readingAudio from '../data/readingAudio.json';
import { pinyinReadingKey } from './pinyinSyllables';
import { mandarinPhrases } from './mandarinPhrasing';
import { offlineRecordings } from './recordingCatalog';
import { cancelChineseSpeech, getIsSpeaking, getSlowSpeechRate, lessonRecording, setLessonVoice,
  selectBestChineseVoice, speakChineseAsync } from './speech';

test('Xử lý khoảng trắng khi đọc, giữ ngắt câu và vị trí tô sáng trong văn bản gốc', () => {
  const source = '  他 喜欢 HSK 3.0。\n  “我 也 喜欢！”   你呢？';
  const pieces = mandarinPhrases(source, 1);
  assert.deepEqual(pieces.map(p => p.text), ['他喜欢 HSK 3.0。', '“我也喜欢！”', '你呢？']);
  for (const { text, offsets } of pieces) {
    assert.equal(offsets.map(i => source[i]).join(''), text);
  }
  const long = '今天天气真好，我们一起去公园走走，'.repeat(12);
  const chunks = mandarinPhrases(long, 0.75);
  assert.ok(chunks.length > 2);
  assert.ok(chunks.every(p => p.text.endsWith('，')));
  assert.equal(chunks.map(p => p.text).join(''), long);
});

test('Không trùng đường dẫn trong gói ngoại tuyến, mã phiên bản khớp nội dung MP3', () => {
  assert.equal(lessonRecording('你好'), lessonRecording('你好！'));
  assert.equal(lessonRecording('谢谢。'), lessonRecording('谢谢'));
  assert.notEqual(lessonRecording('可以？'), lessonRecording('可以'));
  assert.equal(offlineRecordings.length, new Set(offlineRecordings).size);
  for (const [word, name] of Object.entries(dictionaryTracks)) {
    const url = lessonRecording(word);
    assert.equal(url, '/voices/scenes/' + name + '.mp3');
    assert.ok(offlineRecordings.includes(url!));
  }
  for (const path of offlineRecordings) {
    const [file, version] = path.split('?v=');
    const bytes = readFileSync('public' + file);
    assert.ok(bytes.length > 1000, path);
    if (version) assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 10), version);
  }
});

test('Khi hai giọng cùng chất lượng, chọn giọng phù hợp với giọng mẫu đã lưu', () => {
  const voices = ['Xiaoxiao Natural', 'Yunxi Natural'].map(name => ({ lang: 'zh_CN_#Hans', name } as SpeechSynthesisVoice));
  try {
    setLessonVoice('yunxi');
    assert.equal(selectBestChineseVoice(voices), voices[1]);
    setLessonVoice('xiaoxiao');
    assert.equal(selectBestChineseVoice(voices), voices[0]);
    for (const speed of [0.5, 0.75, 1, 1.25, 1.5]) assert.ok(getSlowSpeechRate(speed) < speed);
  } finally { setLessonVoice('xiaoxiao'); }
});

test('Đọc đoạn bằng nhiều bản mẫu liền nhau, dừng giữa chừng và không khởi động lại', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, Audio: g.Audio };
  const clips: Clip[] = [];
  class Clip {
    onended?: () => void;
    onplaying?: () => void;
    constructor(public src: string) { clips.push(this); }
    async play() { this.onplaying?.(); }
    pause() {}
  }
  g.window = {};
  g.Audio = Clip;
  try {
    let starts = 0;
    const marks: number[] = [];
    const run = speakChineseAsync('你好！ 谢谢。\n再见。', 0.9, {
      onStart: () => starts++, onBoundary: offset => marks.push(offset),
    });
    assert.equal(clips[0].src, lessonRecording('你好'));
    clips[0].onended?.();
    await Promise.resolve();
    assert.equal(getIsSpeaking(), true);
    assert.equal(clips[1].src, lessonRecording('谢谢'));
    const lateEnd = clips[1].onended;
    cancelChineseSpeech();
    lateEnd?.();
    await run;
    assert.equal(getIsSpeaking(), false);
    assert.equal(starts, 1);
    assert.deepEqual(marks, [4]);
    assert.equal(clips.length, 2);
  } finally { cancelChineseSpeech(); Object.assign(g, before); }
});

test('Khi máy đọc trực tuyến lỗi trước khi phát, chuyển sang giọng Phổ thông cục bộ', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, SpeechSynthesisUtterance: g.SpeechSynthesisUtterance };
  const voices = [{ name: 'Neural', lang: 'zh-CN', localService: false }, { name: 'Local', lang: 'zh-CN', localService: true }];
  const spoken: SpeechSynthesisUtterance[] = [];
  g.window = { speechSynthesis: { cancel() {}, getVoices: () => voices, speak: (u: SpeechSynthesisUtterance) => spoken.push(u) } };
  g.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
  try {
    const mark: number[] = [];
    const run = speakChineseAsync('我 要 去 学校。', 1, { onBoundary: i => mark.push(i) });
    assert.equal(spoken[0].voice, voices[0]);
    spoken[0].onerror?.({} as SpeechSynthesisErrorEvent);
    assert.equal(spoken[1].voice, voices[1]);
    assert.equal(spoken[1].text, '我要去学校。');
    spoken[1].onboundary?.({ charIndex: 3 } as SpeechSynthesisEvent);
    spoken[1].onend?.({} as SpeechSynthesisEvent);
    await run;
    assert.deepEqual(mark, [6]);
  } finally { cancelChineseSpeech(); Object.assign(g, before); }
});

test('Phát đúng cách đọc đã chọn của chữ đa âm, không cắt ghép câu', () => {
  for (const [py, name] of Object.entries(readingAudio)) {
    const numeric = name.replace(/^tone-/, '');
    assert.equal(pinyinReadingKey(numeric), py);
    const url = '/voices/scenes/' + name + '.mp3';
    assert.ok(offlineRecordings.includes(url));
  }
  for (const voice of ['xiaoxiao', 'yunxi'] as const) {
    for (const [hanzi, readings] of [
      ['区', ['qū', 'Ōu']],
      ['好', ['hǎo', 'hao4']], ['行', ['háng', 'xíng']], ['长', ['cháng', 'zhǎng']],
      ['重', ['chóng', 'zhòng']], ['得', ['dé', 'de5', 'děi']], ['还', ['hái', 'huán']],
      ['觉', ['jiào', 'jué']], ['乐', ['lè', 'yuè']], ['了', ['le', 'liǎo']],
    ] as const) {
      const urls = readings.map(py => lessonRecording(hanzi, voice, py));
      assert.ok(urls.every(Boolean), hanzi);
      assert.equal(new Set(urls).size, readings.length, hanzi);
    }
    assert.equal(lessonRecording('绿', voice, 'lu:4'), lessonRecording('绿', voice, 'lǜ'));
    assert.notEqual(lessonRecording('绿', voice, 'lv4'), lessonRecording('路', voice, 'lu4'));
    assert.equal(lessonRecording('银行', voice, 'háng'), lessonRecording('银行', voice));
    assert.equal(lessonRecording('你忙吗？', voice, 'ma5'), lessonRecording('你忙吗？', voice));
  }
});
