import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECK } from '../../utils/starterDeck';
import { lessonLookup, mergePreview } from './lessonLookup';

const warm = STARTER_DECK.find(slide => slide.hanzi === '温暖')!;

test('lesson matches support simplified, traditional, pinyin, Vietnamese and Sino-Vietnamese', () => {
  const find = lessonLookup([warm, warm]);
  for (const query of ['温暖', '溫暖', 'wen nuan', 'wen1nuan3', 'wēnnuǎn', 'am ap', 'ôn noãn']) {
    assert.deepEqual(find(query).map(h => h.entry.hanzi), ['温暖'], query);
  }
  for (const query of ['', 'w', '温', 'am']) assert.deepEqual(find(query), []);
  assert.deepEqual(lessonLookup([])('温暖'), []);
});

test('late results enrich the matching reading without moving the selection or replacing course definitions', () => {
  const preview = lessonLookup([warm])('wen nuan');
  const hit = preview[0];
  const extra = { ...hit, entry: { ...hit.entry, hanzi: '文', pinyin: 'wén' } };
  const detail = { ...hit, entry: { ...hit.entry, pinyin: 'Wēnnuǎn', meaning: 'other', radical: '水' } };
  const merged = mergePreview(preview, [extra, detail]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].entry.meaning, warm.meaning);
  assert.equal(merged[0].entry.radical, '水');
  assert.equal(merged[1], extra);
  assert.equal(preview[0].entry.radical, '');
});

test('other readings keep their own meanings when a lesson matches the same characters', () => {
  const preview = lessonLookup([{ ...warm, hanzi: '行', pinyin: 'xíng', meaning: 'đi' }])('行');
  const other = { ...preview[0], entry: { ...preview[0].entry, pinyin: 'háng', meaning: 'hàng' } };
  assert.deepEqual(mergePreview(preview, [other]).map(h => h.entry.meaning), ['đi', 'hàng']);
});

test('a lesson with a different tone cannot displace an explicitly requested reading', () => {
  const find = lessonLookup([
    { ...warm, hanzi: '妈', pinyin: 'mā', hanViet: 'ma', meaning: 'mẹ, má' },
    { ...warm, hanzi: '马', pinyin: 'mǎ', hanViet: 'mã', meaning: 'ngựa' },
  ]);
  assert.deepEqual(find('ma').map(x => x.entry.hanzi), ['妈', '马']);
  assert.deepEqual(find('ma3').map(x => x.entry.hanzi), ['马']);
  assert.deepEqual(find('mǎ').map(x => x.entry.hanzi), ['马']);
  assert.deepEqual(find('ma4'), []);
  assert.equal(find('mẹ')[0].entry.hanzi, '妈');
});
