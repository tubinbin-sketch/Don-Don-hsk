/**
 * Tải file lớn lên Gemini Files API theo từng phần (resumable upload).
 * Trình duyệt gửi từng phần 4 MB qua máy chủ; máy chủ chuyển tiếp lên Gemini.
 * Đường dẫn phiên tải lên và tên file trên Gemini được niêm phong (AES-256-GCM)
 * trước khi trả cho trình duyệt, nên người dùng không đọc hay sửa được.
 */
import crypto from 'node:crypto';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com';
/**
 * Gemini nhận phần tải lên có kích thước là bội số của 256 KB.
 * Vercel Functions từ chối thân yêu cầu lớn hơn khoảng 4,5 MB (lỗi 413), nên mỗi phần là 4 MB.
 */
export const UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
const TOKEN_TTL_MS = 30 * 60_000;

type FetchLike = typeof fetch;
let fetchImpl: FetchLike = (...args) => fetch(...args);

export function setGeminiUploadFetchForTesting(f: FetchLike | null): void {
  fetchImpl = f ?? ((...args) => fetch(...args));
}

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') throw new Error('gemini_key_missing');
  return key;
}

let ephemeralProcessSealSecret: string | null = null;

function resolveSealSecret(): string {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return geminiKey;
  }
  const fallbackSecret =
    process.env.AI_GRADING_TOKEN_SECRET?.trim() ||
    process.env.ANTHROPIC_API_KEY?.trim() ||
    process.env.GROQ_API_KEY?.trim() ||
    process.env.RATE_LIMIT_HMAC_SECRET?.trim();
  if (fallbackSecret) {
    return fallbackSecret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('gemini_key_missing');
  }
  if (!ephemeralProcessSealSecret) {
    ephemeralProcessSealSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralProcessSealSecret;
}

function sealKey(): Buffer {
  return crypto.createHash('sha256').update(`hsk-upload-token:${resolveSealSecret()}`).digest();
}

/** Niêm phong dữ liệu thành chuỗi base64url có hạn dùng. */
export function sealToken(
  payload: Record<string, unknown>,
  now = Date.now(),
  ttlMs = TOKEN_TTL_MS
): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', sealKey(), iv);
  const body = Buffer.from(JSON.stringify({ ...payload, exp: now + ttlMs }), 'utf8');
  const enc = Buffer.concat([cipher.update(body), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

/** Mở chuỗi niêm phong. Trả về null khi sai, bị sửa hoặc hết hạn. */
export function openToken<T extends Record<string, unknown>>(
  token: unknown,
  now = Date.now(),
  maxLength = 4096
): T | null {
  if (typeof token !== 'string' || token.length < 40 || token.length > maxLength) return null;
  try {
    const raw = Buffer.from(token, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', sealKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    const data = JSON.parse(json) as T & { exp?: number };
    if (typeof data.exp !== 'number' || data.exp < now) return null;
    return data;
  } catch {
    return null;
  }
}

export interface UploadSession {
  uploadUrl: string;
  size: number;
  mimeType: string;
  uid: string;
}

export interface UploadedFile {
  name: string;
  uri: string;
  mimeType: string;
  uid: string;
}

export async function startResumableUpload(params: {
  displayName: string;
  size: number;
  mimeType: string;
}): Promise<string> {
  const res = await fetchImpl(`${GEMINI_BASE}/upload/v1beta/files`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey(),
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(params.size),
      'X-Goog-Upload-Header-Content-Type': params.mimeType,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: params.displayName.slice(0, 120) } }),
  });
  const url = res.headers.get('x-goog-upload-url');
  if (!res.ok || !url || !url.startsWith(`${GEMINI_BASE}/`)) {
    throw new Error(`upload_start_failed_${res.status}`);
  }
  return url;
}

/** Gửi một phần. Phần cuối (finalize) trả về thông tin file trên Gemini. */
export async function uploadChunk(
  uploadUrl: string,
  offset: number,
  chunk: Buffer,
  finalize: boolean
): Promise<{ name: string; uri: string; mimeType: string } | null> {
  const res = await fetchImpl(uploadUrl, {
    method: 'POST',
    headers: {
      'X-Goog-Upload-Command': finalize ? 'upload, finalize' : 'upload',
      'X-Goog-Upload-Offset': String(offset),
      'Content-Length': String(chunk.length),
    },
    body: new Uint8Array(chunk),
  });
  if (!res.ok) throw new Error(`upload_chunk_failed_${res.status}`);
  if (!finalize) return null;
  const data = (await res.json().catch(() => ({}))) as { file?: { name?: string; uri?: string; mimeType?: string } };
  const f = data.file;
  if (!f?.name || !f.uri) throw new Error('upload_finalize_missing_file');
  return { name: f.name, uri: f.uri, mimeType: f.mimeType || '' };
}

/** Chờ Gemini xử lý xong file (trạng thái ACTIVE). */
export function isGeminiFileName(name: unknown): name is string {
  return typeof name === 'string' && /^files\/[a-z0-9-]{1,80}$/.test(name);
}

export async function waitForFileActive(name: string, timeoutMs = 20_000, pollMs = 1_500): Promise<void> {
  if (!isGeminiFileName(name)) throw new Error('bad_file_name');
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const res = await fetchImpl(`${GEMINI_BASE}/v1beta/${name}`, { headers: { 'x-goog-api-key': apiKey() } });
    const data = (await res.json().catch(() => ({}))) as { state?: string };
    if (data.state === 'ACTIVE') return;
    if (data.state === 'FAILED') throw new Error('file_processing_failed');
    if (Date.now() + pollMs > deadline) throw new Error('file_processing_timeout');
    await new Promise((r) => setTimeout(r, pollMs));
  }
}

/** Xóa file trên Gemini sau khi đọc xong. Lỗi thì bỏ qua: Gemini tự xóa sau 48 giờ. */
export async function deleteGeminiFile(name: string): Promise<void> {
  if (!isGeminiFileName(name)) return;
  try {
    await fetchImpl(`${GEMINI_BASE}/v1beta/${name}`, {
      method: 'DELETE',
      headers: { 'x-goog-api-key': apiKey() },
    });
  } catch {
    // bỏ qua
  }
}
