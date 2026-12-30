import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import { beginDailyRun, dailyRunKey, dailyStages, restoreRun, runActivities, saveRun, type DailyRun } from './dailyRun';
import { getLocalDayKey } from './storageService';
import { applySrsRatingToRecords } from './hskStudyHelpers';
import { soundId } from './soundReview';

const deck = INITIAL_VOCAB_SLIDES.slice(0, 9);
test('Daily practice takes the card that needs care before a new card and totals fifteen minutes', () => {
  const records = applySrsRatingToRecords({}, deck[7], 'forgot');
  const run = beginDailyRun(deck, records, 1);
  assert.equal(dailyStages.reduce((a,b) => a + b.minutes, 0), 15);
  assert.equal(run.ids[0], deck[7].id);
  assert.equal(new Set(run.sounds.map(soundId)).size, 3);
  assert.equal(new Set(run.ids).size, 4);
  assert.deepEqual(restoreRun(JSON.stringify(run), deck, run.day), run);
  assert.equal(restoreRun(JSON.stringify(run), deck.filter(x => x !== deck[7]), run.day), null);
});

test('Resume includes the next item, adapts writing to the first miss and prioritises errors in the retest', () => {
  let run: DailyRun = beginDailyRun(deck, {}, 2);
  const result: DailyRun['results'] = ['skip','miss','hit','hit','miss','miss','hit','practice','practice','hit','hit','miss'];
  const seen = [];
  for (const value of result) {
    const { task } = runActivities(run);
    assert.ok(task);
    seen.push(task);
    run.results.push(value);
    const restored = restoreRun(JSON.stringify(run), deck, run.day);
    assert.deepEqual(restored, run);
    run = restored!;
  }
  assert.deepEqual(seen[7], { type: 'write', id: run.ids[1] });
  assert.equal(seen[8].type, 'speak');
  assert.deepEqual(seen.slice(9), [seen[1],seen[4],seen[5]]);
  assert.equal(runActivities(run).task, null);
  assert.equal(restoreRun(JSON.stringify(run), deck, '2001-01-01'), null);
  assert.equal(saveRun(dailyRunKey() + '-former-account', run), false);
  assert.equal(saveRun(dailyRunKey(), { ...run, day: getLocalDayKey(5) }), false);
});

test('One-word decks, no audio and corrupt saved states never manufacture a score', () => {
  const run = beginDailyRun([deck[0]], {}, 1);
  assert.equal(run.ids.length, 1);
  run.results = ['skip','skip','skip','miss','practice','skip'];
  assert.deepEqual(runActivities(run).task, { type: 'word', id: run.ids[0] });
  for (const patch of [{ ids: [] }, { level: 9 }, { scene: -1 }, { sounds: Array(3).fill(run.sounds[0]) },
    { sounds: [null] }, { results: ['practice'] }, { results: [...run.results, 'hit', 'hit'] }]) {
    assert.equal(restoreRun(JSON.stringify({ ...run, ...patch }), deck, run.day), null);
  }
  assert.equal(restoreRun('{broken', deck, run.day), null);
  assert.equal(restoreRun(' '.repeat(8200), deck, run.day), null);
});

test('Restoring a valid sound does not reshuffle questions and rejects the wrong category', t => {
  const run = beginDailyRun(deck, {}, 3);
  run.sounds = [{ kind: 'tone', word: '你好' }, { kind: 'pair', word: '饭' }, { kind: 'tone', word: '朋友' }];
  const random = t.mock.method(Math, 'random', () => 0.5);
  assert.deepEqual(restoreRun(JSON.stringify(run), deck, run.day), run);
  assert.equal(random.mock.callCount(), 0);
  run.sounds[0].kind = 'pair';
  assert.equal(restoreRun(JSON.stringify(run), deck, run.day), null);
});

test('Hai tab khách không ghi đè lượt mới hơn hay chấm lại từ đã bị thay thế', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const items = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, value: string) => items.set(k, value),
  } });
  try {
    const key = dailyRunKey();
    const initial = beginDailyRun(deck, {}, 1);
    const active: DailyRun = { ...initial, results: ['miss', 'hit'] };
    assert.ok(saveRun(key, active, deck));
    assert.equal(saveRun(key, { ...initial, results: ['hit'] }, deck), false);
    assert.deepEqual(restoreRun(items.get(key)!, deck, active.day)?.results, active.results);
    const other = deck.map(row => row.id === active.ids[0] ? { ...row, meaning: 'đã thay từ' } : row);
    assert.equal(saveRun(key, { ...active, results: ['miss','hit','hit'] }, other), false);
    assert.ok(saveRun(key, { ...initial, round: 2 }, deck));
    assert.equal(saveRun(key, active, deck), false);
    assert.equal(restoreRun(items.get(key)!, deck, active.day)?.round, 2);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
