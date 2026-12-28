import type { Rect } from '../src/domain/types';
import { createRaster, fillRect, type Raster } from '../src/vision/raster';

export type Rgb = [number, number, number];

/** Anti-aliased rounded rectangle, 4×4 supersampled. */
export function roundedRect(raster: Raster, rect: Rect, radius: number, rgb: Rgb): void {
  const inside = (px: number, py: number) => {
    const dx = Math.max(rect.x + radius - px, px - (rect.x + rect.w - radius), 0);
    const dy = Math.max(rect.y + radius - py, py - (rect.y + rect.h - radius), 0);
    return dx * dx + dy * dy <= radius * radius;
  };
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      let hits = 0;
      for (let k = 0; k < 16; k++) if (inside(x + ((k % 4) + 0.5) / 4, y + (Math.floor(k / 4) + 0.5) / 4)) hits++;
      const i = (y * raster.width + x) * 4;
      for (let c = 0; c < 3; c++) raster.data[i + c] = Math.round(raster.data[i + c]! * (1 - hits / 16) + rgb[c]! * (hits / 16));
    }
  }
}

/**
 * Draws blocky letterforms with the proportions of interface type: x-height
 * 0.52em, ascenders 0.72em, descenders 0.2em. Every fourth letter ascends.
 */
export function fakeText(raster: Raster, x: number, baseline: number, size: number, letters: number, rgb: Rgb, stem = Math.max(1, Math.round(size * 0.09))): Rect {
  const xh = Math.round(size * 0.52), asc = Math.round(size * 0.72), desc = Math.round(size * 0.2);
  const w = Math.round(size * 0.46), advance = w + Math.max(2, Math.round(size * 0.12));
  let cx = x;
  for (let n = 0; n < letters; n++) {
    fillRect(raster, { x: cx, y: baseline - xh, w: stem, h: xh }, rgb);
    fillRect(raster, { x: cx + w - stem, y: baseline - xh, w: stem, h: xh }, rgb);
    fillRect(raster, { x: cx, y: baseline - xh, w, h: stem }, rgb);
    if (n % 4 === 0) fillRect(raster, { x: cx, y: baseline - asc, w: stem, h: asc }, rgb);
    if (n % 4 === 2) fillRect(raster, { x: cx + w - stem, y: baseline, w: stem, h: desc }, rgb);
    cx += advance;
  }
  return { x, y: baseline - asc, w: cx - x - (advance - w), h: asc + desc };
}

export const WHITE: Rgb = [255, 255, 255];
export const INK: Rgb = [20, 24, 31];
export const GREEN: Rgb = [31, 107, 79];
export const PAPER: Rgb = [246, 244, 239];

/** Page with a header row, headline, paragraph, button and three outlined cards. */
export function samplePage(): Raster {
  const raster = createRaster(1200, 900, PAPER);
  fakeText(raster, 80, 46, 20, 9, INK, 3);
  [820, 920, 1020].forEach((x) => fakeText(raster, x, 45, 15, 6, INK, 1));
  fakeText(raster, 80, 180, 48, 14, INK, 7);
  [240, 266, 292].forEach((y) => fakeText(raster, 80, y, 16, 40, [90, 94, 100], 1));
  roundedRect(raster, { x: 80, y: 330, w: 180, h: 48 }, 8, GREEN);
  fakeText(raster, 133, 360, 16, 8, WHITE, 1);
  for (let i = 0; i < 3; i++) {
    const x = 80 + i * 360;
    roundedRect(raster, { x, y: 460, w: 336, h: 260 }, 12, [217, 212, 200]);
    roundedRect(raster, { x: x + 1, y: 461, w: 334, h: 258 }, 11, WHITE);
    fakeText(raster, x + 24, 510, 20, 12, INK, 3);
    [550, 574].forEach((y) => fakeText(raster, x + 24, y, 15, 26, [90, 94, 100], 1));
  }
  fillRect(raster, { x: 80, y: 800, w: 1040, h: 1 }, [200, 196, 186]);
  return raster;
}
