import { createWorker, OEM, PSM } from 'tesseract.js';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import modelUrl from '@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz?url';

/** All three assets are served from our origin. No photograph is sent to a server. */
export async function recognizeChinese(bitmap: ImageBitmap, signal: AbortSignal) {
  const maxDimension = 1900;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Không tạo được khung nhận chữ.');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const langPath = new URL('.', new URL(modelUrl, window.location.href)).href;
  signal.throwIfAborted();
  const worker = await createWorker('chi_sim', OEM.LSTM_ONLY, {
    langPath, workerPath, corePath, workerBlobURL: false, cacheMethod: 'none',
    errorHandler: () => { /* The rejected operation is handled by the upload panel. */ },
  });
  const stop = () => { void worker.terminate(); };
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    let { data } = await worker.recognize(canvas);
    // Very large print is sometimes segmented into radicals. Retry at half size on low confidence.
    if (data.confidence < 75 && canvas.width > 280 && !signal.aborted) {
      canvas.width = Math.floor(canvas.width / 2);
      canvas.height = Math.max(1, Math.floor(canvas.height / 2));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const retry = await worker.recognize(canvas);
      if (retry.data.confidence > data.confidence) data = retry.data;
    }
    return data.text.trim();
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
  }
}
