import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { generateContextualDialogue } from './hskStudyHelpers';
import { STARTER_DECK } from './starterDeck';
import { sceneWord, sceneWords } from '../components/toys/sceneWords';
import { objects } from '../components/toys/collection';
import {
  LESSON_VOICES, cancelChineseSpeech, getIsSpeaking, guessVoiceGender, lessonRecording,
  selectBestChineseVoice, setLessonVoice, speakChineseAsync,
} from './speech';

test('each starter word, character, example and dialogue turn has both audio files', () => {
  for (const slide of STARTER_DECK) {
    const turns = generateContextualDialogue(slide).turns;
    const phrases = [slide.hanzi, ...slide.hanzi, slide.exampleHanzi, ...turns.map((turn) => turn.hanziLine)];
    for (const text of phrases) {
      for (const { id } of LESSON_VOICES) {
        const path = lessonRecording(text, id);
        assert.ok(path, `Missing ${id} audio for ${text}`);
        assert.ok(statSync('public' + path).size > 1000);
      }
    }
  }
  assert.equal(lessonRecording(' 水 '), lessonRecording('水'));
  assert.equal(lessonRecording('水是透明的。'), null);
  assert.equal(lessonRecording('constructor'), null);
});

test('Hai cảnh tương tác và chủ đề trái cây đều có âm thanh cục bộ', () => {
  const words = [
    ...Object.values(sceneWords).flat().map(key => sceneWord(key).hanzi),
    ...objects.filter(item => item.file === 'fruit').map(item => item.word),
  ];
  for (const word of new Set(words)) {
    const url = lessonRecording(word);
    assert.ok(url && statSync('public' + url).size > 1000, word);
  }
  assert.equal(lessonRecording('你好！'), '/voices/scenes/hello.mp3');
  assert.equal(lessonRecording('书', 'yunxi')?.startsWith('/voices/yunxi/'), true);
});

test('device voices are Mandarin and the female label is unambiguous', () => {
  const cantonese = { name: 'Cantonese', lang: 'zh-HK' } as SpeechSynthesisVoice;
  const mandarin = { name: 'Meijia', lang: 'zh-TW' } as SpeechSynthesisVoice;
  assert.equal(selectBestChineseVoice([cantonese]), null);
  assert.equal(selectBestChineseVoice([cantonese, mandarin]), mandarin);
  assert.equal(guessVoiceGender('Chinese Female'), 'female');
});

test('the second clip interrupts the first and retains its own rate and playing state', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, Audio: g.Audio };
  const clips: Clip[] = [];
  class Clip {
    playbackRate = 1;
    paused = false;
    onended?: () => void;
    constructor(public src: string) { clips.push(this); }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  g.window = {};
  g.Audio = Clip;
  try {
    const first = speakChineseAsync('茶');
    const lateEnd = clips[0].onended;
    setLessonVoice('yunxi');
    const next = speakChineseAsync('水', 0.7);
    await first;
    assert.ok(clips[0].paused);
    lateEnd?.();
    assert.equal(getIsSpeaking(), true);
    assert.equal(clips[1].src, lessonRecording('水', 'yunxi'));
    assert.equal(clips[1].playbackRate, 0.7);
    clips[1].onended?.();
    await next;
    assert.equal(getIsSpeaking(), false);
    let missing = false;
    await speakChineseAsync('我修改了这个例句。', 1, { onUnavailable: () => { missing = true; } });
    assert.ok(missing);
  } finally {
    cancelChineseSpeech();
    setLessonVoice('xiaoxiao');
    Object.assign(g, before);
  }
});
