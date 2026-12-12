import test from 'node:test';
import assert from 'node:assert/strict';
import { READING_CHECKS } from '../data/readingChecks';
import { READING_PASSAGES } from '../data/readingLibrary';
import { repairAndUpgradeSlide } from './chineseEngine';
import { getInitialSrsRecords } from './hskStudyHelpers';
import { readingMeaning, readingSpan } from './readingWord';
import { STARTER_DECK } from './starterDeck';

test('a new learner starts at HSK 1 with no duplicates or invented review history', () => {
  const words = STARTER_DECK.map(slide => slide.hanzi);
  assert.deepEqual(words.slice(0, 3), ['水', '茶', '书']);
  assert.ok(STARTER_DECK.slice(0, 5).every(slide => slide.hskLevel === 'HSK 1'));
  assert.equal(new Set(words).size, words.length);
  assert.equal(new Set(STARTER_DECK.map(s => s.id)).size, words.length);
  assert.deepEqual(getInitialSrsRecords(STARTER_DECK), {});
  assert.deepEqual(STARTER_DECK.map(s => repairAndUpgradeSlide(s).hanzi), words);
});

test('reopening the deck preserves a sentence saved from a passage', () => {
  const saved = {
    ...STARTER_DECK[0],
    exampleHanzi: '他喝了一杯水。', examplePinyin: 'Tā hē le yì bēi shuǐ.', exampleMeaning: 'Anh ấy đã uống một cốc nước.',
  };
  const repaired = repairAndUpgradeSlide(saved);
  assert.equal(repaired.exampleHanzi, saved.exampleHanzi);
  assert.equal(repaired.examplePinyin, saved.examplePinyin);
  assert.equal(repaired.exampleMeaning, saved.exampleMeaning);
});

test('both characters of a word resolve to the same entry, even after a surrogate pair', () => {
  for (const index of [2, 3]) {
    assert.deepEqual(readingSpan('它去商店买鱼。', index), { start: 2, word: '商店' });
    assert.deepEqual(readingSpan('🐱去商店买鱼。', index), { start: 2, word: '商店' });
  }
  assert.equal(readingMeaning({ meaning: 'cửa hàng; tiệm; LT:家[jia1]' }), 'cửa hàng; tiệm');
});

test('every reading has three distinct choices and a hint quoted from that same passage', () => {
  assert.deepEqual(Object.keys(READING_CHECKS).sort(), READING_PASSAGES.map(p => p.id).sort());
  for (const passage of READING_PASSAGES) {
    const check = READING_CHECKS[passage.id];
    assert.equal(new Set(check.options).size, 3, passage.id);
    assert.ok(check.prompt && check.options[check.correct], passage.id);
    assert.ok(check.evidence && passage.lines.some(line => line.hanzi.includes(check.evidence)), passage.id);
  }
});
