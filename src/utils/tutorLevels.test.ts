import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECK } from './starterDeck';
import { levelDeck } from './tutorLevels';
import { makeSession, retryMisses } from './tutorSession';

test('Each starter level offers five distinct words even when errors from other levels are due', () => {
  const before = STARTER_DECK.map(s => s.hanzi);
  for (let level = 1; level <= 6; level++) {
    const { words, mixed } = levelDeck(STARTER_DECK, level);
    assert.equal(mixed, false);
    const history = [{ word:'水', mode:'meaning' as const, missed:true, at:Date.now() }];
    const round = makeSession(words, {}, history, level, 'listening');
    assert.equal(new Set(round.map(q => q.word.hanzi)).size, 5);
    for (const { word, choices } of round) {
      assert.equal(word.hskLevel, 'HSK ' + level);
      assert.ok(choices.every(c => c.hskLevel === word.hskLevel));
      if (!before.includes(word.hanzi)) {
        assert.ok(word.pinyin && word.exampleHanzi.includes(word.hanzi) && word.exampleMeaning);
      }
    }
  }
  assert.deepEqual(STARTER_DECK.map(s => s.hanzi), before);
});

test('Honor teacher decks and multi-level labels, and signal a mixed fallback for a sparse level', () => {
  const custom = ['HSK 2–4', 'HSK 3', 'HSK 5'].map((hskLevel,i) =>
    ({ ...STARTER_DECK[i], id:'teacher-' + i, hskLevel }));
  assert.deepEqual(levelDeck(custom, 3), { mixed:false, words:custom.slice(0,2) });
  assert.deepEqual(levelDeck(custom, 5), { mixed:true, words:custom });
});

test('An interrupted round only retries answers actually submitted and missed', () => {
  const round = makeSession(levelDeck(STARTER_DECK, 1).words, {}, [], 1, 'reading');
  const retry = retryMisses(round, [round[0].choices.find(c => c.hanzi !== round[0].word.hanzi)!.hanzi, round[1].word.hanzi]);
  assert.deepEqual(retry.map(q => q.word), [round[0].word]);
  assert.equal(retryMisses(round, []).length, 0);
});
