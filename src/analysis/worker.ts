import type { Raster } from '../vision/raster';
import { analyzeRaster, type AnalysisOutput, type Progress } from './pipeline';

export type WorkerRequest = { bitmap: ImageBitmap } | { raster: Raster };
export type WorkerResponse =
  | { type: 'progress'; progress: Progress }
  | { type: 'done'; output: AnalysisOutput }
  | { type: 'error'; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const send = (message: WorkerResponse) => scope.postMessage(message);

function readBitmap(bitmap: ImageBitmap): Raster {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser could not read the image pixels.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, bitmap.width, bitmap.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  try {
    const raster = 'bitmap' in event.data ? readBitmap(event.data.bitmap) : event.data.raster;
    send({ type: 'done', output: analyzeRaster(raster, (progress) => send({ type: 'progress', progress })) });
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : 'Analysis failed.' });
  }
};
