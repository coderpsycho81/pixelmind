import { heatRamp } from './ramp';


/** Visible change per pixel: largest channel difference, 0–255. */
export function compareRasters(a: Uint8ClampedArray, b: Uint8ClampedArray, out?: Uint8ClampedArray, threshold = 24): { mean: number; changed: number } {
  let sum = 0, changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!));
    sum += d;
    if (d > threshold) changed++;
    if (out) {
      const grey = (a[i]! * 0.3 + a[i + 1]! * 0.59 + a[i + 2]! * 0.11) * 0.25 + 14;
      const [r, g, bl] = d > threshold ? heatRamp(d / 255) : [grey, grey, grey];
      out[i] = r; out[i + 1] = g; out[i + 2] = bl; out[i + 3] = 255;
    }
  }
  const pixels = a.length / 4;
  return { mean: sum / pixels / 255, changed: changed / pixels };
}
