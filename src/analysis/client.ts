import type { Raster } from '../vision/raster';
import type { AnalysisOutput, Progress } from './pipeline';
import type { WorkerRequest, WorkerResponse } from './worker';

export class AnalysisCancelled extends Error {
  constructor() {
    super('Analysis cancelled.');
    this.name = 'AnalysisCancelled';
  }
}

function readOnMainThread(bitmap: ImageBitmap): Raster {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser could not read the image pixels.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** Runs one analysis in its own worker. Aborting terminates the worker immediately. */
export async function analyzeImage(blob: Blob, onProgress: (progress: Progress) => void, signal: AbortSignal): Promise<AnalysisOutput> {
  const bitmap = await createImageBitmap(blob);
  if (signal.aborted) throw new AnalysisCancelled();
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<AnalysisOutput>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new AnalysisCancelled()), { once: true });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        if (message.type === 'progress') onProgress(message.progress);
        else if (message.type === 'done') resolve(message.output);
        else reject(new Error(message.message));
      };
      worker.onerror = () => reject(new Error('The analysis worker stopped unexpectedly. The image may be too large for this device.'));
      if (typeof OffscreenCanvas !== 'undefined') {
        worker.postMessage({ bitmap } satisfies WorkerRequest, [bitmap]);
      } else {
        const raster = readOnMainThread(bitmap);
        worker.postMessage({ raster: { width: raster.width, height: raster.height, data: raster.data } } satisfies WorkerRequest, [raster.data.buffer as ArrayBuffer]);
      }
    });
  } finally {
    worker.terminate();
  }
}
