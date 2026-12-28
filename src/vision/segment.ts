import type { Raster } from './raster';

export interface Components {
  /** Component index per pixel; -1 where the pixel was masked out. */
  labels: Int32Array;
  count: number;
  x0: Int32Array;
  y0: Int32Array;
  x1: Int32Array;
  y1: Int32Array;
  area: Int32Array;
}

function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]!]!;
    i = parent[i]!;
  }
  return i;
}

function join(parent: Int32Array, a: number, b: number): void {
  const ra = find(parent, a), rb = find(parent, b);
  if (ra < rb) parent[rb] = ra;
  else if (rb < ra) parent[ra] = rb;
}

function summarize(parent: Int32Array, width: number, height: number, mask: Uint8Array | null): Components {
  const total = width * height;
  const labels = new Int32Array(total).fill(-1);
  let count = 0;
  for (let i = 0; i < total; i++) {
    if (mask && !mask[i]) continue;
    const root = find(parent, i);
    labels[i] = root === i ? count++ : labels[root]!;
  }
  const x0 = new Int32Array(count).fill(width), y0 = new Int32Array(count).fill(height);
  const x1 = new Int32Array(count), y1 = new Int32Array(count), area = new Int32Array(count);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const c = labels[i]!;
      if (c < 0) continue;
      area[c]!++;
      if (x < x0[c]!) x0[c] = x;
      if (x + 1 > x1[c]!) x1[c] = x + 1;
      if (y < y0[c]!) y0[c] = y;
      if (y + 1 > y1[c]!) y1[c] = y + 1;
    }
  }
  return { labels, count, x0, y0, x1, y1, area };
}

const identity = (n: number) => {
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  return parent;
};

/** Groups 4-connected pixels whose neighbouring values differ by at most `tolerance` per channel. */
export function segmentByColor(raster: Raster, tolerance: number, onRow?: (fraction: number) => void): Components {
  const { width, height, data } = raster;
  const parent = identity(width * height);
  const similar = (a: number, b: number) => {
    a *= 4; b *= 4;
    return Math.abs(data[a]! - data[b]!) <= tolerance
      && Math.abs(data[a + 1]! - data[b + 1]!) <= tolerance
      && Math.abs(data[a + 2]! - data[b + 2]!) <= tolerance;
  };
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (x > 0 && similar(i, i - 1)) join(parent, i, i - 1);
      if (y > 0 && similar(i, i - width)) join(parent, i, i - width);
    }
    if (onRow && y % 256 === 0) onRow(y / height);
  }
  return summarize(parent, width, height, null);
}

/** 8-connected components of a binary mask. */
export function segmentMask(mask: Uint8Array, width: number, height: number): Components {
  const parent = identity(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (!mask[i]) continue;
      if (x > 0 && mask[i - 1]) join(parent, i, i - 1);
      if (y > 0) {
        if (mask[i - width]) join(parent, i, i - width);
        if (x > 0 && mask[i - width - 1]) join(parent, i, i - width - 1);
        if (x < width - 1 && mask[i - width + 1]) join(parent, i, i - width + 1);
      }
    }
  }
  return summarize(parent, width, height, mask);
}

/**
 * Share of near-identical neighbour pairs that are not exactly identical.
 * Lossless interface captures sit near zero; compression noise raises it.
 */
export function estimateNoise(raster: Raster): number {
  const { width, height, data } = raster;
  const step = Math.max(1, Math.floor(height / 600));
  let close = 0, unequal = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 1; x < width; x++) {
      const i = (y * width + x) * 4;
      const d = Math.max(
        Math.abs(data[i]! - data[i - 4]!), Math.abs(data[i + 1]! - data[i - 3]!), Math.abs(data[i + 2]! - data[i - 2]!),
      );
      if (d <= 6) {
        close++;
        if (d > 0) unequal++;
      }
    }
  }
  return close ? unequal / close : 0;
}
