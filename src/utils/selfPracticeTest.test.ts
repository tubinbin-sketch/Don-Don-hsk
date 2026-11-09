import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import { calculateArenaScoreBreakdown } from '../components/arena/arenaDataAndHelpers';
import { buildSelfPracticeTest, isSelfPracticePackage, SELF_PRACTICE_KINDS, suggestedTestSeconds } from './selfPracticeTest';
import { suggestHanziFromPinyin } from './pinyinInput';

const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

test('builds the requested number of questions across every kind', () => {
  const pkg = buildSelfPracticeTest(INITIAL_VOCAB_SLIDES, {
    count: 10,
    kinds: SELF_PRACTICE_KINDS.map((k) => k.id),
    random: seeded(),
    now: 1,
  });
  const total = pkg.multipleChoiceList.length + pkg.sentenceOrderingList.length + pkg.essayList.length;
  assert.equal(total, 10);
  assert.ok(isSelfPracticePackage(pkg));
  assert.ok(pkg.sentenceOrderingList.length >= 1 && pkg.essayList.length >= 1);
  const ids = [...pkg.multipleChoiceList, ...pkg.sentenceOrderingList, ...pkg.essayList].map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  for (const q of pkg.multipleChoiceList) {
    assert.equal(q.options.filter((o) => o.isCorrect).length, 1, q.id);
    assert.equal(new Set(q.options.map((o) => o.label)).size, q.options.length, `distinct options ${q.id}`);
    if (q.type === 'fill-blank') assert.ok(q.question.includes('______') && !q.question.includes(q.targetWord));
  }
  for (const q of pkg.sentenceOrderingList) {
    assert.notEqual(q.tokensShuffled.join(''), q.correctTokens.join(''));
  }
  assert.ok(suggestedTestSeconds(pkg) >= 120);
});

test('a perfect answer sheet scores 100 locally', () => {
  const pkg = buildSelfPracticeTest(INITIAL_VOCAB_SLIDES, { count: 6, kinds: ['mc-meaning', 'ordering', 'translate'], random: seeded(3) });
  const mcAnswers = Object.fromEntries(pkg.multipleChoiceList.map((q) => [q.id, q.options.find((o) => o.isCorrect)!.key]));
  const selectedTokensMap = Object.fromEntries(pkg.sentenceOrderingList.map((q) => [q.id, q.correctTokens]));
  const essayAnswers = Object.fromEntries(pkg.essayList.map((q) => [q.id, q.sampleSentence]));
  const b = calculateArenaScoreBreakdown({ assignmentPackage: pkg, mcAnswers, selectedTokensMap, essayAnswers });
  assert.equal(b.canGradeLocally, true);
  assert.equal(b.totalScore, 100);
});

test('mistakes source focuses on words in the mistake book', () => {
  const target = INITIAL_VOCAB_SLIDES[3];
  const records = { [target.id]: { inMistakeBook: true, rating: 'forgot' } } as never;
  const pkg = buildSelfPracticeTest(INITIAL_VOCAB_SLIDES, { count: 5, kinds: ['mc-pinyin'], source: 'mistakes', records, random: seeded(5) });
  assert.ok(pkg.multipleChoiceList.every((q) => q.targetWord === target.hanzi));
});

test('pinyin keyboard suggests words and single characters', () => {
  const words = suggestHanziFromPinyin('wennuan', INITIAL_VOCAB_SLIDES).map((c) => c.hanzi);
  assert.equal(words[0], '温暖');
  const spaced = suggestHanziFromPinyin('wēn nuǎn', INITIAL_VOCAB_SLIDES).map((c) => c.hanzi);
  assert.equal(spaced[0], '温暖');
  const single = suggestHanziFromPinyin('ta', INITIAL_VOCAB_SLIDES).map((c) => c.hanzi);
  assert.ok(single.includes('他') && single.includes('她'));
  assert.deepEqual(suggestHanziFromPinyin('', INITIAL_VOCAB_SLIDES), []);
});
