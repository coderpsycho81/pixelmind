import type { Hex, Rect } from '../domain/types';
import { toHex } from './color';
import type { Raster } from './raster';

export interface PickedRegion {
  rect: Rect;
  fill: Hex;
  /** Region pixels divided by box area. */
  solidity: number;
  /** Region pixels divided by image area. */
  share: number;
}

/**
 * Flood fill from one pixel. Neighbours join while they stay close both to the
 * previous pixel (so soft gradients pass) and to the starting colour.
 */
export function pickRegion(raster: Raster, startX: number, startY: number, step = 4, drift = 36): PickedRegion | null {
  const { width, height, data } = raster;
  const sx = Math.floor(startX), sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;
  const seed = (sy * width + sx) * 4;
  const seen = new Uint8Array(width * height);
  const stack = [sy * width + sx];
  seen[stack[0]!] = 1;
  let x0 = sx, x1 = sx, y0 = sy, y1 = sy, count = 0, r = 0, g = 0, b = 0;
  const within = (a: number, z: number, limit: number) =>
    Math.abs(data[a]! - data[z]!) <= limit && Math.abs(data[a + 1]! - data[z + 1]!) <= limit && Math.abs(data[a + 2]! - data[z + 2]!) <= limit;
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % width, y = (p - x) / width, i = p * 4;
    count++;
    r += data[i]!; g += data[i + 1]!; b += data[i + 2]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    const visit = (q: number) => {
      if (seen[q] || !within(q * 4, i, step) || !within(q * 4, seed, drift)) return;
      seen[q] = 1;
      stack.push(q);
    };
    if (x > 0) visit(p - 1);
    if (x < width - 1) visit(p + 1);
    if (y > 0) visit(p - width);
    if (y < height - 1) visit(p + width);
  }
  const rect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  return { rect, fill: toHex(r / count, g / count, b / count), solidity: count / (rect.w * rect.h), share: count / (width * height) };
}
