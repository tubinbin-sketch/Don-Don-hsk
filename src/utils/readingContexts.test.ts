import assert from 'node:assert/strict';
import test from 'node:test';
import { contextReading, practiceKey, readingContexts } from './readingContexts';
import { mergeTutorProgress, type Recall } from './tutorHistory';
import { deckHistory, skillReviews } from './tutorCoach';
import { makeSession } from './tutorSession';
import { recordingFor } from './recordingCatalog';

const deck = [['好','hǎo','tốt'],['好','hào','ưa thích'],['行','xíng','đi'],['行','háng','hàng'],
  ['水','shuǐ','nước'],['书','shū','sách']].map(([hanzi,pinyin,meaning],i) =>
  ({ hanzi, id: String(i), pinyin, meaning, hskLevel: 'HSK 1', exampleHanzi: '', exampleMeaning: '' }));
const error: Recall = { word: '好', reading: 'hao4', missed: true, mode: 'listen', at: 4000 };

test('A correct hǎo does not cancel a hào error. A later háng error takes priority over xíng in the same deck', () => {
  const other = { ...error, word: '行', reading: 'hang2', at: 5000 };
  const { answers } = mergeTutorProgress({ answers: [error, other] }, {
    answers: [{ ...error, at: 6000, reading: 'hao3', missed: false }],
  }, 7000);
  const memory = skillReviews(answers, 7000);
  assert.equal(memory.get(practiceKey('好','hǎo'))?.last.missed, false);
  assert.equal(memory.get(practiceKey('好','hào'))?.last.missed, true);
  const round = makeSession(deck, {}, answers, 1, 'reading', () => .35, 7000);
  assert.deepEqual(round.slice(0,2).map(q => q.word.pinyin), ['hào','háng']);
  assert.equal(round.filter(q => q.word.hanzi === '行').length, 1);
  assert.ok(round[0].choices.every(c => c.pinyin !== 'hǎo'));
  const legacy = deckHistory([{ ...error, reading: undefined }], deck);
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].reading, 'hǎo');
  assert.equal(deckHistory([other], deck.filter(q => q.pinyin !== 'háng')).length, 0);
});

test('Only known reading variants can be stored or used as contextual hints', () => {
  assert.equal(contextReading('行','xíng'), 'xíng');
  assert.equal(contextReading('好','hao3'), 'hǎo');
  assert.equal(contextReading('好','háng'), undefined);
  const { answers } = mergeTutorProgress({ answers: [{ ...error, reading: 'private text' }] }, {}, 7000);
  assert.equal('reading' in answers[0], false);
  for (const row of readingContexts) {
    for (const reading of row.readings) assert.equal(contextReading(row.word, reading), reading);
    for (const [hanzi] of [...row.examples,...row.more ?? []]) assert.ok(recordingFor(hanzi,'xiaoxiao'), hanzi);
  }
});
