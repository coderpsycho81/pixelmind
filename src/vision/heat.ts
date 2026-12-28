import type { HeatGrid } from '../domain/types';
import type { Raster } from './raster';

const DETAIL_STEP = 12;

/** Per-cell amount of visible detail (edges) and visual mass (contrast with the background). */
export function buildHeatGrid(raster: Raster, background: [number, number, number]): HeatGrid {
  const { width, height, data } = raster;
  const cell = Math.max(8, Math.ceil(width / 80));
  const cols = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const edges = new Uint32Array(cols * rows), mass = new Float64Array(cols * rows), seen = new Uint32Array(cols * rows);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const at = Math.floor(y / cell) * cols + Math.floor(x / cell);
      seen[at]!++;
      mass[at]! += Math.max(Math.abs(data[i]! - background[0]), Math.abs(data[i + 1]! - background[1]), Math.abs(data[i + 2]! - background[2]));
      if (x + 1 < width && y + 1 < height) {
        const down = i + width * 4;
        const step = Math.max(
          Math.abs(data[i]! - data[i + 4]!), Math.abs(data[i + 1]! - data[i + 5]!), Math.abs(data[i + 2]! - data[i + 6]!),
          Math.abs(data[i]! - data[down]!), Math.abs(data[i + 1]! - data[down + 1]!), Math.abs(data[i + 2]! - data[down + 2]!),
        );
        if (step > DETAIL_STEP) edges[at]!++;
      }
    }
  }
  return {
    cols, rows, cell,
    detail: Array.from(edges, (n, i) => Math.min(100, Math.round((n / Math.max(1, seen[i]!)) * 250))),
    mass: Array.from(mass, (m, i) => Math.round((m / Math.max(1, seen[i]!) / 255) * 100)),
  };
}
