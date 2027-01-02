import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPinyinNormalizedKeys,
  convertMakeMeAHanziRecord,
  convertNumberedPinyinToMarked,
  parseCedictLine,
} from '../../scripts/build-lexicon';
import { getLexiconEntrySync } from '../services/lexiconDb';
import {
  buildDictionaryIndex,
  normalizeTraditionalToSimplified,
  searchDictionary,
  segmentChineseSentenceWithIndex,
  type RawDictRow,
} from './dictionarySearch';
import { analyzePolyphonicWord } from './polyphonicTts';
import {
  addMnemonicForWord,
  addWordToPersonalNotebook,
  createPersonalNotebook,
  getMnemonicsForWord,
  loadPersonalNotebooks,
  PREBUILT_TOPIC_DECKS,
  toggleUpvoteMnemonic,
} from './notebooksAndTopics';
import {
  getDailyStudyProgress,
  MAX_STREAK_FREEZE_CARDS,
  recordDailyWordReview,
} from './hskStudyHelpers';
import {
  recognizeHandwrittenStrokes,
} from '../components/dictionary/HandwritingAndOcrBar';
import { findLessonTranslation } from './sentenceTranslation';
import { evaluateWritingLocally } from '../components/PracticeStudio';
import {
  classifyWordMasteryLevel,
  MASTERY_LEVEL_CONFIG,
  parseHskNumber,
} from '../components/HskMasteryHeatmap';
import { sanitizeForLog } from '../../server/services/storeAndGradingService';

test('Phân hệ 1: ETL CC-CEDICT parser, numbered Pinyin converter & multi-layer LexiconEntry', () => {
  assert.equal(convertNumberedPinyinToMarked('ci2 dian3'), 'cídiǎn');
  assert.equal(convertNumberedPinyinToMarked('wen1 nuan3'), 'wēnnuǎn');
  assert.equal(convertNumberedPinyinToMarked('lu:3 xing2'), 'lǚxíng');

  const keys = buildPinyinNormalizedKeys('cídiǎn');
  assert.equal(keys.noTone, 'cidian');
  assert.equal(keys.numbered, 'ci2dian3');
  assert.equal(keys.initials, 'cd');

  const parsed = parseCedictLine(
    '詞典 词典 [ci2 dian3] /dictionary/CL:本[ben3],部[bu4]/'
  );
  assert.ok(parsed);
  assert.equal(parsed.traditional, '詞典');
  assert.equal(parsed.simplified, '词典');
  assert.equal(parsed.markedPinyin, 'cídiǎn');
  assert.equal(parsed.classifiers.length, 2);
  assert.equal(parsed.classifiers[0].hanzi, '本');

  const charEntry = convertMakeMeAHanziRecord({
    character: '词',
    pinyin: ['cí'],
    radical: '讠',
    decomposition: '⿰讠司',
    etymology: {
      type: 'pictophonetic',
      semantic: '讠',
      phonetic: '司',
      hint: 'Lời nói có quy tắc',
    },
  });
  assert.equal(charEntry.sixWritings, 'hình thanh');
  assert.equal(charEntry.components.length, 2);

  // Curated LexiconEntry for 词典 & 温暖
  const cidian = getLexiconEntrySync('词典');
  assert.ok(cidian);
  assert.equal(cidian.traditional, '詞典');
  assert.equal(cidian.sinoVietnamese, 'từ điển');
  assert.ok(cidian.classifiers.some((c) => c.hanzi === '本'));
  assert.ok(cidian.characters.some((c) => (c.historicalForms?.length ?? 0) >= 3));

  const wennuan = getLexiconEntrySync('温暖');
  assert.ok(wennuan);
  assert.equal(wennuan.traditional, '溫暖');
  assert.ok(wennuan.synonyms.some((s) => s.word === '暖和'));
  assert.ok(wennuan.antonyms.some((s) => s.word === '寒冷'));
});

test('Phân hệ 2: Multi-Modal Search (Simplified, Traditional, Pinyin numbered/initials, Sentence Segmentation, Handwriting & Grammar)', () => {
  assert.equal(normalizeTraditionalToSimplified('詞典'), '词典');
  assert.equal(normalizeTraditionalToSimplified('溫暖'), '温暖');

  const sampleRows: RawDictRow[] = [
    ['词典', 'cí diǎn', 'từ điển', 2, 'từ điển; tự điển', 'n', '讠', 420, '詞典'],
    ['温暖', 'wēn nuǎn', 'ôn noãn', 3, 'ấm áp; đầm ấm', 'adj', '氵', 510, '溫暖'],
  ];
  const dictIndex = buildDictionaryIndex(sampleRows);

  // Traditional lookup
  const byTrad = searchDictionary(dictIndex, '詞典');
  assert.equal(byTrad[0]?.entry.hanzi, '词典');

  // Numbered Pinyin lookup
  const byNumbered = searchDictionary(dictIndex, 'ci2dian3');
  assert.equal(byNumbered[0]?.entry.hanzi, '词典');

  // Initials lookup
  const byInitials = searchDictionary(dictIndex, 'wn');
  assert.equal(byInitials[0]?.entry.hanzi, '温暖');

  // Long sentence word segmentation
  const tokens = segmentChineseSentenceWithIndex(dictIndex, '我买词典。');
  assert.ok(tokens.some((t) => t.text === '词典' && t.entry?.hanzi === '词典'));

  // Handwriting stroke candidate recognizer & local sentence grammar analyzer
  const candidates = recognizeHandwrittenStrokes([
    [
      { x: 20, y: 20 },
      { x: 80, y: 20 },
    ],
    [
      { x: 50, y: 20 },
      { x: 50, y: 80 },
    ],
  ]);
  assert.ok(candidates.length >= 4);

  assert.equal(findLessonTranslation('我想喝茶。', 'zh-vi', [])?.vietnamese, 'Tôi muốn uống trà.');
  assert.equal(findLessonTranslation('Tôi muốn uống trà', 'vi-zh', [])?.chinese, '我想喝茶。');
  assert.equal(findLessonTranslation('Câu chưa có trong kho', 'vi-zh', []), null);
});

test('Phân hệ 3 & 4: Polyphonic character disambiguation (多音字) & HSK Writing Rubric Grader', () => {
  const yinhang = analyzePolyphonicWord('银行');
  assert.equal(yinhang.isPolyphonic, true);
  assert.equal(yinhang.matchedChars[0]?.activeReading, 'háng');

  const luxing = analyzePolyphonicWord('旅行');
  assert.equal(luxing.isPolyphonic, true);
  assert.equal(luxing.matchedChars[0]?.activeReading, 'xíng');

  const zhangda = analyzePolyphonicWord('长大');
  assert.equal(zhangda.isPolyphonic, true);
  assert.equal(zhangda.matchedChars[0]?.activeReading, 'zhǎng');

  const evalRes = evaluateWritingLocally(
    '今天春天的阳光很温暖，我去中国银行换钱，然后买了一本词典。',
    ['词典', '温暖', '银行']
  );
  assert.equal(evalRes.matchedKeywords.length, 3);
  assert.ok(evalRes.score >= 85);
});

test('Phân hệ 5 & 6: Personal Notebooks, 8 Topic Decks, Mnemonics, Streak Freeze Card & Log Sanitizer', () => {
  const g = globalThis as unknown as {
    window?: unknown;
    localStorage?: Storage;
    CustomEvent?: typeof CustomEvent;
    dispatchEvent?: () => boolean;
  };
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
  g.window = {
    localStorage: g.localStorage,
    dispatchEvent: () => true,
  };

  try {
    assert.equal(PREBUILT_TOPIC_DECKS.length, 8);
    assert.ok(PREBUILT_TOPIC_DECKS.every((d) => d.words.length >= 1));

    const notebooks = createPersonalNotebook('Từ vựng chuyên ngành', 'Ôn thi HSK 4');
    const created = notebooks[0];
    assert.equal(created.name, 'Từ vựng chuyên ngành');

    const afterAdd = addWordToPersonalNotebook(created.id, {
      hanzi: '词典',
      pinyin: 'cídiǎn',
      hanViet: 'từ điển',
      meaning: 'từ điển',
      hskLevel: 'HSK 3',
      partOfSpeech: 'Danh từ',
      addedAt: '2026-11-12',
    });
    const targetNb = afterAdd.find((n) => n.id === created.id);
    assert.equal(targetNb?.words.length, 1);
    assert.equal(loadPersonalNotebooks().some((n) => n.id === created.id), true);

    // Mnemonics & upvotes
    const addedList = addMnemonicForWord({
      hanzi: '词典',
      content: 'Mẹo nhớ mới cho chữ Từ Điển',
      isAiGenerated: false,
    });
    assert.ok(addedList.some((m) => m.content === 'Mẹo nhớ mới cho chữ Từ Điển'));
    const mnemonics = getMnemonicsForWord('词典');
    assert.ok(mnemonics.length >= 1);
    const firstMn = mnemonics[0];
    const initialVotes = firstMn.upvotes;
    const unvotedList = toggleUpvoteMnemonic('词典', firstMn.id);
    assert.equal(unvotedList.find((m) => m.id === firstMn.id)?.upvotes, initialVotes - 1);
    const revotedList = toggleUpvoteMnemonic('词典', firstMn.id);
    assert.equal(revotedList.find((m) => m.id === firstMn.id)?.upvotes, initialVotes);

    // Streak Freeze Card & daily progress (7-day streak earns +1 Freeze Card, missing 1 day consumes it and keeps streak alive)
    const day = (d: number) => new Date(2026, 10, d, 9, 0, 0);
    for (let d = 1; d <= 7; d++) {
      recordDailyWordReview(`w-${d}`, [], day(d));
    }
    const day7 = getDailyStudyProgress([], day(7));
    assert.equal(day7.streakDays, 7);
    assert.equal(day7.freezeCards, 1);
    assert.ok((day7.freezeCards ?? 0) <= MAX_STREAK_FREEZE_CARDS);

    // Miss day 8, check on day 9 -> Freeze Card protects the 7-day streak!
    const day9 = getDailyStudyProgress([], day(9));
    assert.equal(day9.streakDays, 7);
    assert.equal(day9.freezeCards, 0);
    assert.equal(day9.freezeUsedToday, true);

    // Security log sanitizer
    const dirty =
      'Auth header Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig\nFORGED=1 and key AIzaSyD1234567890abcdefghijklmno and sk-ant-api03-1234567890abcdef12345 and gsk_1234567890abcdefghijklmnop';
    const clean = sanitizeForLog(dirty);
    assert.ok(!clean.includes('\n') && !clean.includes('\r'));
    assert.ok(!clean.includes('eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9'));
    assert.ok(!clean.includes('AIzaSyD1234567890abcdefghijklmno'));
    assert.ok(!clean.includes('sk-ant-api03-1234567890abcdef12345'));
    assert.ok(!clean.includes('gsk_1234567890abcdefghijklmnop'));
    assert.ok(clean.includes('Bearer [REDACTED]'));
    assert.ok(clean.includes('[REDACTED_GROQ_KEY]'));
  } finally {
    g.window = prevWindow;
    g.localStorage = prevStorage;
  }
});

test('Phân hệ 7: HskMasteryHeatmap 5-level SRS Mastery classification & Overdue detection', () => {
  const now = 1_700_000_000_000;

  // Level 0: Unseen
  const lvl0 = classifyWordMasteryLevel({ learned: false, srsRecord: null }, now);
  assert.equal(lvl0.masteryLevel, 0);
  assert.equal(lvl0.isOverdue, false);
  assert.ok(MASTERY_LEVEL_CONFIG[0].tileClass.includes('bg-surface-2'));

  // Level 1: Learning (repetitions = 1)
  const lvl1 = classifyWordMasteryLevel(
    {
      learned: false,
      srsRecord: { repetitions: 1, intervalDays: 1, nextReviewTimestamp: now + 86_400_000 },
    },
    now
  );
  assert.equal(lvl1.masteryLevel, 1);
  assert.equal(lvl1.isOverdue, false);
  assert.ok(MASTERY_LEVEL_CONFIG[1].tileClass.includes('bg-tint-teal'));

  // Level 2: Young SRS (interval < 7 days, repetitions > 1) + Overdue
  const lvl2 = classifyWordMasteryLevel(
    {
      learned: false,
      srsRecord: { repetitions: 3, intervalDays: 4, nextReviewTimestamp: now - 1000 },
    },
    now
  );
  assert.equal(lvl2.masteryLevel, 2);
  assert.equal(lvl2.isOverdue, true);
  assert.ok(MASTERY_LEVEL_CONFIG[2].tileClass.includes('bg-tint-green'));

  // Level 3: Mature SRS (interval >= 7 days)
  const lvl3 = classifyWordMasteryLevel(
    {
      learned: false,
      srsRecord: { repetitions: 4, intervalDays: 12, nextReviewTimestamp: now + 86_400_000 },
    },
    now
  );
  assert.equal(lvl3.masteryLevel, 3);
  assert.equal(lvl3.isOverdue, false);
  assert.ok(MASTERY_LEVEL_CONFIG[3].tileClass.includes('bg-success'));

  // Level 4: Mastered (interval >= 21 days or marked learned)
  const lvl4ByInterval = classifyWordMasteryLevel(
    {
      learned: false,
      srsRecord: { repetitions: 6, intervalDays: 25, nextReviewTimestamp: now + 86_400_000 },
    },
    now
  );
  assert.equal(lvl4ByInterval.masteryLevel, 4);

  const lvl4ByLearned = classifyWordMasteryLevel(
    {
      learned: true,
      srsRecord: null,
    },
    now
  );
  assert.equal(lvl4ByLearned.masteryLevel, 4);
  assert.ok(MASTERY_LEVEL_CONFIG[4].tileClass.includes('bg-gold'));

  assert.equal(parseHskNumber('HSK 5'), 5);
  assert.equal(parseHskNumber(6), 6);
});

