import type { Gradient, Hex, Rect, Shadow } from '../domain/types';
import { contains } from '../domain/rect';
import { colorDistance, toHex } from './color';
import type { Raster } from './raster';
import type { Components } from './segment';

/** Linear colour model: channel = c0 + cx·x + cy·y, for r, g and b in turn. */
export type ColorPlane = Float64Array;

export interface Surface {
  rect: Rect;
  fill: Hex;
  plane: ColorPlane;
  gradient: Gradient | null;
  gradientError: number;
  radius: number;
  borderWidth: number;
  borderColor: Hex | null;
  shadow: Shadow | null;
  /** Share of the four sides actually covered by the region, 0–1. */
  coverage: number;
  /** Large and even but not rectangular: usable as a background, not as a box. */
  irregular: boolean;
  component: number;
}

export interface SurfaceScan {
  surfaces: Surface[];
  /** 1 for components that act as backgrounds or fills. */
  isSurface: Uint8Array;
  background: { fill: Hex; plane: ColorPlane };
}

type Triple = [number, number, number];

export const planeColor = (p: ColorPlane, x: number, y: number): Triple => [
  p[0]! + p[1]! * x + p[2]! * y, p[3]! + p[4]! * x + p[5]! * y, p[6]! + p[7]! * x + p[8]! * y,
];

const maxDiff = (a: Triple, b: Triple) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const hexOf = (c: Triple) => toHex(c[0], c[1], c[2]);

function pixel(raster: Raster, x: number, y: number): Triple {
  const i = (y * raster.width + x) * 4;
  return [raster.data[i]!, raster.data[i + 1]!, raster.data[i + 2]!];
}

interface FillModel { plane: ColorPlane; mode: Triple; modeShare: number; deviation: number; error: number }

/** Least-squares colour plane plus the most common exact value of a component. */
function modelFill(raster: Raster, comps: Components, c: number): FillModel {
  const { width, data } = raster;
  const { labels } = comps;
  const x0 = comps.x0[c]!, x1 = comps.x1[c]!, y0 = comps.y0[c]!, y1 = comps.y1[c]!;
  const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 60_000)));
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  const s = [0, 0, 0], sxc = [0, 0, 0], syc = [0, 0, 0], sq = [0, 0, 0];
  const counts = new Map<number, number>();
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const p = y * width + x;
      if (labels[p] !== c) continue;
      const dx = x - x0, dy = y - y0;
      n++; sx += dx; sy += dy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
      for (let k = 0; k < 3; k++) {
        const v = data[p * 4 + k]!;
        s[k]! += v; sxc[k]! += v * dx; syc[k]! += v * dy; sq[k]! += v * v;
      }
      const rgb = (data[p * 4]! << 16) | (data[p * 4 + 1]! << 8) | data[p * 4 + 2]!;
      counts.set(rgb, (counts.get(rgb) ?? 0) + 1);
    }
  }
  const plane = new Float64Array(9);
  if (n === 0) {
    const first = pixel(raster, x0, y0);
    first.forEach((v, k) => { plane[k * 3] = v; });
    return { plane, mode: first, modeShare: 1, deviation: 0, error: 0 };
  }
  const cxx = sxx / n - (sx / n) ** 2, cyy = syy / n - (sy / n) ** 2, cxy = sxy / n - (sx * sy) / (n * n);
  const det = cxx * cyy - cxy * cxy;
  let deviation = 0, error = 0;
  for (let k = 0; k < 3; k++) {
    const mean = s[k]! / n;
    const cxv = sxc[k]! / n - (sx / n) * mean, cyv = syc[k]! / n - (sy / n) * mean;
    const gx = det > 1e-6 ? (cxv * cyy - cyv * cxy) / det : 0;
    const gy = det > 1e-6 ? (cyv * cxx - cxv * cxy) / det : 0;
    plane[k * 3 + 1] = gx;
    plane[k * 3 + 2] = gy;
    plane[k * 3] = mean - gx * (sx / n + x0) - gy * (sy / n + y0);
    const variance = Math.max(0, sq[k]! / n - mean * mean);
    deviation = Math.max(deviation, Math.sqrt(variance));
    error = Math.max(error, Math.sqrt(Math.max(0, variance - gx * cxv - gy * cyv)));
  }
  let mode = 0, modeCount = 0;
  for (const [rgb, count] of counts) if (count > modeCount) { mode = rgb; modeCount = count; }
  return { plane, mode: [mode >> 16, (mode >> 8) & 255, mode & 255], modeShare: modeCount / n, deviation, error };
}

/** Converts a fitted plane into a CSS linear gradient across `rect`. */
export function gradientFromPlane(plane: ColorPlane, rect: Rect): Gradient | null {
  let strongest = 0;
  for (let k = 1; k < 3; k++) {
    if (Math.hypot(plane[k * 3 + 1]!, plane[k * 3 + 2]!) > Math.hypot(plane[strongest * 3 + 1]!, plane[strongest * 3 + 2]!)) strongest = k;
  }
  let gx = plane[strongest * 3 + 1]!, gy = plane[strongest * 3 + 2]!;
  const size = Math.hypot(gx, gy);
  if (size === 0) return null;
  gx /= size; gy /= size;
  // Snap to the axes when within 4 degrees: slightly tilted fits are measurement error.
  if (Math.abs(gx) < 0.07) { gx = 0; gy = Math.sign(gy); }
  if (Math.abs(gy) < 0.07) { gy = 0; gx = Math.sign(gx); }
  const half = (Math.abs(gx) * rect.w + Math.abs(gy) * rect.h) / 2;
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const start = planeColor(plane, cx - gx * half, cy - gy * half);
  const end = planeColor(plane, cx + gx * half, cy + gy * half);
  if (maxDiff(start, end) < 8) return null;
  const angle = (Math.round((Math.atan2(gx, -gy) * 180) / Math.PI) + 360) % 360;
  return { angle, stops: [{ color: hexOf(start), at: 0 }, { color: hexOf(end), at: 1 }] };
}

/** Radius from the uncovered corner area: a quarter-circle leaves (1 − π/4)·r² empty. */
function cornerRadius(raster: Raster, comps: Components, c: number, right: boolean, bottom: boolean, fill: Triple): number {
  const { width } = raster;
  const { labels } = comps;
  const x0 = comps.x0[c]!, x1 = comps.x1[c]!, y0 = comps.y0[c]!, y1 = comps.y1[c]!;
  const limit = Math.ceil(Math.min(x1 - x0, y1 - y0) / 2);
  const at = (dx: number, dy: number) => (bottom ? y1 - 1 - dy : y0 + dy) * width + (right ? x1 - 1 - dx : x0 + dx);
  const outsideAt = at(0, 0);
  if (labels[outsideAt] === c) return 0;
  const outside = pixel(raster, outsideAt % width, Math.floor(outsideAt / width));
  const span = maxDiff(outside, fill);
  let missing = 0;
  for (let dy = 0; dy < limit; dy++) {
    let dx = 0;
    while (dx < limit && labels[at(dx, dy)] !== c) {
      const p = at(dx, dy);
      const covered = span > 12 ? 1 - Math.min(1, maxDiff(pixel(raster, p % width, Math.floor(p / width)), fill) / span) : 0;
      missing += 1 - covered;
      dx++;
    }
    if (dx === 0) break;
  }
  return Math.min(Math.min(x1 - x0, y1 - y0) / 2, Math.sqrt(missing / (1 - Math.PI / 4)));
}

/** Covered share of all sides together, and of the weakest side alone. */
function sideCoverage(raster: Raster, comps: Components, c: number, radius: number): { overall: number; weakest: number } {
  const { width } = raster;
  const { labels } = comps;
  const x0 = comps.x0[c]!, x1 = comps.x1[c]!, y0 = comps.y0[c]!, y1 = comps.y1[c]!;
  const inset = Math.ceil(radius);
  const hits = [0, 0, 0, 0];
  const across = Math.max(0, x1 - x0 - inset * 2), down = Math.max(0, y1 - y0 - inset * 2);
  for (let x = x0 + inset; x < x1 - inset; x++) {
    if (labels[y0 * width + x] === c || labels[Math.min(y1 - 1, y0 + 1) * width + x] === c) hits[0]!++;
    if (labels[(y1 - 1) * width + x] === c || labels[Math.max(y0, y1 - 2) * width + x] === c) hits[1]!++;
  }
  for (let y = y0 + inset; y < y1 - inset; y++) {
    if (labels[y * width + x0] === c || labels[y * width + Math.min(x1 - 1, x0 + 1)] === c) hits[2]!++;
    if (labels[y * width + x1 - 1] === c || labels[y * width + Math.max(x0, x1 - 2)] === c) hits[3]!++;
  }
  const total = 2 * (across + down);
  const shares = hits.map((n, i) => { const length = i < 2 ? across : down; return length ? n / length : 1; });
  return { overall: total ? hits.reduce((a, b) => a + b, 0) / total : 1, weakest: Math.min(...shares) };
}

type Side = 'top' | 'right' | 'bottom' | 'left';
const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

/** Median colour along the middle of a side, `distance` pixels outside the box. */
function outsideColor(raster: Raster, rect: Rect, side: Side, distance: number): Triple | null {
  const horizontal = side === 'top' || side === 'bottom';
  const fixed = side === 'top' ? rect.y - distance : side === 'bottom' ? rect.y + rect.h - 1 + distance
    : side === 'left' ? rect.x - distance : rect.x + rect.w - 1 + distance;
  if (fixed < 0 || fixed >= (horizontal ? raster.height : raster.width)) return null;
  const start = horizontal ? rect.x : rect.y, length = horizontal ? rect.w : rect.h;
  const samples: Triple[] = [];
  const step = Math.max(1, Math.floor(length / 60));
  for (let t = Math.floor(length * 0.3); t <= length * 0.7; t += step) {
    const along = Math.min((horizontal ? raster.width : raster.height) - 1, start + t);
    samples.push(horizontal ? pixel(raster, along, fixed) : pixel(raster, fixed, along));
  }
  const median = (k: number) => samples.map((s) => s[k]!).sort((a, b) => a - b)[samples.length >> 1]!;
  return samples.length ? [median(0), median(1), median(2)] : null;
}

function measureBorder(raster: Raster, rect: Rect): { width: number; color: Triple } | null {
  const maxWidth = Math.max(1, Math.min(4, Math.floor(Math.min(rect.w, rect.h) / 9)));
  let width = 0;
  const colors: Triple[] = [];
  for (const side of SIDES) {
    const first = outsideColor(raster, rect, side, 1);
    if (!first) return null;
    let n = 1;
    while (n <= maxWidth) {
      const next = outsideColor(raster, rect, side, n + 1);
      if (!next || maxDiff(next, first) > 3) break;
      n++;
    }
    if (n > maxWidth || (width && n !== width)) return null;
    width = n;
    colors.push(first);
  }
  return colors.every((c) => maxDiff(c, colors[0]!) <= 4) ? { width, color: colors[0]! } : null;
}

const brightness = (c: Triple) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Looks for darkening that fades with distance below the box and is weaker above it. */
function measureShadow(raster: Raster, outer: Rect): Shadow | null {
  const reach = 48;
  const far = outsideColor(raster, outer, 'bottom', reach);
  const near = outsideColor(raster, outer, 'bottom', 2);
  if (!far || !near) return null;
  const depth = brightness(far) - brightness(near);
  if (depth < 3 || brightness(far) < 40) return null;
  let previous = brightness(near), extent = 2;
  for (let d = 4; d <= reach; d += 2) {
    const value = outsideColor(raster, outer, 'bottom', d);
    if (!value) break;
    const level = brightness(value);
    if (level < previous - 1.5 || Math.abs(level - previous) > depth * 0.75) return null;
    if (brightness(far) - level > 1) extent = d;
    previous = level;
  }
  if (extent < 4) return null;
  const above = outsideColor(raster, outer, 'top', 2);
  const topDepth = above ? Math.max(0, brightness(far) - brightness(above)) : 0;
  const y = Math.round(extent * 0.33 * (1 - Math.min(1, topDepth / depth)));
  return { y, blur: Math.max(2, Math.round((extent - y) * 1.3)), color: '#000000', alpha: Math.min(0.6, Math.round((depth / brightness(far)) * 180) / 100) };
}

/** Finds rounded rectangles of flat or evenly graded colour. */
export function findSurfaces(raster: Raster, comps: Components, tolerance: number): SurfaceScan {
  const pageArea = raster.width * raster.height;
  const isSurface = new Uint8Array(comps.count);
  const surfaces: Surface[] = [];
  let largest = 0;
  for (let c = 1; c < comps.count; c++) if (comps.area[c]! > comps.area[largest]!) largest = c;

  for (let c = 0; c < comps.count; c++) {
    const w = comps.x1[c]! - comps.x0[c]!, h = comps.y1[c]! - comps.y0[c]!, area = comps.area[c]!;
    if (w < 16 || h < 12 || area < 120) continue;
    // Upright slivers this narrow are letter stems far more often than boxes.
    if (w < 28 && h > w * 2) continue;
    const boxArea = w * h;
    if (area < boxArea * 0.35 && area / (2 * (w + h)) < 5) continue;
    if (Math.min(w, h) < 90 && area < boxArea * 0.42) continue;

    const model = modelFill(raster, comps, c);
    const evenlyFilled = model.error <= 3 + tolerance;
    if (!evenlyFilled) continue;
    const flat = model.deviation <= 2 + tolerance;
    const mode = flat || model.modeShare > 0.5 ? model.mode : planeColor(model.plane, comps.x0[c]! + w / 2, comps.y0[c]! + h / 2);
    const corners = [[false, false], [true, false], [false, true], [true, true]]
      .map(([r, b]) => cornerRadius(raster, comps, c, r!, b!, mode)).sort((a, b) => a - b);
    const radius = (corners[1]! + corners[2]!) / 2;
    const consistent = corners[3]! - corners[0]! <= Math.max(3, corners[3]! * 0.4);
    const { overall: coverage, weakest } = sideCoverage(raster, comps, c, Math.min(radius, Math.min(w, h) / 2));

    // Large letters are flat, compact and roughly boxy too; real boxes are solid with four clean sides.
    const small = Math.min(w, h) < 90;
    // Round shapes need more fill still, because a heavy "e" or "o" is a disc with small openings.
    const disc = radius > Math.min(w, h) * 0.35 && Math.max(w, h) < Math.min(w, h) * 1.3;
    if (small && (weakest < 0.85 || area < (boxArea - 4 * (1 - Math.PI / 4) * radius * radius) * (disc ? 0.82 : 0.7))) continue;

    if (!consistent || coverage < 0.62) {
      // Irregular but large and even: a background showing around other things.
      if (area > pageArea * 0.015 && c !== largest) {
        isSurface[c] = 1;
        surfaces.push({
          rect: { x: comps.x0[c]!, y: comps.y0[c]!, w, h }, fill: hexOf(mode),
          plane: flat ? Float64Array.of(mode[0], 0, 0, mode[1], 0, 0, mode[2], 0, 0) : model.plane,
          gradient: null, gradientError: model.error, radius: 0, borderWidth: 0, borderColor: null, shadow: null,
          coverage, irregular: true, component: c,
        });
      }
      continue;
    }
    const rect: Rect = { x: comps.x0[c]!, y: comps.y0[c]!, w, h };
    const plane = flat ? Float64Array.of(mode[0], 0, 0, mode[1], 0, 0, mode[2], 0, 0) : model.plane;
    const gradient = flat ? null : gradientFromPlane(model.plane, rect);
    isSurface[c] = 1;
    const border = measureBorder(raster, rect);
    const outer = border
      ? { x: rect.x - border.width, y: rect.y - border.width, w: w + border.width * 2, h: h + border.width * 2 }
      : rect;
    surfaces.push({
      rect: outer, fill: hexOf(mode), plane, gradient, gradientError: model.error,
      radius: radius < 1.2 ? 0 : radius + (border?.width ?? 0),
      borderWidth: border?.width ?? 0, borderColor: border ? hexOf(border.color) : null,
      shadow: measureShadow(raster, outer), coverage, irregular: false, component: c,
    });
  }
  const base = modelFill(raster, comps, largest);
  const basePlane = Float64Array.of(base.mode[0], 0, 0, base.mode[1], 0, 0, base.mode[2], 0, 0);
  isSurface[largest] = 1;
  return { surfaces: dropInvisible(surfaces, hexOf(base.mode)), isSurface, background: { fill: hexOf(base.mode), plane: basePlane } };
}

/**
 * Removes boxes that look the same as what they sit on. Besides being useless
 * as elements, these include the openings inside large letters.
 */
function dropInvisible(surfaces: Surface[], background: Hex): Surface[] {
  const bySize = [...surfaces].sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h);
  return surfaces.filter((s) => {
    if (s.borderWidth || s.shadow || s.gradient) return true;
    const size = s.rect.w * s.rect.h;
    const behind = bySize.find((o) => o !== s && o.rect.w * o.rect.h > size && contains(o.rect, s.rect, 1));
    return colorDistance(s.fill, behind?.fill ?? background) > 0.006;
  });
}
