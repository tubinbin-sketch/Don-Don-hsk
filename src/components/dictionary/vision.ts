import * as tf from '@tensorflow/tfjs';
import { objectWords } from './objectLabels';

let loading: Promise<tf.LayersModel> | undefined;
export async function identify(canvas: HTMLCanvasElement) {
  loading ??= tf.loadLayersModel('/vision/mobilenet-050.json').catch(error => {
    loading = undefined;
    throw error;
  });
  const model = await loading;
  const output = tf.tidy(() => {
    const pixels = tf.browser.fromPixels(canvas).toFloat().div(127.5).sub(1).expandDims();
    return model.predict(pixels) as tf.Tensor;
  });
  try { return objectWords(await output.data()); }
  finally { output.dispose(); }
}
