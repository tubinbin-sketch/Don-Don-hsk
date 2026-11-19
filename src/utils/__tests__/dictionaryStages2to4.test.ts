import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

import {
  buildTatoebaSentenceUrl,
  TatoebaExamplesClient,
  type TatoebaManifest,
} from '../tatoebaExamplesClient';
import {
  describeIdsStructure,
  getCharsForRadical,
  HanziDecompClient,
  type HanziDecompManifest,
} from '../hanziDecompClient';
import { DictionaryV2Client, MemoryDictV2Cache } from '../dictionaryV2Client';
import { segmentChineseParagraph } from '../sentenceSegmenter';
import { HSK_GRAMMAR_LIBRARY } from '../../data/grammarLibrary';
import { findGrammarForWord, searchGrammarLibrary } from '../grammarSearch';

const ROOT = process.cwd();
const V2_DIR = path.join(ROOT, 'public', 'dict', 'v2');
const EXAMPLES_DIR = path.join(V2_DIR, 'examples');
const HANZI_DIR = path.join(V2_DIR, 'hanzi');

function createFsFetcher(baseDir: string, counter?: { calls: number }) {
  return async (relPath: string) => {
    if (counter) counter.calls += 1;
    const clean = relPath.replace(/^\/+/, '');
    const full = path.join(baseDir, clean);
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  };
}

test('Giai đoạn 2: Tatoeba manifest, dung lượng shard < 100 KB gzip và checksum SHA-256 khớp', () => {
  const manifestPath = path.join(EXAMPLES_DIR, 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'Thiếu public/dict/v2/examples/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as TatoebaManifest;

  assert.equal(manifest.format, 'dondon-tatoeba-v1');
  assert.equal(manifest.source.license, 'CC BY 2.0 FR');
  assert.ok(manifest.sentenceCount >= 3500, `Quá ít câu Tatoeba: ${manifest.sentenceCount}`);
  assert.ok(manifest.indexedTermCount >= 6000, `Quá ít từ khóa chỉ mục: ${manifest.indexedTermCount}`);
  assert.ok(
    manifest.stats.maxFileGzipBytes < 100 * 1024,
    `Shard Tatoeba vượt 100 KB gzip: ${manifest.stats.maxFile} (${manifest.stats.maxFileGzipBytes} B)`
  );

  for (const [relPath, meta] of Object.entries(manifest.files)) {
    const full = path.join(EXAMPLES_DIR, relPath);
    assert.ok(fs.existsSync(full), `Thiếu shard ${relPath}`);
    const buf = fs.readFileSync(full);
    const gz = zlib.gzipSync(buf, { level: 9 }).length;
    assert.ok(gz < 100 * 1024, `Shard ${relPath} gzip ${gz} B >= 100 KB`);
    const sha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    assert.equal(sha, meta.sha, `Sai checksum tại ${relPath}`);
  }
});

test('Giai đoạn 2: TatoebaExamplesClient tra ví dụ Trung–Việt kèm mã gốc & URL tatoeba.org và cache đúng', async () => {
  const counter = { calls: 0 };
  const client = new TatoebaExamplesClient({
    fetcher: createFsFetcher(EXAMPLES_DIR, counter),
    cache: new MemoryDictV2Cache(),
  });

  const likeExamples = await client.findExamplesForTerm('喜欢', 5);
  assert.ok(likeExamples.length >= 2, 'Phải có câu ví dụ cho từ 喜欢');
  for (const ex of likeExamples) {
    assert.ok(ex.tatoebaId > 0, 'Thiếu tatoebaId gốc');
    assert.ok(ex.vieId > 0, 'Thiếu vieId gốc');
    assert.ok(ex.hanzi.includes('喜欢'), `Câu ví dụ phải chứa 喜欢: ${ex.hanzi}`);
    assert.ok(ex.meaning.trim().length > 0, 'Thiếu bản dịch tiếng Việt');
    assert.equal(ex.sourceUrl, buildTatoebaSentenceUrl(ex.tatoebaId));
    assert.match(ex.sourceUrl, /^https:\/\/tatoeba\.org\/en\/sentences\/show\/\d+$/);
  }

  const callsAfterFirst = counter.calls;
  const cachedRepeat = await client.findExamplesForTerm('喜欢', 5);
  assert.equal(cachedRepeat.length, likeExamples.length);
  assert.equal(counter.calls, callsAfterFirst, 'Lần tra thứ 2 phải dùng cache, không fetch lại');

  const studyExamples = await client.findExamplesForTerm('学习', 4);
  assert.ok(studyExamples.length >= 1, 'Phải có câu ví dụ cho từ 学习');
});

test('Giai đoạn 3: Thư viện Ngữ pháp HSK 1–6 đủ 42 cấu trúc (7 mỗi cấp) và liên kết 2 chiều hoạt động', () => {
  assert.equal(HSK_GRAMMAR_LIBRARY.length, 42);
  const ids = new Set<string>();
  const byLevel = new Map<number, number>();

  for (const gp of HSK_GRAMMAR_LIBRARY) {
    assert.ok(!ids.has(gp.id), `Trùng mã ngữ pháp ${gp.id}`);
    ids.add(gp.id);
    byLevel.set(gp.level, (byLevel.get(gp.level) || 0) + 1);
    assert.ok(gp.keywords.length >= 1, `Thiếu keywords ở ${gp.id}`);
    assert.ok(gp.explanationVi.trim().length > 15, `Giải thích quá ngắn ở ${gp.id}`);
    assert.ok(gp.examples.length >= 2, `Cần ít nhất 2 ví dụ ở ${gp.id}`);
  }

  for (let lv = 1; lv <= 6; lv++) {
    assert.equal(byLevel.get(lv), 7, `HSK ${lv} phải có đúng 7 cấu trúc ngữ pháp`);
  }

  const baSearch = searchGrammarLibrary({ query: '把', level: 3 });
  assert.ok(baSearch.some((g) => g.keywords.includes('把')), 'Tìm kiếm 把 ở HSK 3 phải khớp');

  const viSearch = searchGrammarLibrary({ query: 'so sanh' });
  assert.ok(viSearch.some((g) => g.keywords.includes('比')), 'Tìm tiếng Việt không dấu phải khớp câu chữ 比');

  const linkedBa = findGrammarForWord('把');
  assert.ok(linkedBa.length >= 1 && linkedBa[0].keywords.includes('把'));

  const linkedSuiRan = findGrammarForWord('虽然');
  assert.ok(linkedSuiRan.length >= 1 && linkedSuiRan[0].keywords.includes('虽然'));

  const linkedBei = findGrammarForWord('被');
  assert.ok(linkedBei.length >= 1 && linkedBei[0].keywords.includes('被'));
});

test('Giai đoạn 4: Make Me a Hanzi manifest, dung lượng shard < 100 KB gzip, chiết tự & tra bộ thủ chính xác', async () => {
  const manifestPath = path.join(HANZI_DIR, 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'Thiếu public/dict/v2/hanzi/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as HanziDecompManifest;

  assert.equal(manifest.format, 'dondon-hanzi-v1');
  assert.equal(manifest.source.license, 'LGPL-3.0-or-later');
  assert.ok(manifest.charCount >= 9000, `Quá ít chữ Hán: ${manifest.charCount}`);
  assert.ok(manifest.radicalCount >= 250, `Quá ít bộ thủ: ${manifest.radicalCount}`);
  assert.ok(
    manifest.stats.maxFileGzipBytes < 100 * 1024,
    `Shard hanzi vượt 100 KB gzip: ${manifest.stats.maxFile} (${manifest.stats.maxFileGzipBytes} B)`
  );

  for (const [relPath, meta] of Object.entries(manifest.files)) {
    const full = path.join(HANZI_DIR, relPath);
    assert.ok(fs.existsSync(full), `Thiếu shard ${relPath}`);
    const buf = fs.readFileSync(full);
    const gz = zlib.gzipSync(buf, { level: 9 }).length;
    assert.ok(gz < 100 * 1024, `Shard ${relPath} gzip ${gz} B >= 100 KB`);
    const sha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    assert.equal(sha, meta.sha, `Sai checksum tại ${relPath}`);
  }

  const client = new HanziDecompClient({
    fetcher: createFsFetcher(HANZI_DIR),
    cache: new MemoryDictV2Cache(),
  });

  const hao = await client.getCharInfo('好');
  assert.ok(hao, 'Phải tìm thấy chữ 好');
  assert.equal(hao.strokeCount, 6);
  assert.equal(hao.radical, '女');
  assert.equal(hao.decomposition, '⿰女子');
  assert.match(describeIdsStructure(hao.decomposition), /Trái – Phải/);

  const dian = await client.getCharInfo('电');
  assert.ok(dian, 'Phải tìm thấy chữ 电');
  assert.equal(dian.strokeCount, 5);

  const radicals = await client.getRadicals();
  const waterRad = radicals.find((r) => r.r === '氵');
  assert.ok(waterRad, 'Bảng bộ thủ phải có bộ 氵');
  const groups = getCharsForRadical(waterRad);
  const allWaterChars = groups.flatMap((g) => g.chars);
  assert.ok(allWaterChars.includes('海'), 'Bộ 氵 phải chứa chữ 海');
  assert.ok(allWaterChars.includes('温'), 'Bộ 氵 phải chứa chữ 温');
});

test('Giai đoạn 4: Bộ tách từ đoạn văn ngoại tuyến (Forward Maximum Matching) chạy trên kho 127k v2', async () => {
  const v2Client = new DictionaryV2Client({
    fetcher: createFsFetcher(V2_DIR),
    cache: new MemoryDictV2Cache(),
  });

  const sample = '我每天用电脑学习汉语，希望以后工作一帆风顺。';
  const analyzed = await segmentChineseParagraph(sample, v2Client);

  const wordTexts = analyzed.tokens.filter((t) => t.isHanziWord).map((t) => t.text);
  assert.ok(wordTexts.includes('电脑'), `Phải tách được từ 电脑: ${wordTexts.join(' | ')}`);
  assert.ok(wordTexts.includes('学习'), `Phải tách được từ 学习: ${wordTexts.join(' | ')}`);
  assert.ok(wordTexts.includes('汉语'), `Phải tách được từ 汉语: ${wordTexts.join(' | ')}`);
  assert.ok(wordTexts.includes('一帆风顺'), `Phải tách được thành ngữ 一帆风顺: ${wordTexts.join(' | ')}`);

  const idiomToken = analyzed.tokens.find((t) => t.text === '一帆风顺');
  assert.ok(idiomToken?.entry, 'Thành ngữ 一帆风顺 phải tra được mục từ từ v2');
  assert.ok(idiomToken.entry.meaning.length > 0, 'Thành ngữ 一帆风顺 phải có nghĩa tiếng Việt');

  assert.ok(analyzed.pinyinLine.includes('diàn nǎo') || analyzed.pinyinLine.toLowerCase().includes('diàn'), 'Pinyin line phải có phiên âm');
  assert.ok(analyzed.knownWordCount >= 6, 'Phải nhận diện được ít nhất 6 từ trong câu');
});
