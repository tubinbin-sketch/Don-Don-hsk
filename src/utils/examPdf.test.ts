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
