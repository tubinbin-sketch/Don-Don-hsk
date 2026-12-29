import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fetchHanziWriterCharacter } from './chineseEngine';
import { STARTER_DECK } from './starterDeck';
import { STROKE_LIBRARY } from '../data/chineseData';
import { strokeLabelPositions } from './strokeLabels';
import { checkStroke, compareStroke } from './strokeMatcher';

const load = createRequire(import.meta.url);

function mediansFor(char: string) {
  const data: { medians: number[][][] } = load(`hanzi-writer-data/${char}.json`);
  return data.medians.map(row => row.map(([x, y]) => [x / 10.24, (900 - y) / 10.24]));
}

test('close strokes still have an order and a direction, even within the grading tolerance', () => {
  for (const char of '温暖银行中国妈明天词典谰瀝') {
    const paths = mediansFor(char);
    for (const [i, stroke] of paths.entries()) {
      const name = `${char} stroke ${i + 1}`;
      assert.equal(checkStroke(stroke, paths, i).status, 'correct', name);
      if (compareStroke(stroke, stroke).targetLength >= 10) {
        assert.equal(checkStroke([...stroke].reverse(), paths, i).status, 'reversed', name);
      }
    }
  }
  const warm = mediansFor('温');
  // The two horizontal strokes inside 日 are only about 10 units apart.
  const next = checkStroke(warm[6], warm, 5);
  assert.equal(next.status, 'wrong-order');
  assert.equal(next.matchedIndex, 6);
  assert.equal(checkStroke(warm[5].map(([x, y]) => [x + 1, y + 2]), warm, 5).status, 'correct');
  assert.equal(checkStroke([[20, 30], [20, 30]], mediansFor('瀝'), 5).status, 'too-short');
});

test('stroke badges stay inside the grid and do not cover each other on dense characters', () => {
  for (const char of '温暖词典银行警赢谢鬱龍') {
    const medians = mediansFor(char);
    const labels = strokeLabelPositions(medians);
    assert.equal(labels.length, medians.length);
    assert.deepEqual(strokeLabelPositions(medians.slice(0, 4)), labels.slice(0, 4));
    for (const [index, point] of labels.entries()) {
      assert.ok(point && point.every(v => v >= 5 && v <= 95), `${char} stroke ${index + 1}`);
      for (const other of labels.slice(0, index)) {
        assert.ok(other && Math.hypot(other[0] - point[0], other[1] - point[1]) >= 8.4, char);
      }
    }
  }
  assert.deepEqual(strokeLabelPositions([[], [[0, 0]]]), [null, [5, 5]]);
});

test('every starter character has all original stroke paths even on the first offline visit', async t => {
  const fetches = t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  const characters = new Set([...Object.keys(STROKE_LIBRARY), ...STARTER_DECK.flatMap(s => [...s.hanzi])]);
  for (const char of characters) {
    const data = await fetchHanziWriterCharacter(char);
    const reference = load(`hanzi-writer-data/${char}.json`);
    assert.deepEqual(data.hanziWriterStrokes, reference.strokes, char);
    assert.equal(data.strokePoints.length, reference.strokes.length);
  }
  assert.equal(fetches.mock.callCount(), 0);
});

test('a stroke lookup survives disconnection, coalesces retries and keeps the reading per word', async t => {
  const requests: string[] = [];
  let online = false;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url);
    if (!online) throw new Error('offline');
    return Response.json(load('hanzi-writer-data/长.json'));
  });
  await fetchHanziWriterCharacter('长');
  online = true;
  requests.length = 0;
  const [lengthReading, growReading] = await Promise.all([
    fetchHanziWriterCharacter('长', 'cháng'),
    fetchHanziWriterCharacter('长', 'zhǎng'),
  ]);
  assert.equal(requests.length, 1);
  assert.equal(lengthReading.hanziWriterStrokes?.length, 4);
  assert.equal(lengthReading.pinyin, 'cháng');
  assert.equal(growReading.pinyin, 'zhǎng');
  assert.equal((await fetchHanziWriterCharacter('长', 'cháng')).pinyin, 'cháng');
  assert.equal(growReading.pinyin, 'zhǎng');
  assert.equal(requests.length, 1);
});

test('incomplete stroke paths never lock the writing grid into a broken cached response', async t => {
  const sample = load('hanzi-writer-data/新.json');
  let complete = false;
  t.mock.method(globalThis, 'fetch', async () => Response.json(complete ? sample : {
    strokes: sample.strokes, medians: sample.medians.slice(0, -1),
  }));
  const incomplete = await fetchHanziWriterCharacter('新', 'xīn');
  assert.equal(incomplete.hanziWriterStrokes, undefined);
  complete = true;
  const recovered = await fetchHanziWriterCharacter('新', 'xīn');
  assert.equal(recovered.hanziWriterStrokes?.length, 13);
  assert.equal(recovered.strokePoints?.length, 13);
});
