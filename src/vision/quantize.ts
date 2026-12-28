import type { PaletteColor } from '../domain/types';
import { labDistance, toHex, toOklab, type Lab } from './color';
import type { Raster } from './raster';

/** One exact value covering this much of the page is a flat colour in its own right. */
const FLAT_SHARE = 0.01;
const FLAT_SEPARATION = 0.015;

interface Bin { count: number; r: number; g: number; b: number; lab: Lab }

/**
 * Palette extraction: 5-bit histogram, fixed centres for large flat colours
 * (so a white card stays apart from an off-white page), greedy seeding of the
 * rest by population with a perceptual separation, then k-means over the bins in OKLab. The reported
 * colour is the most common exact pixel value of each cluster, so flat
 * interface colours come back exactly instead of as an average.
 */
export function extractPalette(raster: Raster, maxColors = 12, separation = 0.05, minShare = 0.0008): PaletteColor[] {
  const total = raster.width * raster.height;
  const step = Math.max(1, Math.round(total / 1_500_000));
  const counts = new Uint32Array(32768);
  const sums = new Float64Array(32768 * 3);
  const exact = new Map<number, number>();
  const { data } = raster;
  let sampled = 0;
  for (let p = 0; p < total; p += step) {
    const i = p * 4;
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    counts[key]!++;
    sums[key * 3]! += r;
    sums[key * 3 + 1]! += g;
    sums[key * 3 + 2]! += b;
    const rgb = (r << 16) | (g << 8) | b;
    const seen = exact.get(rgb);
    if (seen !== undefined) exact.set(rgb, seen + 1);
    else if (exact.size < 400_000) exact.set(rgb, 1);
    sampled++;
  }

  const bins: Bin[] = [];
  for (let k = 0; k < 32768; k++) {
    const count = counts[k]!;
    if (!count) continue;
    const r = sums[k * 3]! / count, g = sums[k * 3 + 1]! / count, b = sums[k * 3 + 2]! / count;
    bins.push({ count, r, g, b, lab: toOklab(r, g, b) });
  }
  bins.sort((a, b) => b.count - a.count);

  const popular = [...exact].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 4000);
  const centers: Lab[] = [];
  for (const [rgb, n] of popular) {
    if (n / sampled < FLAT_SHARE || centers.length >= maxColors) break;
    const lab = toOklab(rgb >> 16, (rgb >> 8) & 255, rgb & 255);
    if (centers.every((c) => labDistance(c, lab) >= FLAT_SEPARATION)) centers.push(lab);
  }
  const fixed = centers.length;
  for (const bin of bins) {
    if (centers.length >= maxColors) break;
    if (bin.count / sampled < minShare / 2) break;
    if (centers.every((c) => labDistance(c, bin.lab) >= separation)) centers.push([...bin.lab]);
  }
  if (centers.length === 0 && bins[0]) centers.push([...bins[0].lab]);

  const nearest = (lab: Lab) => {
    let best = 0, bestDistance = Infinity;
    centers.forEach((c, i) => {
      const d = labDistance(c, lab);
      if (d < bestDistance) { best = i; bestDistance = d; }
    });
    return best;
  };
  for (let iteration = 0; iteration < 6; iteration++) {
    const acc = centers.map(() => [0, 0, 0, 0]);
    for (const bin of bins) {
      const a = acc[nearest(bin.lab)]!;
      a[0]! += bin.lab[0] * bin.count;
      a[1]! += bin.lab[1] * bin.count;
      a[2]! += bin.lab[2] * bin.count;
      a[3]! += bin.count;
    }
    acc.forEach((a, i) => { if (a[3] && i >= fixed) centers[i] = [a[0]! / a[3], a[1]! / a[3], a[2]! / a[3]]; });
  }

  const clusters = centers.map(() => ({ count: 0, r: 0, g: 0, b: 0, mode: 0, modeCount: 0 }));
  for (const bin of bins) {
    const c = clusters[nearest(bin.lab)]!;
    c.count += bin.count;
    c.r += bin.r * bin.count;
    c.g += bin.g * bin.count;
    c.b += bin.b * bin.count;
  }
  for (const [rgb, n] of popular) {
    const c = clusters[nearest(toOklab(rgb >> 16, (rgb >> 8) & 255, rgb & 255))]!;
    if (n > c.modeCount) { c.mode = rgb; c.modeCount = n; }
  }
  return clusters
    .filter((c) => c.count / sampled >= minShare)
    .map((c) => {
      const isExact = c.modeCount / c.count > 0.3;
      const hex = isExact
        ? toHex(c.mode >> 16, (c.mode >> 8) & 255, c.mode & 255)
        : toHex(c.r / c.count, c.g / c.count, c.b / c.count);
      return { hex, share: c.count / sampled, exact: isExact };
    })
    .sort((a, b) => b.share - a.share);
}
