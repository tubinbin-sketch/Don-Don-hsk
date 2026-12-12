import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { openExamPdf } from './examPdf';

test('manual upload keeps the complete PDF by default and preserves custom inclusive slices', async () => {
  const src = await PDFDocument.create();
  for (let i = 1; i <= 8; i++) src.addPage([100 + i, 200]);
  const original = new Blob([await src.save() as BlobPart], { type: 'application/pdf' });
  const pdf = await openExamPdf(original);
  assert.equal(pdf.pageCount, 8);
  assert.equal(await pdf.slice(1, pdf.pageCount), original);
  const sliced = await PDFDocument.load(await (await pdf.slice(2, 4)).arrayBuffer());
  assert.deepEqual(sliced.getPages().map((page) => page.getWidth()), [102, 103, 104]);
  for (const [from, to] of [[4, 2], [1, 9], [0, 8], [1, 1.5]]) {
    await assert.rejects(pdf.slice(from, to), /Khoảng trang/);
  }
});

// A pypdf-generated two-page fixture for each protection type (no user documents).
const permissionsPdf = 'JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPDMzMjU0NzY5MWQ+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMgovS2lkcyBbIDQgMCBSIDUgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCAyMTAgMjk3IF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNSAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgMjExIDI5NyBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjYgMCBvYmoKPDwKL1YgMgovUiAzCi9MZW5ndGggMTI4Ci9QIDQKL0ZpbHRlciAvU3RhbmRhcmQKL08gPDBmOThkZmI1MmUxOTQ3ODYzYzcyYTAyMzUzYjlmYzg4N2QyMTg5YmFmZjJiYWRjNzc0MDZhNjZlNTYyZTAyN2U+Ci9VIDxiZjFlYzk3MTI2Yjg1NTY3NjIyM2M3Mjc2ZjhmMWQ4ZDI4YmY0ZTVlNGU3NThhNDE2NDAwNGU1NmZmZmEwMTA4Pgo+PgplbmRvYmoKeHJlZgowIDcKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDE1IDAwMDAwIG4gCjAwMDAwMDAwNTkgMDAwMDAgbiAKMDAwMDAwMDEyNCAwMDAwMCBuIAowMDAwMDAwMTczIDAwMDAwIG4gCjAwMDAwMDAyNjcgMDAwMDAgbiAKMDAwMDAwMDM2MSAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDcKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDM4Mzg2MjYxNjQzOTMzMzMzNzMzMzgzNTM3MzU2MzM3MzgzODY0NjIzNjY1Mzk2NDM0MzE2NjM5MzE2NDM3Mzg+IDwzODM4NjI2MTY0MzkzMzMzMzczMzM4MzUzNzM1NjMzNzM4Mzg2NDYyMzY2NTM5NjQzNDMxNjYzOTMxNjQzNzM4PiBdCi9FbmNyeXB0IDYgMCBSCj4+CnN0YXJ0eHJlZgo1NjcKJSVFT0YK';
const passwordPdf = 'JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPDA5MjQ3NTZiYzE+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMgovS2lkcyBbIDQgMCBSIDUgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCAyMTAgMjk3IF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNSAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgMjExIDI5NyBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjYgMCBvYmoKPDwKL1YgMgovUiAzCi9MZW5ndGggMTI4Ci9QIDQKL0ZpbHRlciAvU3RhbmRhcmQKL08gPDUzNDJlMjlmNGQwM2EzYWIyMTVhNTEzYmYyMGQ4ODBhMTI2Yjg5NDI3OWJjNjk0NjUzMjQyMTkwODRhZDAzM2E+Ci9VIDwxMTNkZGI5N2Y2NGZlZTlhNmNiYWQ3MGIzMGU5OTUyZDI4YmY0ZTVlNGU3NThhNDE2NDAwNGU1NmZmZmEwMTA4Pgo+PgplbmRvYmoKeHJlZgowIDcKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDE1IDAwMDAwIG4gCjAwMDAwMDAwNTkgMDAwMDAgbiAKMDAwMDAwMDEyNCAwMDAwMCBuIAowMDAwMDAwMTczIDAwMDAwIG4gCjAwMDAwMDAyNjcgMDAwMDAgbiAKMDAwMDAwMDM2MSAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDcKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDM4Mzg2MjYxNjQzOTMzMzMzNzMzMzgzNTM3MzU2MzM3MzgzODY0NjIzNjY1Mzk2NDM0MzE2NjM5MzE2NDM3Mzg+IDwzODM4NjI2MTY0MzkzMzMzMzczMzM4MzUzNzM1NjMzNzM4Mzg2NDYyMzY2NTM5NjQzNDMxNjYzOTMxNjQzNzM4PiBdCi9FbmNyeXB0IDYgMCBSCj4+CnN0YXJ0eHJlZgo1NjcKJSVFT0YK';

test('protected PDFs keep the original bytes for personal exams but cannot be sliced or shared', async () => {
  for (const fixture of [permissionsPdf, passwordPdf]) {
    const original = new Blob([Buffer.from(fixture, 'base64')], { type: 'application/pdf' });
    const personal = await openExamPdf(original, { keepProtectedOriginal: true });
    assert.equal(personal.pageCount, 2);
    assert.equal(personal.protected, true);
    assert.equal(await personal.slice(1, 2), original);
    await assert.rejects(personal.slice(1, 1), /Không thể tách trang/);
    await assert.rejects(openExamPdf(original), /PDF có bảo vệ/);
  }
});
