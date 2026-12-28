import type { Hex, Rect } from '../domain/types';
import { bottom, right } from '../domain/rect';
import { toHex } from './color';
import type { Raster } from './raster';
import { segmentMask, type Components } from './segment';
import { planeColor, type SurfaceScan } from './surfaces';

/** A connected mark drawn on top of a surface. */
export interface Mark {
  rect: Rect;
  area: number;
  /** Index into the surface list, or -1 for the page background. */
  owner: number;
}

export interface InkScan {
  marks: Mark[];
  images: { rect: Rect; owner: number; fill: number; variety: number }[];
  dividers: { rect: Rect; owner: number; color: Hex }[];
  icons: { rect: Rect; owner: number }[];
  dropped: number;
}

export const INK_THRESHOLD = 14;

/** Which surface each pixel sits on; smaller surfaces win. */
export function buildOwnerMap(raster: Raster, scan: SurfaceScan): Int16Array {
  const owners = new Int16Array(raster.width * raster.height).fill(-1);
  scan.surfaces
    .map((s, i) => ({ i, rect: s.rect }))
    .sort((a, b) => b.rect.w * b.rect.h - a.rect.w * a.rect.h)
    .slice(0, 32000)
    .forEach(({ i, rect }) => {
      for (let y = rect.y; y < bottom(rect); y++) owners.fill(i, y * raster.width + rect.x, y * raster.width + right(rect));
    });
  return owners;
}

export const planeOf = (scan: SurfaceScan, owner: number) => (owner < 0 ? scan.background.plane : scan.surfaces[owner]!.plane);

/** Marks every pixel that differs visibly from the surface it sits on. */
export function buildInkMask(raster: Raster, comps: Components, scan: SurfaceScan, owners: Int16Array): Uint8Array {
  const { width, height, data } = raster;
  const mask = new Uint8Array(width * height);
  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      if (scan.isSurface[comps.labels[p]!]) continue;
      const bg = planeOf(scan, owners[p]!);
      const i = p * 4;
      const d = Math.max(
        Math.abs(data[i]! - (bg[0]! + bg[1]! * x + bg[2]! * y)),
        Math.abs(data[i + 1]! - (bg[3]! + bg[4]! * x + bg[5]! * y)),
        Math.abs(data[i + 2]! - (bg[6]! + bg[7]! * x + bg[8]! * y)),
      );
      if (d > INK_THRESHOLD) mask[p] = 1;
    }
  }
  // Box outlines and their smoothed corners belong to the surface, not to its content.
  for (const s of scan.surfaces) {
    if (s.irregular) continue;
    const { rect } = s;
    const band = s.borderWidth + 1;
    const clear = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) mask.fill(0, y * width + Math.max(0, x0), y * width + Math.min(width, x1));
    };
    clear(rect.x - 2, rect.y - 2, right(rect) + 2, rect.y + band);
    clear(rect.x - 2, bottom(rect) - band, right(rect) + 2, bottom(rect) + 2);
    clear(rect.x - 2, rect.y, rect.x + band, bottom(rect));
    clear(right(rect) - band, rect.y, right(rect) + 2, bottom(rect));
    const corner = Math.ceil(s.radius * 0.45);
    if (corner > 1) {
      clear(rect.x, rect.y, rect.x + corner, rect.y + corner);
      clear(right(rect) - corner, rect.y, right(rect), rect.y + corner);
      clear(rect.x, bottom(rect) - corner, rect.x + corner, bottom(rect));
      clear(right(rect) - corner, bottom(rect) - corner, right(rect), bottom(rect));
    }
  }
  return mask;
}

/** Number of 12-bit colour bins holding at least 0.4% of the box. */
function colorVariety(raster: Raster, rect: Rect): number {
  const bins = new Uint32Array(4096);
  const step = Math.max(1, Math.floor(Math.sqrt((rect.w * rect.h) / 40_000)));
  let n = 0;
  for (let y = rect.y; y < bottom(rect); y += step) {
    for (let x = rect.x; x < right(rect); x += step) {
      const i = (y * raster.width + x) * 4;
      bins[((raster.data[i]! >> 4) << 8) | ((raster.data[i + 1]! >> 4) << 4) | (raster.data[i + 2]! >> 4)]!++;
      n++;
    }
  }
  let varied = 0;
  for (const count of bins) if (count > n * 0.004) varied++;
  return varied;
}

/** Share of a mark's own pixels that have its most common colour. Lettering scores high, pictures low. */
function inkUniformity(raster: Raster, comps: Components, c: number): number {
  const bins = new Uint32Array(4096);
  let top = 0;
  for (let y = comps.y0[c]!; y < comps.y1[c]!; y++) {
    for (let x = comps.x0[c]!; x < comps.x1[c]!; x++) {
      const p = y * raster.width + x;
      if (comps.labels[p] !== c) continue;
      const i = p * 4;
      const n = ++bins[((raster.data[i]! >> 4) << 8) | ((raster.data[i + 1]! >> 4) << 4) | (raster.data[i + 2]! >> 4)]!;
      if (n > top) top = n;
    }
  }
  return top / comps.area[c]!;
}

export function classifyInk(raster: Raster, mask: Uint8Array, owners: Int16Array): InkScan {
  const { width, height } = raster;
  const comps = segmentMask(mask, width, height);
  const result: InkScan = { marks: [], images: [], dividers: [], icons: [], dropped: 0 };
  const order = Array.from({ length: comps.count }, (_, i) => i);
  // Bigger marks first, so pieces inside pictures can be discarded cheaply.
  order.sort((a, b) => (comps.x1[b]! - comps.x0[b]!) * (comps.y1[b]! - comps.y0[b]!) - (comps.x1[a]! - comps.x0[a]!) * (comps.y1[a]! - comps.y0[a]!));
  for (const c of order) {
    const rect: Rect = { x: comps.x0[c]!, y: comps.y0[c]!, w: comps.x1[c]! - comps.x0[c]!, h: comps.y1[c]! - comps.y0[c]! };
    const area = comps.area[c]!;
    if (area < 2) continue;
    const owner = owners[(rect.y + (rect.h >> 1)) * width + rect.x + (rect.w >> 1)]!;
    if (result.images.some((im) => rect.x >= im.rect.x && rect.y >= im.rect.y && right(rect) <= right(im.rect) && bottom(rect) <= bottom(im.rect))) continue;
    const fill = area / (rect.w * rect.h);
    if ((rect.h <= 4 && rect.w >= 30 && rect.w / rect.h >= 12 && fill > 0.85) || (rect.w <= 4 && rect.h >= 30 && rect.h / rect.w >= 12 && fill > 0.85)) {
      const i = ((rect.y + (rect.h >> 1)) * width + rect.x + (rect.w >> 1)) * 4;
      result.dividers.push({ rect, owner, color: toHex(raster.data[i]!, raster.data[i + 1]!, raster.data[i + 2]!) });
      continue;
    }
    if (rect.w > 60 && rect.h > 60 && fill < 0.12) { result.dropped++; continue; }
    const lettering = rect.h <= 130 && fill < 0.9 && inkUniformity(raster, comps, c) >= 0.42;
    if (rect.w >= 28 && rect.h >= 28 && !lettering) {
      const variety = colorVariety(raster, rect);
      if ((fill >= 0.5 && variety >= 9) || (fill >= 0.72 && rect.w >= 40 && rect.h >= 40) || (rect.h > 140 && rect.w > 140)) {
        result.images.push({ rect, owner, fill, variety });
        continue;
      }
    }
    if (rect.h > 150) { result.dropped++; continue; }
    if (result.marks.length >= 24_000) { result.dropped++; continue; }
    result.marks.push({ rect, area, owner });
  }
  return result;
}

export const surfaceColorAt = (scan: SurfaceScan, owner: number, x: number, y: number) => planeColor(planeOf(scan, owner), x, y);
