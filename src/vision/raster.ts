import type { Rect } from '../domain/types';

/** RGBA raster, structurally compatible with ImageData. */
export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export function createRaster(width: number, height: number, rgb: [number, number, number] = [255, 255, 255]): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }
  return { width, height, data };
}

export function fillRect(raster: Raster, rect: Rect, rgb: [number, number, number]): void {
  for (let y = Math.max(0, rect.y); y < Math.min(raster.height, rect.y + rect.h); y++) {
    for (let x = Math.max(0, rect.x); x < Math.min(raster.width, rect.x + rect.w); x++) {
      const i = (y * raster.width + x) * 4;
      raster.data[i] = rgb[0];
      raster.data[i + 1] = rgb[1];
      raster.data[i + 2] = rgb[2];
    }
  }
}

/** Area-averaging downscale. Never enlarges. */
export function downscale(source: Raster, scale: number): Raster {
  if (scale >= 1) return source;
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  const fx = source.width / width, fy = source.height / height;
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.min(source.height, Math.floor((y + 1) * fy)));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.min(source.width, Math.floor((x + 1) * fx)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * source.width + sx) * 4;
          r += source.data[i]!;
          g += source.data[i + 1]!;
          b += source.data[i + 2]!;
          n++;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = r / n;
      data[o + 1] = g / n;
      data[o + 2] = b / n;
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}

/** Largest scale (at most 1) that keeps the raster within the analysis budget. */
export function workingScale(width: number, height: number, maxPixels = 7_000_000, maxWidth = 1920): number {
  return Math.min(1, maxWidth / width, Math.sqrt(maxPixels / (width * height)));
}
