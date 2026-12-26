import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  DictionaryV2Client,
  MemoryDictV2Cache,
  type DictV2Fetcher,
} from '../dictionaryV2Client';
import {
  buildStableWordId,
  fnv1a32Utf8,
  getEntryShardPath,
  normalizeNumericPinyin,
  type DictV2Manifest,
  type RawV2Entry,
} from '../dictionaryV2Types';
import { mergeHskAndV2Hits } from '../dictionaryClient';
import {
  findSrsRecordForHanzi,
  quickAddWordToPersonalFlashcards,
} from '../unifiedVocab';
import { loadStoredSrsRecords } from '../hskStudyHelpers';

const DICT_V2_DIR = path.resolve(process.cwd(), 'public/dict/v2');
const MAX_GZIP_BYTES = 100 * 1024;

function createFsFetcher(rootDir: string): DictV2Fetcher {
  return async (relativePath: string) => {
    const full = path.join(rootDir, relativePath);
    const content = await fs.promises.readFile(full, 'utf8');
    return JSON.parse(content);
  };
}

function readManifest(): DictV2Manifest {
  const raw = fs.readFileSync(path.join(DICT_V2_DIR, 'manifest.json'), 'utf8');
  return JSON.parse(raw) as DictV2Manifest;
}

test('manifest.json hợp lệ, có >120.000 mục từ và ghi đủ 4 nguồn mở có giấy phép', () => {
  const manifest = readManifest();
  assert.equal(manifest.format, 'dondon-dict-v2');
  assert.ok(manifest.version.startsWith('2.0.0-'), `version=${manifest.version}`);
  assert.ok(manifest.entryCount > 120_000, `entryCount=${manifest.entryCount} phải > 120.000`);
  assert.equal(manifest.hashAlgo, 'fnv1a32');
  assert.ok(manifest.checksum.length === 64, 'phải có SHA-256 checksum tổng thể');

  const sourceNames = manifest.sources.map((s) => s.name);
  assert.ok(sourceNames.some((n) => n.includes('CVDICT')), 'thiếu nguồn CVDICT');
  assert.ok(sourceNames.some((n) => n.includes('CC-CEDICT')), 'thiếu nguồn CC-CEDICT');
  assert.ok(sourceNames.some((n) => n.includes('complete-hsk-vocabulary')), 'thiếu nguồn HSK');
  assert.ok(sourceNames.some((n) => n.includes('hanviet-pinyin-wordlist')), 'thiếu nguồn Hán Việt');
  assert.ok(manifest.license.includes('CC BY-SA 4.0'), 'thiếu khai báo CC BY-SA 4.0');
});

test('mọi shard mục từ và shard chỉ mục đều < 100 KB khi gzip và khớp checksum', () => {
  const manifest = readManifest();
  const manifestBuf = fs.readFileSync(path.join(DICT_V2_DIR, 'manifest.json'));
  const manifestGz = zlib.gzipSync(manifestBuf, { level: 6 }).length;
  assert.ok(
    manifestGz < MAX_GZIP_BYTES,
    `manifest.json gzip=${manifestGz} bytes vượt 100 KB`
  );

  const fileEntries = Object.entries(manifest.files);
  assert.ok(fileEntries.length > 500, `phải có nhiều shard nhỏ, hiện có ${fileEntries.length}`);

  let maxGz = 0;
  let maxFile = '';
  for (const [relPath, meta] of fileEntries) {
    const full = path.join(DICT_V2_DIR, relPath);
    assert.ok(fs.existsSync(full), `thiếu file ${relPath}`);
    const buf = fs.readFileSync(full);
    assert.equal(buf.length, meta.b, `kích thước raw sai ở ${relPath}`);
    const sha16 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    assert.equal(sha16, meta.sha, `checksum sai ở ${relPath}`);
    const gzLen = zlib.gzipSync(buf, { level: 6 }).length;
    if (gzLen > maxGz) {
      maxGz = gzLen;
      maxFile = relPath;
    }
    assert.ok(
      gzLen < MAX_GZIP_BYTES,
      `${relPath} có kích thước gzip ${gzLen} bytes (>= 100 KB)`
    );
  }
  assert.ok(maxGz < MAX_GZIP_BYTES, `file lớn nhất ${maxFile} = ${maxGz} bytes`);
});

test('toàn bộ >120.000 mục từ: 0 trùng wordId, mọi mục đều có pinyin + >=1 nghĩa và khớp hàm băm FNV-1a', () => {
  const manifest = readManifest();
  const seenIds = new Set<string>();
  let totalEntries = 0;

  for (let i = 0; i < manifest.shards.entries.count; i++) {
    const relPath = `shards/e-${String(i).padStart(manifest.shards.entries.pad, '0')}.json`;
    const shard = JSON.parse(
      fs.readFileSync(path.join(DICT_V2_DIR, relPath), 'utf8')
    ) as Record<string, RawV2Entry>;

    for (const [key, entry] of Object.entries(shard)) {
      totalEntries++;
      assert.equal(key, entry.id, `shard key phải khớp entry.id: ${key}`);
      assert.ok(!seenIds.has(entry.id), `trùng wordId: ${entry.id}`);
      seenIds.add(entry.id);

      assert.equal(
        entry.id,
        `${entry.s}|${entry.pyn}`,
        `wordId phải theo định dạng simplified|numericPinyin: ${entry.id}`
      );
      assert.ok(entry.s.length > 0, `thiếu chữ giản thể ở ${entry.id}`);
      assert.ok(entry.py.length > 0, `thiếu pinyin có dấu ở ${entry.id}`);
      assert.ok(entry.pyn.length > 0, `thiếu pinyin số ở ${entry.id}`);

      const hasMeaning =
        (Array.isArray(entry.vi) && entry.vi.length > 0) ||
        (Array.isArray(entry.en) && entry.en.length > 0);
      assert.ok(hasMeaning, `mục từ ${entry.id} không có nghĩa tiếng Việt hoặc tiếng Anh`);

      // Xác minh hàm băm TypeScript đặt đúng vào cùng shard với Python
      const expectedPath = getEntryShardPath(entry.id, manifest.shards.entries);
      assert.equal(
        expectedPath,
        relPath,
        `FNV-1a TS lệch shard cho ${entry.id}: TS=${expectedPath} vs Py=${relPath}`
      );
    }
  }

  assert.equal(totalEntries, manifest.entryCount, 'tổng mục từ trong shard phải bằng manifest.entryCount');
  assert.ok(totalEntries > 120_000, `tổng mục từ=${totalEntries} phải > 120.000`);
});

test('tra mẫu thực tế: 你好, 一帆风顺, 电脑, tra ngược Việt→Trung "máy tính" và tiếng Anh "computer"', async () => {
  const cache = new MemoryDictV2Cache();
  const client = new DictionaryV2Client({
    fetcher: createFsFetcher(DICT_V2_DIR),
    cache,
  });

  // 1. 你好
  const nihaoHits = await client.search('你好', { limit: 10 });
  assert.ok(nihaoHits.length > 0, 'phải tìm thấy 你好');
  assert.equal(nihaoHits[0].entry.hanzi, '你好');
  assert.equal(nihaoHits[0].entry.wordId, '你好|ni3 hao3');
  assert.ok(nihaoHits[0].entry.pinyin.includes('nǐ'), `pinyin=${nihaoHits[0].entry.pinyin}`);
  assert.ok((nihaoHits[0].entry.meaningsVi?.length || 0) > 0, '你好 phải có nghĩa tiếng Việt');
  assert.ok((nihaoHits[0].entry.meaningsEn?.length || 0) > 0, '你好 phải có nghĩa tiếng Anh');

  // 2. 一帆风顺 (thành ngữ 4 chữ ngoài HSK 1-6)
  const idiomHits = await client.search('一帆风顺', { limit: 10 });
  assert.ok(idiomHits.length > 0, 'phải tìm thấy thành ngữ 一帆风顺');
  assert.equal(idiomHits[0].entry.hanzi, '一帆风顺');
  assert.equal(idiomHits[0].entry.wordId, '一帆风顺|yi1 fan1 feng1 shun4');
  assert.ok(idiomHits[0].entry.traditional === '一帆風順', 'phải có chữ phồn thể 一帆風順');
  assert.ok((idiomHits[0].entry.meaningsVi?.length || 0) > 0, '一帆风顺 phải có nghĩa tiếng Việt');
  assert.ok((idiomHits[0].entry.meaningsEn?.length || 0) > 0, '一帆风顺 phải có nghĩa tiếng Anh');

  // 3. 电脑 (lượng từ CL:, HSK 2.0 & 3.0, nghĩa Việt & Anh)
  const compHits = await client.search('电脑', { limit: 10 });
  assert.ok(compHits.length > 0, 'phải tìm thấy 电脑');
  const comp = compHits[0].entry;
  assert.equal(comp.hanzi, '电脑');
  assert.equal(comp.wordId, '电脑|dian4 nao3');
  assert.equal(comp.traditional, '電腦');
  assert.equal(comp.hsk2, 1);
  assert.equal(comp.hsk3, 1);
  assert.ok(
    (comp.classifiers || []).some((c) => c.hanzi === '台'),
    `电脑 phải có lượng từ 台, thực tế=${JSON.stringify(comp.classifiers)}`
  );
  assert.ok(
    (comp.meaningsVi || []).some((m) => m.toLowerCase().includes('máy tính')),
    `电脑 phải có nghĩa "máy tính", thực tế=${JSON.stringify(comp.meaningsVi)}`
  );

  // 4. Tra bằng phồn thể 電腦
  const tradEntry = await client.lookupExactByHanzi('電腦');
  assert.equal(tradEntry?.hanzi, '电脑');

  // 5. Tra bằng pinyin không dấu & pinyin số
  const pyHits = await client.search('yifanfengshun', { limit: 5 });
  assert.equal(pyHits[0]?.entry.hanzi, '一帆风顺');
  const pyNumHits = await client.search('dian4 nao3', { limit: 5 });
  assert.equal(pyNumHits[0]?.entry.hanzi, '电脑');

  // 6. Tra ngược Việt → Trung: "máy tính" phải trả về 电脑 trong top kết quả
  const reverseVi = await client.search('máy tính', { limit: 15 });
  assert.ok(
    reverseVi.slice(0, 8).some((h) => h.entry.hanzi === '电脑'),
    `tra ngược "máy tính" phải có 电脑 trong top 8, nhận được: ${reverseVi
      .slice(0, 8)
      .map((h) => h.entry.hanzi)
      .join(', ')}`
  );

  // 7. Tra ngược Anh → Trung: "computer" phải trả về 电脑
  const reverseEn = await client.search('computer', { limit: 15 });
  assert.ok(
    reverseEn.slice(0, 8).some((h) => h.entry.hanzi === '电脑'),
    `tra "computer" phải có 电脑 trong top 8, nhận được: ${reverseEn
      .slice(0, 8)
      .map((h) => h.entry.hanzi)
      .join(', ')}`
  );

  // 8. Độ trễ truy vấn khi đã cache phải < 100 ms
  const queries = ['你好', '一帆风顺', '电脑', 'máy tính', 'computer', 'yifanfengshun'];
  for (const q of queries) {
    const start = performance.now();
    const res = await client.search(q, { limit: 15 });
    const elapsed = performance.now() - start;
    assert.ok(res.length > 0, `cached query "${q}" phải có kết quả`);
    assert.ok(
      elapsed < 100,
      `truy vấn đã cache "${q}" mất ${elapsed.toFixed(2)} ms (vượt ngưỡng 100 ms)`
    );
  }
});

test('cache tự dọn phiên bản cũ khi manifest.version thay đổi', async () => {
  const cache = new MemoryDictV2Cache();
  await cache.set('2.0.0-oldversion:shards/e-000.json', { stale: true });
  await cache.set('2.0.0-newversion:shards/e-000.json', { fresh: true });
  await cache.purgeOtherVersions('2.0.0-newversion:');

  assert.equal(await cache.get('2.0.0-oldversion:shards/e-000.json'), undefined);
  assert.deepEqual(await cache.get('2.0.0-newversion:shards/e-000.json'), { fresh: true });
});

test('khóa ổn định wordId dùng chung với Flashcard/SRS chống tạo bản sao trùng lặp', () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = globalThis;
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as unknown as Storage;

  assert.equal(normalizeNumericPinyin('Lü4  shi1'), 'lu:4 shi1');
  assert.equal(buildStableWordId('一帆风顺', 'yi1 fan1 feng1 shun4'), '一帆风顺|yi1 fan1 feng1 shun4');
  assert.equal(fnv1a32Utf8('hello'), 0x4f9f2cab);

  const added1 = quickAddWordToPersonalFlashcards(
    {
      hanzi: '一帆风顺',
      wordId: '一帆风顺|yi1 fan1 feng1 shun4',
      numericPinyin: 'yi1 fan1 feng1 shun4',
      pinyin: 'yī fān fēng shùn',
      hanViet: 'nhất phàm phong thuận',
      meaning: 'thuận buồm xuôi gió',
      hskLevel: 'Từ điển mở rộng',
    },
    [],
    undefined,
    'test-v2-user'
  );
  assert.equal(added1.srsKey, '一帆风顺|yi1 fan1 feng1 shun4');
  assert.equal(added1.alreadyInSrs, false);

  // Lưu lại cùng từ một lần nữa: không tạo bản ghi thứ 2
  const added2 = quickAddWordToPersonalFlashcards(
    {
      hanzi: '一帆风顺',
      wordId: '一帆风顺|yi1 fan1 feng1 shun4',
      pinyin: 'yī fān fēng shùn',
      meaning: 'thuận buồm xuôi gió',
    },
    [],
    undefined,
    'test-v2-user'
  );
  assert.equal(added2.alreadyInSrs, true);
  assert.equal(added2.srsKey, '一帆风顺|yi1 fan1 feng1 shun4');

  const records = loadStoredSrsRecords([], 'test-v2-user');
  const matching = Object.values(records).filter((r) => r.hanzi === '一帆风顺');
  assert.equal(matching.length, 1, 'không được tạo từ trùng trong SRS');
  assert.ok(findSrsRecordForHanzi('一帆风顺', [], records, '一帆风顺|yi1 fan1 feng1 shun4'));

  // Gộp kết quả HSK + v2 không bị trùng
  const merged = mergeHskAndV2Hits(
    [
      {
        entry: {
          hanzi: '电脑',
          pinyin: 'diàn nǎo',
          hanViet: 'điện não',
          level: 1,
          meaning: 'máy tính',
          pos: ['n'],
          radical: '曰',
          frequency: 946,
          traditional: '電腦',
        },
        score: 1000,
        matchedOn: 'hanzi',
      },
    ],
    [
      {
        entry: {
          hanzi: '电脑',
          pinyin: 'diàn nǎo',
          hanViet: 'điện não',
          level: 1,
          meaning: 'máy tính',
          pos: ['n'],
          radical: '曰',
          frequency: 946,
          traditional: '電腦',
          wordId: '电脑|dian4 nao3',
          numericPinyin: 'dian4 nao3',
          meaningsEn: ['computer'],
          classifiers: [{ hanzi: '台', pinyin: 'tái' }],
          hsk2: 1,
          hsk3: 1,
          source: 'v2',
        },
        score: 12000,
        matchedOn: 'hanzi',
      },
    ]
  );
  assert.equal(merged.length, 1, 'mergeHskAndV2Hits không được nhân đôi 电脑');
  assert.equal(merged[0].entry.wordId, '电脑|dian4 nao3');
  assert.deepEqual(merged[0].entry.meaningsEn, ['computer']);
  assert.equal(merged[0].entry.hsk2, 1);
});

test('a cold offline lookup can retry in the same tab and share simultaneous requests', async () => {
  let calls = 0;
  const client = new DictionaryV2Client({
    cache: new MemoryDictV2Cache(),
    fetcher: async () => {
      if (++calls === 1) throw new Error('offline');
      return readManifest();
    },
  });
  assert.deepEqual(await Promise.all([client.getManifest(), client.getManifest()]), [null, null]);
  assert.equal(calls, 1);
  const [first, second] = await Promise.all([client.getManifest(), client.getManifest()]);
  assert.ok(first?.version);
  assert.equal(first, second);
  assert.equal(await client.getManifest(), first);
  assert.equal(calls, 2);
});

test('partial lookup alerts each caller and recovers without a reload', async () => {
  const fetchFile = createFsFetcher(DICT_V2_DIR);
  let offline = true;
  const client = new DictionaryV2Client({ fetcher: async path => {
    if (offline && path !== 'manifest.json') throw new Error('offline');
    return fetchFile(path);
  } });
  const lookup = async (query: string) => {
    let partial = false;
    const hits = await client.search(query, { onIncomplete: () => { partial = true; } });
    return { hits, partial };
  };
  const failures = await Promise.all(['学习', '学习', 'xue xi', 'học tập'].map(lookup));
  assert.ok(failures.every(r => r.partial));
  offline = false;
  const recovered = await lookup('学习');
  assert.equal(recovered.partial, false);
  assert.ok(recovered.hits.some(h => h.entry.hanzi === '学习'));
  assert.equal((await lookup('zzzzzzzzzz')).partial, false);
});
