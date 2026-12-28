import { bottom, right, union } from '../domain/rect';
import { descendants, topLevel, walk } from '../domain/tree';
import type { DesignDocument, Rect } from '../domain/types';

export type Handle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Resizes a box from one handle. The opposite side stays put; sizes never drop below 1. */
export function resizeRect(rect: Rect, handle: Handle, dx: number, dy: number, keepRatio = false): Rect {
  let { x, y, w, h } = rect;
  if (handle.includes('e')) w = Math.max(1, rect.w + dx);
  if (handle.includes('s')) h = Math.max(1, rect.h + dy);
  if (handle.includes('w')) w = Math.max(1, rect.w - dx);
  if (handle.includes('n')) h = Math.max(1, rect.h - dy);
  if (keepRatio && handle.length === 2 && rect.h > 0) {
    const ratio = rect.w / rect.h;
    if (w / h > ratio) h = Math.max(1, Math.round(w / ratio));
    else w = Math.max(1, Math.round(h * ratio));
  }
  if (handle.includes('w')) x = right(rect) - w;
  if (handle.includes('n')) y = bottom(rect) - h;
  return { x, y, w, h };
}

export interface GuideLine { axis: 'x' | 'y'; position: number; from: number; to: number }
export interface SnapResult { dx: number; dy: number; guides: GuideLine[] }
export type Edges = { x: ('start' | 'center' | 'end')[]; y: ('start' | 'center' | 'end')[] };

const ALL_EDGES: Edges = { x: ['start', 'center', 'end'], y: ['start', 'center', 'end'] };
const positions = (r: Rect, axis: 'x' | 'y') => axis === 'x'
  ? { start: r.x, center: r.x + r.w / 2, end: right(r) }
  : { start: r.y, center: r.y + r.h / 2, end: bottom(r) };

/** Finds the smallest nudge that lines `moving` up with a target edge or centre on each axis. */
export function snapRect(moving: Rect, targets: readonly Rect[], threshold: number, edges: Edges = ALL_EDGES): SnapResult {
  const nudge = (axis: 'x' | 'y') => {
    const own = positions(moving, axis);
    let best = Infinity;
    for (const target of targets) {
      for (const value of Object.values(positions(target, axis))) {
        for (const edge of edges[axis]) {
          const d = value - own[edge];
          if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(best)) best = d;
        }
      }
    }
    return Number.isFinite(best) ? best : 0;
  };
  const dx = nudge('x'), dy = nudge('y');
  const snapped = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides = new Map<string, GuideLine>();
  for (const axis of ['x', 'y'] as const) {
    const own = positions(snapped, axis);
    const extent = (r: Rect) => (axis === 'x' ? [r.y, bottom(r)] : [r.x, right(r)]) as [number, number];
    for (const target of targets) {
      for (const value of Object.values(positions(target, axis))) {
        if (!edges[axis].some((edge) => Math.abs(own[edge] - value) < 0.01)) continue;
        const [a0, a1] = extent(snapped), [b0, b1] = extent(target);
        const key = `${axis}${value}`, known = guides.get(key);
        guides.set(key, { axis, position: value, from: Math.min(a0, b0, known?.from ?? Infinity), to: Math.max(a1, b1, known?.to ?? -Infinity) });
      }
    }
  }
  return { dx, dy, guides: [...guides.values()] };
}

/** Boxes worth snapping to: everything visible that is not part of the moving subtrees. */
export function snapTargets(doc: DesignDocument, movingIds: readonly string[]): Rect[] {
  const moving = new Set(topLevel(doc, movingIds).flatMap((id) => [id, ...descendants(doc, id)]));
  const rects: Rect[] = [{ x: 0, y: 0, w: doc.width, h: doc.height }];
  walk(doc, (el) => {
    if (!el.visible || moving.has(el.id)) return false;
    rects.push(el.rect);
    return undefined;
  });
  return rects;
}

export const selectionBounds = (doc: DesignDocument, ids: readonly string[]): Rect | null => {
  const rects = ids.flatMap((id) => (doc.elements[id] ? [doc.elements[id].rect] : []));
  return rects.length ? union(rects) : null;
};

export interface Measurement { axis: 'x' | 'y'; value: number; x0: number; y0: number; x1: number; y1: number }

/** Distances between two boxes: gaps when apart, insets when one is inside the other. */
export function measureBetween(a: Rect, b: Rect): Measurement[] {
  const result: Measurement[] = [];
  const push = (axis: 'x' | 'y', from: number, to: number, cross: number) => {
    const value = Math.abs(to - from);
    if (value < 0.5) return;
    result.push(axis === 'x' ? { axis, value, x0: Math.min(from, to), x1: Math.max(from, to), y0: cross, y1: cross } : { axis, value, y0: Math.min(from, to), y1: Math.max(from, to), x0: cross, x1: cross });
  };
  const middle = (a0: number, a1: number, b0: number, b1: number, fallback: number) => {
    const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
    return hi > lo ? (lo + hi) / 2 : fallback;
  };
  const crossY = middle(a.y, bottom(a), b.y, bottom(b), a.y + a.h / 2);
  const crossX = middle(a.x, right(a), b.x, right(b), a.x + a.w / 2);
  if (right(a) <= b.x) push('x', right(a), b.x, crossY);
  else if (right(b) <= a.x) push('x', right(b), a.x, crossY);
  else { push('x', a.x, b.x, crossY); push('x', right(a), right(b), crossY); }
  if (bottom(a) <= b.y) push('y', bottom(a), b.y, crossX);
  else if (bottom(b) <= a.y) push('y', bottom(b), a.y, crossX);
  else { push('y', a.y, b.y, crossX); push('y', bottom(a), bottom(b), crossX); }
  return result;
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export function alignOffset(rect: Rect, bounds: Rect, mode: AlignMode): { dx: number; dy: number } {
  switch (mode) {
    case 'left': return { dx: bounds.x - rect.x, dy: 0 };
    case 'center': return { dx: Math.round(bounds.x + bounds.w / 2 - rect.x - rect.w / 2), dy: 0 };
    case 'right': return { dx: right(bounds) - right(rect), dy: 0 };
    case 'top': return { dx: 0, dy: bounds.y - rect.y };
    case 'middle': return { dx: 0, dy: Math.round(bounds.y + bounds.h / 2 - rect.y - rect.h / 2) };
    case 'bottom': return { dx: 0, dy: bottom(bounds) - bottom(rect) };
  }
}
