import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UPLOAD_CHUNK_BYTES,
  isGeminiFileName,
  openToken,
  sealToken,
  setGeminiUploadFetchForTesting,
  startResumableUpload,
  uploadChunk,
  waitForFileActive,
} from '../../../server/services/geminiFileUpload';

process.env.GEMINI_API_KEY = 'test-key-for-upload';

test('chuỗi niêm phong mở lại được, bị sửa hoặc hết hạn thì không', () => {
  const token = sealToken({ uploadUrl: 'https://generativelanguage.googleapis.com/u', size: 10, uid: 'u1' }, 1_000);
  assert.deepEqual(openToken(token, 2_000)?.uid, 'u1');
  assert.equal(openToken(token, 1_000 + 31 * 60_000), null);
  const tampered = token.slice(0, -4) + (token.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  assert.equal(openToken(tampered, 2_000), null);
  assert.equal(openToken('ngắn', 2_000), null);
  assert.equal(openToken(undefined), null);
});

test('chuỗi niêm phong đổi theo khóa API', () => {
  const token = sealToken({ a: 1 });
  process.env.GEMINI_API_KEY = 'khoa-khac';
  assert.equal(openToken(token), null);
  process.env.GEMINI_API_KEY = 'test-key-for-upload';
  assert.equal(openToken<{ a: number }>(token)?.a, 1);
});

test('tải lên từng phần theo giao thức resumable của Gemini', async () => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  setGeminiUploadFetchForTesting(async (input, init) => {
    const headers = Object.fromEntries(Object.entries((init?.headers || {}) as Record<string, string>));
    calls.push({ url: String(input), headers });
    if (headers['X-Goog-Upload-Command'] === 'start') {
      return new Response('{}', {
        status: 200,
        headers: { 'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=abc' },
      });
    }
    if (headers['X-Goog-Upload-Command'] === 'upload, finalize') {
      return Response.json({ file: { name: 'files/xyz-1', uri: 'https://g/files/xyz-1', mimeType: 'application/pdf' } });
    }
    if (String(input).endsWith('/v1beta/files/xyz-1')) return Response.json({ state: 'ACTIVE' });
    return new Response('', { status: 200 });
  });
  try {
    const url = await startResumableUpload({ displayName: 'de.pdf', size: UPLOAD_CHUNK_BYTES + 5, mimeType: 'application/pdf' });
    assert.match(url, /upload_id=abc/);
    assert.equal(calls[0].headers['X-Goog-Upload-Header-Content-Length'], String(UPLOAD_CHUNK_BYTES + 5));
    assert.equal(await uploadChunk(url, 0, Buffer.alloc(UPLOAD_CHUNK_BYTES), false), null);
    const file = await uploadChunk(url, UPLOAD_CHUNK_BYTES, Buffer.alloc(5), true);
    assert.equal(file?.name, 'files/xyz-1');
    assert.equal(calls[2].headers['X-Goog-Upload-Offset'], String(UPLOAD_CHUNK_BYTES));
    await waitForFileActive('files/xyz-1', 1_000, 10);
  } finally {
    setGeminiUploadFetchForTesting(null);
  }
});

test('từ chối phiên tải lên trỏ ra ngoài Gemini và tên file lạ', async () => {
  setGeminiUploadFetchForTesting(async () =>
    new Response('{}', { status: 200, headers: { 'x-goog-upload-url': 'https://evil.example/upload' } })
  );
  try {
    await assert.rejects(startResumableUpload({ displayName: 'a', size: 1, mimeType: 'application/pdf' }), /upload_start_failed/);
  } finally {
    setGeminiUploadFetchForTesting(null);
  }
  assert.equal(isGeminiFileName('files/abc-123'), true);
  assert.equal(isGeminiFileName('files/../models'), false);
  assert.equal(isGeminiFileName('corpora/x'), false);
});
