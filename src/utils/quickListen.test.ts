import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECK } from './starterDeck';
import { recordingFor } from './recordingCatalog';
import { levelDeck } from './tutorLevels';
import { answerMode, makeSession, retryMisses } from './tutorSession';
import { studyActivity } from './studyTime';
import { searchPages } from './globalSearch';

const deck = levelDeck(STARTER_DECK, 5).words;

test('all six starter levels support three quick prompts, with available recordings and distinct options', () => {
  for (let n = 1; n <= 6; n++) {
    const { words } = levelDeck(STARTER_DECK, n);
    for (const w of words) assert.ok(recordingFor(w.hanzi, 'xiaoxiao'), w.hanzi);
    const round = makeSession(words, {}, [], n, 'quick-listen');
    assert.equal(new Set(round.map(q => q.word.hanzi)).size, 3);
    for (const q of round) {
      assert.equal(q.mode, 'listen');
      assert.equal(new Set(q.choices.map(w => w.meaning)).size, 3);
      assert.equal(q.choices.filter(w => w === q.word).length, 1);
    }
  }
});

test('a recent reading success cannot erase recurring listening mistakes from the quick queue', () => {
  const at = Date.now() - 1000;
  const word = deck[4].hanzi;
  const round = makeSession(deck, {}, [
    { at, word: deck[3].hanzi, mode:'listen', missed:true },
    { at, word, mode:'listen', missed:true },
    { at:at+1, word, mode:'listen', missed:true },
    { at:at+2, word, mode:'meaning', missed:false },
  ], 5, 'quick-listen');
  assert.deepEqual(round.slice(0,2).map(q => q.word.hanzi), [word, deck[3].hanzi]);
});

test('only unaided listening is eligible for listening credit', () => {
  assert.equal(answerMode('listen', false, false), null);
  assert.equal(answerMode('listen', false, true), 'meaning');
  assert.equal(answerMode('listen', true, true), 'meaning');
  assert.equal(answerMode('listen', true, false), 'listen');
  assert.equal(answerMode('character', false, false), 'character');
  assert.equal(answerMode('meaning', false, false), 'meaning');
});

test('retry untested words and mistakes once each, without exposing a previous choice', () => {
  const round = makeSession(deck, {}, [], 5, 'quick-listen');
  const picks = round.map(q => q.word.hanzi);
  picks[0] = round[0].choices.find(c => c.hanzi !== round[0].word.hanzi)!.hanzi;
  const retry = retryMisses(round, picks, () => 0, [0,1]);
  assert.deepEqual(new Set(retry.map(q => q.word)), new Set(round.slice(0,2).map(q => q.word)));
  assert.equal(retry.length,2);
  for (const q of retry) {
    const before = round.find(r => r.word === q.word)!;
    assert.notDeepEqual(q.choices,before.choices);
    assert.equal(q.mode,'listen');
  }
});

test('custom decks cannot ask listeners to distinguish identical readings', () => {
  const pair = [{ ...deck[0], hanzi:'是', pinyin:'shì', meaning:'là' },
    { ...deck[1], hanzi:'事', pinyin:'Shì'.normalize('NFD'), meaning:'việc' }];
  assert.deepEqual(makeSession(pair, {}, [], 1, 'quick-listen'), []);
  assert.equal(makeSession([...pair, deck[0]], {}, [], 1, 'quick-listen')[0].choices.length,2);
});

test('the searchable shortcut counts time in the listening activity only on that view', () => {
  const item = searchPages('nghe nhanh').find(x => x.id === 'quick-listen')!;
  const url = new URL(item.path, 'https://example.org');
  assert.equal(studyActivity(url.pathname,url.search),'listening');
  assert.equal(studyActivity('/', '?muc=gia-su'),'words');
  assert.equal(studyActivity('/', '?muc=gia-su&on=nghe&tranh=1'),'words');
  assert.equal(studyActivity('/', '?on=nghe'),null);
});
