/**
 * Đọc file ZIP ngay trong trình duyệt, không cần thư viện.
 * Hỗ trợ file lưu thẳng (stored) và nén deflate, là hai kiểu mà Windows, macOS và 7-Zip dùng mặc định.
 */

export interface ZipEntry {
  name: string;
  blob: Blob;
}

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;

export function isZipFile(file: { name: string; type: string }): boolean {
  return /\.zip$/i.test(file.name) || /zip/.test(file.type);
}

export function isAudioName(name: string): boolean {
  return AUDIO_EXT.test(name);
}

export function audioMimeType(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/ogg',
    flac: 'audio/flac',
  };
  return map[ext || ''] || 'application/octet-stream';
}

async function readBytes(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  try {
    // Không có cờ UTF-8 thì vẫn thử UTF-8 (macOS, 7-Zip) và báo lỗi nếu không đúng.
    return new TextDecoder('utf-8', { fatal: !utf8Flag }).decode(bytes);
  } catch {
    // Tên không phải UTF-8 (ZIP cũ trên Windows): giữ ký tự ASCII để vẫn ghép được theo số đề.
    return Array.from(bytes, (b) => (b < 128 ? String.fromCharCode(b) : '_')).join('');
  }
}

/** Liệt kê và giải nén các file trong ZIP. `filter` chọn file theo tên (đường dẫn trong ZIP). */
export async function readZipEntries(zip: Blob, filter: (name: string) => boolean = () => true): Promise<ZipEntry[]> {
  // Bản ghi cuối thư mục (EOCD) nằm trong 64 KB + 22 byte cuối file.
  const tailStart = Math.max(0, zip.size - 65_557);
  const tail = await readBytes(zip, tailStart, zip.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('File không phải ZIP hợp lệ.');
  const count = tail.getUint16(eocd + 10, true);
  const dirSize = tail.getUint32(eocd + 12, true);
  const dirOffset = tail.getUint32(eocd + 16, true);
  if (dirOffset === 0xffffffff || count === 0xffff) throw new Error('File ZIP quá lớn (ZIP64) chưa được hỗ trợ.');

  const dir = await readBytes(zip, dirOffset, dirOffset + dirSize);
  const out: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= dir.byteLength; i++) {
    if (dir.getUint32(p, true) !== CENTRAL_SIG) break;
    const flags = dir.getUint16(p + 8, true);
    const method = dir.getUint16(p + 10, true);
    const compressedSize = dir.getUint32(p + 20, true);
    const nameLen = dir.getUint16(p + 28, true);
    const extraLen = dir.getUint16(p + 30, true);
    const commentLen = dir.getUint16(p + 32, true);
    const localOffset = dir.getUint32(p + 42, true);
    const nameBytes = new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLen);
    const name = decodeName(nameBytes, (flags & 0x800) !== 0);
    p += 46 + nameLen + extraLen + commentLen;

    const isDir = name.endsWith('/');
    const hidden = name.startsWith('__MACOSX/') || /(^|\/)\._/.test(name);
    if (isDir || hidden || !filter(name)) continue;
    if (flags & 0x1) throw new Error(`File "${name}" trong ZIP có mật khẩu.`);

    const local = await readBytes(zip, localOffset, localOffset + 30);
    if (local.getUint32(0, true) !== LOCAL_SIG) continue;
    const dataStart = localOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    const raw = zip.slice(dataStart, dataStart + compressedSize);

    let blob: Blob;
    if (method === 0) {
      blob = raw;
    } else if (method === 8) {
      const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      blob = await new Response(stream).blob();
    } else {
      continue; // kiểu nén khác (hiếm): bỏ qua
    }
    out.push({ name, blob });
  }
  return out;
}

/** Lấy các file nghe trong ZIP, tên file là tên cuối của đường dẫn, sắp theo tên. */
export async function extractAudioFromZip(zip: Blob): Promise<File[]> {
  const entries = await readZipEntries(zip, isAudioName);
  return entries
    .map((e) => {
      const base = e.name.split('/').pop() || e.name;
      return new File([e.blob], base, { type: audioMimeType(base) });
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
}
