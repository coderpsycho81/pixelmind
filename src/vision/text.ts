import type { Hex, Rect, TextAlign } from '../domain/types';
import { bottom, right, union } from '../domain/rect';
import { colorDistance, toHex } from './color';
import { surfaceColorAt, type Mark } from './ink';
import type { Raster } from './raster';
import type { SurfaceScan } from './surfaces';

export interface TextLine {
  /** Ink extents. */
  rect: Rect;
  owner: number;
  marks: number;
  baseline: number;
  fontSize: number;
  /** Stem thickness divided by font size. */
  stem: number;
  color: Hex;
  /** True when ascenders and the x-height were both visible. */
  wellMeasured: boolean;
}

export interface TextBlock {
  lines: TextLine[];
  owner: number;
  /** CSS-like box built from line height and ink width. */
  rect: Rect;
  fontSize: number;
  /** Unrounded size estimate. */
  exactSize: number;
  fontWeight: number;
  lineHeight: number;
  color: Hex;
  align: TextAlign;
  confidence: number;
  reasons: string[];
}

/** Proportions typical of Latin interface typefaces; the source of size uncertainty. */
const CAP_HEIGHT = 0.72;
const X_HEIGHT = 0.52;
/** Baseline offset below the middle of a line box, in ems. */
export const BASELINE_SHIFT = 0.345;

interface Draft { rect: Rect; owner: number; marks: Mark[] }

/** Chains marks into lines by vertical overlap and small horizontal gaps. */
export function groupLines(marks: readonly Mark[]): Draft[] {
  const main = marks.filter((m) => m.rect.h >= 5).sort((a, b) => a.rect.x - b.rect.x);
  const small = marks.filter((m) => m.rect.h < 5);
  const drafts: Draft[] = [];
  let open: Draft[] = [];
  for (const mark of main) {
    const { rect } = mark;
    open = open.filter((d) => rect.x - right(d.rect) < 150);
    let best: Draft | null = null, bestOverlap = 0;
    for (const d of open) {
      if (d.owner !== mark.owner) continue;
      const shared = Math.min(bottom(d.rect), bottom(rect)) - Math.max(d.rect.y, rect.y);
      const shorter = Math.min(d.rect.h, rect.h), taller = Math.max(d.rect.h, rect.h);
      if (shared / shorter < 0.5 || taller / shorter > 3.4) continue;
      if (rect.x - right(d.rect) > Math.max(4, taller * 0.9)) continue;
      if (shared > bestOverlap) { best = d; bestOverlap = shared; }
    }
    if (best) {
      best.rect = union([best.rect, rect]);
      best.marks.push(mark);
    } else {
      const draft = { rect, owner: mark.owner, marks: [mark] };
      drafts.push(draft);
      open.push(draft);
    }
  }
  for (const mark of small) {
    const cx = mark.rect.x + mark.rect.w / 2, cy = mark.rect.y + mark.rect.h / 2;
    const home = drafts.find((d) => d.owner === mark.owner
      && cy > d.rect.y - d.rect.h * 0.45 && cy < bottom(d.rect) + d.rect.h * 0.3
      && cx > d.rect.x - d.rect.h * 0.5 && cx < right(d.rect) + d.rect.h * 0.5);
    if (home) {
      home.rect = union([home.rect, mark.rect]);
      home.marks.push(mark);
    }
  }
  return drafts;
}

export function measureLine(raster: Raster, scan: SurfaceScan, draft: Draft): TextLine | null {
  const { rect, owner } = draft;
  const { data, width } = raster;
  const bg = surfaceColorAt(scan, owner, rect.x + rect.w / 2, rect.y + rect.h / 2);
  const distance = new Float32Array(rect.w * rect.h);
  let peak = 0;
  for (let y = 0; y < rect.h; y++) {
    for (let x = 0; x < rect.w; x++) {
      const i = ((rect.y + y) * width + rect.x + x) * 4;
      const d = Math.max(Math.abs(data[i]! - bg[0]), Math.abs(data[i + 1]! - bg[1]), Math.abs(data[i + 2]! - bg[2]));
      distance[y * rect.w + x] = d;
      if (d > peak) peak = d;
    }
  }
  if (peak < 20) return null;

  const strong = new Map<number, number>();
  for (let p = 0; p < distance.length; p++) {
    if (distance[p]! < peak * 0.88) continue;
    const i = ((rect.y + Math.floor(p / rect.w)) * width + rect.x + (p % rect.w)) * 4;
    const rgb = (data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!;
    strong.set(rgb, (strong.get(rgb) ?? 0) + 1);
  }
  const ink = [...strong].sort((a, b) => b[1] - a[1])[0]![0];

  const rows = new Float32Array(rect.h);
  for (let y = 0; y < rect.h; y++) {
    for (let x = 0; x < rect.w; x++) rows[y]! += Math.min(1, distance[y * rect.w + x]! / peak);
  }
  const sorted = [...rows].sort((a, b) => b - a);
  const dense = sorted[Math.floor(rows.length * 0.2)]! * 0.5;
  let top = 0, base = rect.h - 1;
  while (top < rect.h && rows[top]! < dense) top++;
  while (base > top && rows[base]! < dense) base--;
  const band = base - top + 1;
  const ascent = base + 1;
  const below = rect.h - ascent;
  let fontSize: number, wellMeasured = false;
  // Smoothing spreads the first and last rows, which adds a little to every measured height.
  const spill = 0.4;
  if (ascent > band * 1.17) { fontSize = (ascent - spill) / CAP_HEIGHT; wellMeasured = true; }
  else if (below > band * 0.18) fontSize = (band - spill) / X_HEIGHT;
  else fontSize = (band - spill) / CAP_HEIGHT;

  // Browsers smooth light text on dark more heavily; this exponent, fitted to rendered samples, evens it out.
  const level = (r: number, g: number, b: number) => r * 0.3 + g * 0.59 + b * 0.11;
  const lift = level(bg[0], bg[1], bg[2]) < level(ink >> 16, (ink >> 8) & 255, ink & 255) ? 2.5 : 1;
  const runs: number[] = [];
  for (let y = top; y <= base; y++) {
    let sum = 0;
    for (let x = 0; x <= rect.w; x++) {
      const v = x < rect.w ? Math.min(1, distance[y * rect.w + x]! / peak) ** lift : 0;
      if (v > 0.12) sum += v;
      else if (sum > 0) { if (sum > 0.4) runs.push(sum); sum = 0; }
    }
  }
  runs.sort((a, b) => a - b);
  const stem = (runs[Math.floor(runs.length * 0.4)] ?? 0) / fontSize;
  return {
    rect, owner, marks: draft.marks.length, baseline: rect.y + ascent, fontSize, stem, wellMeasured,
    color: toHex(ink >> 16, (ink >> 8) & 255, ink & 255),
  };
}

/** Coarse stem-to-weight mapping; adjacent weights are not reliably separable. */
export function weightFromStem(stem: number): number {
  if (stem < 0.07) return 300;
  if (stem < 0.108) return 400;
  if (stem < 0.118) return 500;
  if (stem < 0.128) return 600;
  return 700;
}

const COMMON_SIZES = [12, 14, 16, 18, 20, 24, 28, 32];

/**
 * Letter heights land on whole pixels, so neighbouring font sizes can look the
 * same (13 and 14px both give 10px capitals). In a tie the common size wins.
 */
export function commonSize(size: number): number {
  return COMMON_SIZES.find((c) => c - size <= 0.96 && size - c <= 0.55) ?? Math.round(size);
}

/** Text-likeness: several marks, plausible stroke thickness, wider than tall. */
function looksLikeText(line: TextLine): boolean {
  if (line.fontSize < 7 || line.fontSize > 160) return false;
  if (line.marks < 2 && line.rect.w < line.rect.h * 1.6) return false;
  return line.stem > 0.03 && line.stem < 0.34;
}

const near = (a: number, b: number, slack: number) => Math.abs(a - b) <= slack;

function alignedWith(a: Rect, b: Rect, slack: number): boolean {
  return near(a.x, b.x, slack) || near(a.x + a.w / 2, b.x + b.w / 2, slack) || near(right(a), right(b), slack);
}

export function groupBlocks(lines: readonly TextLine[]): TextLine[][] {
  const blocks: TextLine[][] = [];
  for (const line of [...lines].sort((a, b) => a.baseline - b.baseline)) {
    const home = blocks.find((block) => {
      const last = block[block.length - 1]!;
      if (last.owner !== line.owner) return false;
      const size = Math.max(last.fontSize, line.fontSize);
      if (size / Math.min(last.fontSize, line.fontSize) > 1.22) return false;
      const pitch = line.baseline - last.baseline;
      if (pitch < size * 0.95 || pitch > size * 1.95) return false;
      const previous = block[block.length - 2];
      if (previous && !near(last.baseline - previous.baseline, pitch, Math.max(2, pitch * 0.12))) return false;
      return alignedWith(union(block.map((l) => l.rect)), line.rect, size * 0.45)
        && colorDistance(last.color, line.color) < 0.09 && Math.abs(last.stem - line.stem) < 0.05;
    });
    if (home) home.push(line);
    else blocks.push([line]);
  }
  return blocks;
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]!;

function spread(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}

export function describeBlock(lines: TextLine[], containerRect: Rect): TextBlock {
  const measured = lines.filter((l) => l.wellMeasured);
  const exactSize = median((measured.length ? measured : lines).map((l) => l.fontSize));
  const fontSize = Math.max(6, commonSize(exactSize));
  const pitches = lines.slice(1).map((l, i) => l.baseline - lines[i]!.baseline);
  const lineHeight = pitches.length ? Math.round(median(pitches)) : Math.round(fontSize * (fontSize >= 28 ? 1.15 : 1.4));
  const ink = union(lines.map((l) => l.rect));

  let align: TextAlign = 'left';
  if (lines.length > 1) {
    const left = spread(lines.map((l) => l.rect.x));
    const center = spread(lines.map((l) => l.rect.x + l.rect.w / 2));
    const end = spread(lines.map((l) => right(l.rect)));
    if (left > fontSize * 0.4) align = center <= Math.min(left, end) ? 'center' : end < left ? 'right' : 'left';
  } else if (near(ink.x + ink.w / 2, containerRect.x + containerRect.w / 2, 2.5) && ink.x - containerRect.x > 4) {
    align = 'center';
  }

  const middle = lineHeight / 2 + fontSize * BASELINE_SHIFT;
  const rect: Rect = {
    x: ink.x, y: Math.round(lines[0]!.baseline - middle), w: ink.w, h: lineHeight * lines.length,
  };
  const marks = lines.reduce((n, l) => n + l.marks, 0);
  const reasons = [`${marks} separate marks on ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`];
  let confidence = 0.45 + Math.min(0.25, marks * 0.02);
  if (measured.length) { confidence += 0.12; reasons.push('Capitals and lowercase both measurable'); }
  else reasons.push('Only one letter height visible, so size is less certain');
  if (pitches.length) { confidence += 0.12; reasons.push('Line spacing repeats'); }
  return {
    lines, owner: lines[0]!.owner, rect, fontSize, exactSize, lineHeight, align,
    fontWeight: weightFromStem(median(lines.map((l) => l.stem))),
    color: lines.reduce((a, b) => (b.rect.w > a.rect.w ? b : a)).color,
    confidence: Math.min(0.95, confidence), reasons,
  };
}

export function findText(raster: Raster, scan: SurfaceScan, marks: readonly Mark[]): { blocks: TextBlock[]; icons: { rect: Rect; owner: number }[] } {
  const icons: { rect: Rect; owner: number }[] = [];
  const lines: TextLine[] = [];
  for (const draft of groupLines(marks)) {
    const line = measureLine(raster, scan, draft);
    if (!line) continue;
    if (looksLikeText(line)) lines.push(line);
    else if (draft.rect.w >= 9 && draft.rect.h >= 9 && draft.rect.w < 140 && draft.rect.h < 140) icons.push({ rect: draft.rect, owner: draft.owner });
  }
  const page: Rect = { x: 0, y: 0, w: raster.width, h: raster.height };
  const blocks = groupBlocks(lines).map((block) => describeBlock(block, block[0]!.owner < 0 ? page : scan.surfaces[block[0]!.owner]!.rect));
  return { blocks, icons };
}
