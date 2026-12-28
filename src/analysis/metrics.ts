import { bottom, right, union } from '../domain/rect';
import { walk } from '../domain/tree';
import type {
  AlignmentLine, DesignDocument, DesignElement, HeatGrid, LayoutMetrics, Rect, SpacingStat, TextAlign,
} from '../domain/types';

export interface Gap { value: number; axis: 'x' | 'y' }

export const childrenOf = (doc: DesignDocument, parentId: string | null): DesignElement[] =>
  (parentId === null ? doc.rootIds : doc.elements[parentId]!.children)
    .map((id) => doc.elements[id]!).filter((el) => el.visible);

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

/** Distance from each element to its nearest neighbour on the right and below. */
export function siblingGaps(rects: readonly Rect[]): Gap[] {
  const gaps: Gap[] = [];
  for (const a of rects) {
    let dx = Infinity, dy = Infinity;
    for (const b of rects) {
      if (a === b) continue;
      if (b.x >= right(a) && overlap(a.y, bottom(a), b.y, bottom(b)) > 0) dx = Math.min(dx, b.x - right(a));
      if (b.y >= bottom(a) && overlap(a.x, right(a), b.x, right(b)) > 0) dy = Math.min(dy, b.y - bottom(a));
    }
    if (dx >= 2 && dx <= 160) gaps.push({ value: Math.round(dx), axis: 'x' });
    if (dy >= 2 && dy <= 160) gaps.push({ value: Math.round(dy), axis: 'y' });
  }
  return gaps;
}

export function collectGaps(doc: DesignDocument): number[] {
  const values: number[] = [];
  const visit = (parentId: string | null) => {
    const children = childrenOf(doc, parentId);
    values.push(...siblingGaps(children.map((el) => el.rect)).map((g) => g.value));
    const parent = parentId ? doc.elements[parentId]! : null;
    if (parent && children.length && (parent.style.fill || parent.style.borderWidth)) {
      const inner = union(children.map((el) => el.rect));
      for (const pad of [inner.x - parent.rect.x, inner.y - parent.rect.y]) {
        if (pad >= 2 && pad <= 160) values.push(Math.round(pad));
      }
    }
    children.forEach((el) => visit(el.id));
  };
  visit(null);
  return values;
}

export function tally(values: readonly number[]): SpacingStat[] {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value - b.value);
}

/**
 * Finds a spacing unit whose multiples explain the gaps better than chance.
 * With ±1px slack a random gap already matches unit u with probability 3/u,
 * so the fit is scored above that floor and must
 * exceed it by two standard deviations of a random sample.
 */
export function findBaseUnit(values: readonly number[]): LayoutMetrics['baseUnit'] {
  if (values.length < 8) return null;
  let best: { unit: number; fit: number; samples: number; score: number } | null = null;
  for (const unit of [10, 8, 6, 5, 4]) {
    const hits = values.filter((v) => Math.abs(v - Math.round(v / unit) * unit) <= 1 && v >= unit - 1).length;
    const fit = hits / values.length;
    const chance = 3 / unit;
    const score = (fit - chance) / (1 - chance);
    const significant = fit - chance >= 2 * Math.sqrt((chance * (1 - chance)) / values.length);
    if (score > 0.3 && significant && (!best || score > best.score + 0.05)) best = { unit, fit, samples: values.length, score };
  }
  return best && { unit: best.unit, fit: best.fit, samples: best.samples };
}

function findColumns(doc: DesignDocument): LayoutMetrics['columns'] {
  const found = new Map<string, { count: number; width: number; gutter: number; evidence: number }>();
  const visit = (parentId: string | null) => {
    const children = childrenOf(doc, parentId).filter((el) => el.rect.w >= 60 && el.rect.h >= 40);
    const used = new Set<string>();
    for (const el of children) {
      if (used.has(el.id)) continue;
      const row = children
        .filter((o) => Math.abs(o.rect.y - el.rect.y) <= 6 && Math.abs(o.rect.w - el.rect.w) <= Math.max(3, el.rect.w * 0.03))
        .sort((a, b) => a.rect.x - b.rect.x);
      if (row.length < 2) continue;
      row.forEach((o) => used.add(o.id));
      const spaces = row.slice(1).map((o, i) => o.rect.x - right(row[i]!.rect));
      if (Math.min(...spaces) < 0 || Math.max(...spaces) - Math.min(...spaces) > 6) continue;
      const key = `${row.length}`;
      const previous = found.get(key);
      found.set(key, {
        count: row.length, width: Math.round(el.rect.w), gutter: Math.round(spaces[0]!), evidence: (previous?.evidence ?? 0) + row.length,
      });
    }
    childrenOf(doc, parentId).forEach((el) => visit(el.id));
  };
  visit(null);
  return [...found.values()].sort((a, b) => b.evidence - a.evidence || b.count - a.count)[0] ?? null;
}

export function findAlignments(rects: readonly Rect[], slack = 2): AlignmentLine[] {
  const result: AlignmentLine[] = [];
  const probe = (axis: 'x' | 'y', edge: AlignmentLine['edge'], values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length;) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1]! - sorted[i]! <= slack) j++;
      const count = j - i + 1;
      if (count >= 3) result.push({ axis, edge, count, position: sorted[(i + j) >> 1]! });
      i = j + 1;
    }
  };
  probe('x', 'start', rects.map((r) => r.x));
  probe('x', 'center', rects.map((r) => r.x + r.w / 2));
  probe('x', 'end', rects.map(right));
  probe('y', 'start', rects.map((r) => r.y));
  probe('y', 'center', rects.map((r) => r.y + r.h / 2));
  return result.sort((a, b) => b.count - a.count).slice(0, 24);
}

/** Layout facts derived from the current design, so they follow manual corrections. */
export function computeMetrics(doc: DesignDocument, heat: HeatGrid): LayoutMetrics {
  const all: DesignElement[] = [];
  walk(doc, (el) => { if (!el.visible) return false; all.push(el); return undefined; });
  const content = all.filter((el) => el.rect.w < doc.width * 0.92);
  const texts = all.filter((el) => el.text);
  const gaps = collectGaps(doc);

  const sizes = tally(texts.map((el) => el.text!.fontSize)).map(({ value, count }) => ({ size: value, count })).sort((a, b) => b.size - a.size);
  const radii = tally(all.filter((el) => el.style.radius > 0).map((el) => Math.round(el.style.radius)));

  const filled = heat.detail.filter((v) => v > 4).length;
  let mx = 0, my = 0, total = 0;
  heat.mass.forEach((m, i) => {
    total += m;
    mx += m * ((i % heat.cols) + 0.5);
    my += m * (Math.floor(i / heat.cols) + 0.5);
  });

  const aligns: Record<TextAlign, number> = { left: 0, center: 0, right: 0 };
  texts.forEach((el) => { aligns[el.text!.align] += 1; });
  const [align, count] = (Object.entries(aligns) as [TextAlign, number][]).sort((a, b) => b[1] - a[1])[0]!;

  return {
    contentLeft: content.length ? Math.round(Math.min(...content.map((el) => el.rect.x))) : 0,
    contentRight: content.length ? Math.round(Math.max(...content.map((el) => right(el.rect)))) : doc.width,
    columns: findColumns(doc),
    alignments: findAlignments(content.map((el) => el.rect)),
    spacing: tally(gaps),
    baseUnit: findBaseUnit(gaps),
    radii,
    typeSizes: sizes,
    density: heat.detail.length ? filled / heat.detail.length : 0,
    balance: total ? { x: mx / total / heat.cols, y: my / total / heat.rows } : { x: 0.5, y: 0.5 },
    dominantAlignment: texts.length ? { align, share: count / texts.length } : null,
  };
}
