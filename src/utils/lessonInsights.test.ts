import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VOCAB_SLIDES, VocabSlide } from '../data/chineseData';
import {
  alignHanVietToChars,
  alignPinyinToChars,
  changeSyllableTone,
  compactChineseSentence,
  getCharacterInsight,
  getPinyinTone,
  getWordInsight,
  inferStructureFromRadical,
  parseGrammarFormula,
  parseRadicalLabel,
  splitPinyinSyllables,
} from './lessonInsights';
import { checkStroke, resampleStroke } from './strokeMatcher';
import {
  isWordWritingPracticed,
  loadWritingProgress,
  nextUnpracticedIndex,
  recordCharWritingPractice,
} from './storageService';

test('writing resumes at the next missing character, even when starting at the end', () => {
  const saved = { bestAccuracy: 91, mode: 'trace' as const, practicedAt: 10 };
  assert.equal(nextUnpracticedIndex(['温', '暖'], 1, { chars: { 暖: saved } }), 0);
  assert.equal(nextUnpracticedIndex(['温', '暖'], 0, { chars: { 暖: saved, 温: saved } }), null);
  assert.equal(nextUnpracticedIndex(['火', '车', '站'], 0, { chars: { 车: saved } }), 2);
  assert.equal(nextUnpracticedIndex(['妈', '妈'], 0), null);
  assert.equal(nextUnpracticedIndex(['家'], 0), null);
});

test('pinyin: tones and syllable splitting', () => {
  assert.equal(getPinyinTone('wēn'), 1);
  assert.equal(getPinyinTone('nuǎn'), 3);
  assert.equal(getPinyinTone('men'), 5);
  assert.equal(getPinyinTone('lǜ'), 4);
  assert.deepEqual(splitPinyinSyllables('wēn nuǎn'), ['wēn', 'nuǎn']);
  assert.deepEqual(splitPinyinSyllables('wēnnuǎn'), ['wēn', 'nuǎn']);
  assert.deepEqual(splitPinyinSyllables('xǐyījī'), ['xǐ', 'yī', 'jī']);
  assert.deepEqual(splitPinyinSyllables('shàngchūzhōng'), ['shàng', 'chū', 'zhōng']);
  assert.deepEqual(alignPinyinToChars('kā fēi', 2), ['kā', 'fēi']);
  assert.equal(alignPinyinToChars('kāfēi', 3), null);
  assert.deepEqual(alignHanVietToChars('ôn noãn', 2), ['ôn', 'noãn']);
});

test('numbered pinyin keeps a tone per syllable, including joined input', () => {
  assert.deepEqual(alignPinyinToChars('Ni3hao3!', 2), ['Nǐ', 'hǎo']);
  assert.deepEqual(splitPinyinSyllables('shui3, liu2 kou3 xue2'), ['shuǐ', 'liú', 'kǒu', 'xué']);
  assert.deepEqual(splitPinyinSyllables('lü4 lv4 lu:4'), ['lǜ', 'lǜ', 'lǜ']);
  assert.deepEqual(splitPinyinSyllables('ma1ma2ma3ma4ma5').map(getPinyinTone), [1, 2, 3, 4, 5]);
  assert.deepEqual(splitPinyinSyllables('HSK3 2025 ni 3 hao12 shuǐ'), ['HSK', 'ni', 'hao', 'shuǐ']);
});

test('changing tone preserves vowel quality and letter case', () => {
  assert.equal(changeSyllableTone('Yī', 4), 'Yì');
  assert.equal(changeSyllableTone('QǏNG', 2), 'QÍNG');
  assert.equal(changeSyllableTone('Lǚ', 4), 'Lǜ');
  assert.equal(changeSyllableTone('lǜ', 5), 'lü');
  assert.equal(changeSyllableTone('ni3', 2), 'ní');
  assert.equal(changeSyllableTone('ge5', 4), 'gè');
  assert.equal(changeSyllableTone('', 3), '');
});

test('radical label and structure inference', () => {
  assert.deepEqual(parseRadicalLabel('氵 (Thủy - Nước)'), { glyph: '氵', name: 'Thủy - Nước' });
  assert.equal(inferStructureFromRadical('河', '氵'), 'left-right');
  assert.equal(inferStructureFromRadical('草', '艹'), 'top-bottom');
  assert.equal(inferStructureFromRadical('国', '囗'), 'full-enclosure');
  assert.equal(inferStructureFromRadical('这', '辶'), 'half-enclosure');
  assert.equal(inferStructureFromRadical('山', '山'), 'single');
  assert.equal(inferStructureFromRadical('x', ''), null);
});

test('every character of the default deck has a curated breakdown', () => {
  for (const slide of INITIAL_VOCAB_SLIDES) {
    for (const ch of slide.characters) {
      const info = getCharacterInsight(ch);
      assert.ok(info.curated, `missing curated char ${ch.char} (${slide.hanzi})`);
      assert.ok(info.meaning && info.structure && info.components.length > 0, ch.char);
    }
  }
});

test('every word of the default deck has grammar, 2 examples and typed collocations', () => {
  for (const slide of INITIAL_VOCAB_SLIDES) {
    const w = getWordInsight(slide);
    assert.ok(w.curated, slide.hanzi);
    assert.ok(w.formulas.length > 0 && w.formulas.every((f) => f.length > 0), `formula ${slide.hanzi}`);
    assert.equal(w.examples.length, 2, `examples ${slide.hanzi}`);
    assert.ok(w.examples.every((e) => !/[一-鿿]\s+[一-鿿]/.test(e.hanzi)), `compact ${slide.hanzi}`);
    assert.ok(w.mistakes.length > 0, `mistake ${slide.hanzi}`);
    assert.ok(w.collocations.length >= 3 && w.collocations.every((c) => c.type), `colloc ${slide.hanzi}`);
  }
});

test('custom words fall back without invented collocations', () => {
  const slide: VocabSlide = {
    ...INITIAL_VOCAB_SLIDES[0],
    id: 'x',
    hanzi: '漂亮',
    pinyin: 'piàoliang',
    partOfSpeech: 'TÍNH TỪ',
    exampleHanzi: '她 很 漂亮。',
    examplePinyin: 'Tā hěn piàoliang.',
    exampleMeaning: 'Cô ấy rất đẹp.',
  };
  const w = getWordInsight(slide);
  assert.equal(w.curated, false);
  assert.deepEqual(w.collocations, []);
  assert.equal(w.examples[0].hanzi, '她很漂亮。');
  assert.equal(w.mistakes[0].right, '他很漂亮。');
});

test('grammar formula parsing and sentence compaction', () => {
  assert.deepEqual(parseGrammarFormula('A + B  |  C + D'), [['A', 'B'], ['C', 'D']]);
  assert.deepEqual(parseGrammarFormula('把 + A + 换成 + B  /  换 + Danh từ (钱 / 衣服)'), [
    ['把', 'A', '换成', 'B'],
    ['换', 'Danh từ (钱 / 衣服)'],
  ]);
  assert.equal(compactChineseSentence('我想 换 200 人民币。'), '我想换 200 人民币。');
});

test('stroke checker: correct, reversed, wrong order, mismatch', () => {
  const horizontal = [[20, 30], [80, 30]];
  const vertical = [[50, 10], [50, 90]];
  const dot = [[70, 70], [72, 73]];
  const targets = [horizontal, vertical, dot];

  assert.equal(resampleStroke(horizontal, 5).length, 5);
  assert.equal(checkStroke([[22, 31], [50, 30], [79, 29]], targets, 0).status, 'correct');
  assert.equal(checkStroke([[80, 30], [20, 30]], targets, 0).status, 'reversed');
  const wrong = checkStroke([[50, 12], [50, 88]], targets, 0);
  assert.equal(wrong.status, 'wrong-order');
  assert.equal(wrong.matchedIndex, 1);
  assert.equal(checkStroke([[10, 90], [30, 60]], targets, 0).status, 'mismatch');
  assert.equal(checkStroke([[10, 10], [11, 10]], targets, 0).status, 'too-short');
  assert.equal(checkStroke([[69, 69], [73, 74]], targets, 2).status, 'correct');
  // No reference data: accept a deliberate stroke
  assert.equal(checkStroke([[10, 10], [40, 40]], [], 0).status, 'correct');
});

test('writing progress: word is practiced once every character is written', () => {
  const g = globalThis as unknown as { window?: unknown; localStorage?: Storage };
  const prevWindow = g.window;
  const prevStorage = g.localStorage;
  const mem = new Map<string, string>();
  g.localStorage = {
    getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  } as Storage;
  g.window = { dispatchEvent: () => true } as unknown as Window;
  const prevCustomEvent = (globalThis as { CustomEvent?: unknown }).CustomEvent;
  if (!prevCustomEvent) {
    (globalThis as { CustomEvent?: unknown }).CustomEvent = class {
      constructor(public type: string) {}
    };
  }
  try {
    const first = recordCharWritingPractice('温暖', '温', ['温', '暖'], 88, 'trace', 1);
    assert.deepEqual(first, { wordCompleted: false, justCompleted: false });
    assert.equal(isWordWritingPracticed('温暖'), false);

    const second = recordCharWritingPractice('温暖', '暖', ['温', '暖'], 70, 'memory', 2);
    assert.deepEqual(second, { wordCompleted: true, justCompleted: true });
    assert.equal(isWordWritingPracticed('温暖'), true);

    // Best accuracy and the stronger mode are kept
    recordCharWritingPractice('温暖', '温', ['温', '暖'], 60, 'memory', 3);
    const entry = loadWritingProgress()['温暖'];
    assert.equal(entry.chars['温'].bestAccuracy, 88);
    assert.equal(entry.chars['温'].mode, 'memory');
    assert.equal(entry.completedAt, 2);
  } finally {
    g.window = prevWindow;
    g.localStorage = prevStorage;
    if (!prevCustomEvent) delete (globalThis as { CustomEvent?: unknown }).CustomEvent;
  }
});

test('speech: a cancelled utterance cannot switch off the sentence that replaced it', async () => {
  const { speakChinese, getIsSpeaking, cancelChineseSpeech } = await import('./speech');
  const g = globalThis as unknown as Record<string, unknown>;
  const prev = { window: g.window, Utterance: g.SpeechSynthesisUtterance };
  const spoken: { text: string; onerror?: () => void; onend?: () => void }[] = [];
  let cancels = 0;
  g.SpeechSynthesisUtterance = class {
    lang = '';
    rate = 1;
    pitch = 1;
    voice: unknown = null;
    onstart?: () => void;
    onend?: () => void;
    onerror?: () => void;
    constructor(public text: string) {}
  };
  g.window = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      cancel: () => void cancels++,
      speak: (u: { text: string; onerror?: () => void; onend?: () => void }) => void spoken.push(u),
      // Provide an available Mandarin voice for this interruption scenario.
      getVoices: () => [{ name: 'Mandarin', lang: 'zh-CN', localService: true }],
    },
  };
  try {
    speakChinese('温暖');
    speakChinese('狗');
    assert.deepEqual(spoken.map(u => u.text), ['温暖', '狗']);
    assert.equal(cancels, 2, 'every call cancels what is queued');
    assert.equal(getIsSpeaking(), true);
    // Chrome reports the first utterance as "interrupted" after the second starts.
    spoken[0].onerror?.();
    assert.equal(getIsSpeaking(), true, 'stale callback ignored');
    spoken[1].onend?.();
    assert.equal(getIsSpeaking(), false);
  } finally {
    cancelChineseSpeech();
    g.window = prev.window;
    g.SpeechSynthesisUtterance = prev.Utterance;
  }
});
