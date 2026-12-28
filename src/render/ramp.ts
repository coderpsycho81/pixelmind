const STOPS: [number, number, number][] = [[24, 48, 92], [38, 140, 170], [233, 201, 75], [240, 98, 60]];

/** Cool to warm colour ramp for 0–1. */
export function heatRamp(t: number): [number, number, number] {
  const at = Math.max(0, Math.min(1, t)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(at)), f = at - i;
  const a = STOPS[i]!, b = STOPS[i + 1]!;
  return [0, 1, 2].map((k) => Math.round(a[k]! + (b[k]! - a[k]!) * f)) as [number, number, number];
}
