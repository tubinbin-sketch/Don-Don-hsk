import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { extractAudioFromZip, isZipFile, readZipEntries } from '../zipReader';

/** Tạo một file ZIP nhỏ: mỗi phần tử là [tên, nội dung, nén deflate hay không]. */
function makeZip(files: [string, string, boolean][]): Blob {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text, deflate] of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.from(text, 'utf8');
    const data = deflate ? zlib.deflateRawSync(raw) : raw;
    const crc = zlib.crc32 ? zlib.crc32(raw) : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc >>> 0, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc >>> 0, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(dir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Blob([Buffer.concat([...locals, dir, eocd])]);
}

test('đọc file lưu thẳng và file nén deflate', async () => {
  const zip = makeZip([
    ['a.txt', 'xin chào', false],
    ['thư mục/b.txt', '你好'.repeat(50), true],
  ]);
  const entries = await readZipEntries(zip);
  assert.deepEqual(entries.map((e) => e.name), ['a.txt', 'thư mục/b.txt']);
  assert.equal(await entries[0].blob.text(), 'xin chào');
  assert.equal(await entries[1].blob.text(), '你好'.repeat(50));
});

test('chỉ lấy file nghe, bỏ thư mục rác của macOS, sắp theo số', async () => {
  const zip = makeZip([
    ['HSK1/de 10.mp3', 'x', true],
    ['HSK1/de 2.mp3', 'y', false],
    ['HSK1/readme.pdf', 'z', false],
    ['__MACOSX/HSK1/._de 2.mp3', 'm', false],
  ]);
  const files = await extractAudioFromZip(zip);
  assert.deepEqual(files.map((f) => f.name), ['de 2.mp3', 'de 10.mp3']);
  assert.equal(files[0].type, 'audio/mpeg');
});

test('nhận ra file ZIP và báo lỗi file hỏng', async () => {
  assert.equal(isZipFile({ name: 'nghe.ZIP', type: '' }), true);
  assert.equal(isZipFile({ name: 'a.mp3', type: 'audio/mpeg' }), false);
  await assert.rejects(readZipEntries(new Blob(['not a zip'])), /không phải ZIP/);
});
