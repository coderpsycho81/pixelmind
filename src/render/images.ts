import type { DesignDocument, Rect } from '../domain/types';
import { loadImage } from '../persistence/repository';
import { drawDesign } from './draw';

const bitmaps = new Map<string, Promise<ImageBitmap | null>>();

/** Decoded screenshot, cached by image id. */
export function getBitmap(imageId: string): Promise<ImageBitmap | null> {
  let entry = bitmaps.get(imageId);
  if (!entry) {
    entry = loadImage(imageId).then((blob) => (blob ? createImageBitmap(blob) : null));
    entry.catch(() => bitmaps.delete(imageId));
    bitmaps.set(imageId, entry);
  }
  return entry;
}

export function releaseBitmaps(): void {
  for (const entry of bitmaps.values()) void entry.then((b) => b?.close()).catch(() => {});
  bitmaps.clear();
}

export function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser could not create a drawing surface.');
  return [canvas, context];
}

export function toBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be encoded.'))), type, quality));
}

export async function cropToBlob(source: ImageBitmap, rect: Rect): Promise<Blob> {
  const [canvas, ctx] = makeCanvas(rect.w, rect.h);
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, canvas.width, canvas.height);
  return toBlob(canvas);
}

/** Renders the reconstruction to a canvas at the given scale. */
export function renderDesign(doc: DesignDocument, source: ImageBitmap | null, scale = 1): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(doc.width * scale, doc.height * scale);
  ctx.scale(scale, scale);
  drawDesign(ctx, doc, { source, scale });
  return canvas;
}

/** Top slice of a screenshot for project cards. */
export async function makeThumbnail(source: ImageBitmap): Promise<Blob> {
  const width = 640, height = 400;
  const [canvas, ctx] = makeCanvas(width, height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  const scale = width / source.width;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, width, source.height * scale);
  return toBlob(canvas, 'image/webp', 0.85);
}
