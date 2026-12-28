import type { Rect } from './types';

export const right = (r: Rect) => r.x + r.w;
export const bottom = (r: Rect) => r.y + r.h;
export const area = (r: Rect) => r.w * r.h;

export function contains(outer: Rect, inner: Rect, slack = 0): boolean {
  return inner.x >= outer.x - slack && inner.y >= outer.y - slack
    && right(inner) <= right(outer) + slack && bottom(inner) <= bottom(outer) + slack;
}

export const containsPoint = (r: Rect, x: number, y: number) => x >= r.x && y >= r.y && x < right(r) && y < bottom(r);

export function intersection(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(right(a), right(b)) - x;
  const h = Math.min(bottom(a), bottom(b)) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

export function union(rects: readonly Rect[]): Rect {
  if (rects.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, right(r));
    y1 = Math.max(y1, bottom(r));
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function iou(a: Rect, b: Rect): number {
  const shared = intersection(a, b);
  if (!shared) return 0;
  return area(shared) / (area(a) + area(b) - area(shared));
}

export const roundRect = (r: Rect): Rect => ({
  x: Math.round(r.x), y: Math.round(r.y), w: Math.max(1, Math.round(r.w)), h: Math.max(1, Math.round(r.h)),
});

/** Empty distance between two boxes per axis; negative where they overlap. */
export function gaps(a: Rect, b: Rect): { dx: number; dy: number } {
  return {
    dx: Math.max(a.x, b.x) - Math.min(right(a), right(b)),
    dy: Math.max(a.y, b.y) - Math.min(bottom(a), bottom(b)),
  };
}
