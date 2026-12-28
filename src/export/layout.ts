import { bottom, right, union } from '../domain/rect';
import type { DesignDocument, DesignElement, Rect } from '../domain/types';

/** Layout inferred from boxes alone. It is a plausible reading, not the original CSS. */
export type Box =
  | { type: 'element'; rect: Rect; el: DesignElement; content: Box | null }
  | { type: 'row' | 'column' | 'layer'; rect: Rect; items: Box[] };

const OVERLAP_SLACK = 2;

/** Splits boxes wherever a clear line passes between them along one axis. */
function cut(boxes: Box[], axis: 'x' | 'y'): Box[][] {
  const start = (r: Rect) => r[axis];
  const end = (r: Rect) => (axis === 'x' ? right(r) : bottom(r));
  const sorted = [...boxes].sort((a, b) => start(a.rect) - start(b.rect));
  const groups: Box[][] = [];
  let limit = -Infinity;
  for (const box of sorted) {
    if (start(box.rect) >= limit - OVERLAP_SLACK || groups.length === 0) groups.push([box]);
    else groups[groups.length - 1]!.push(box);
    limit = Math.max(limit, end(box.rect));
  }
  return groups;
}

export function arrange(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  if (boxes.length === 1) return boxes[0]!;
  const rect = union(boxes.map((b) => b.rect));
  const rows = cut(boxes, 'y');
  if (rows.length > 1) return { type: 'column', rect, items: rows.map((group) => arrange(group)!) };
  const columns = cut(boxes, 'x');
  if (columns.length > 1) return { type: 'row', rect, items: columns.map((group) => arrange(group)!) };
  return { type: 'layer', rect, items: boxes };
}

export function elementBox(doc: DesignDocument, id: string): Box | null {
  const el = doc.elements[id];
  if (!el || !el.visible) return null;
  const children = el.children.flatMap((child) => elementBox(doc, child) ?? []);
  return { type: 'element', rect: el.rect, el, content: arrange(children) };
}

export interface Section {
  /** Set when one full-width element forms the section. */
  bleed: Box | null;
  boxes: Box[];
  rect: Rect;
}

/** Splits the page into full-width bands and runs of ordinary content. */
export function pageSections(doc: DesignDocument, breakGap = 72): Section[] {
  const boxes = doc.rootIds.flatMap((id) => elementBox(doc, id) ?? []);
  const sections: Section[] = [];
  for (const group of cut(boxes, 'y')) {
    const rect = union(group.map((b) => b.rect));
    const only = group.length === 1 ? group[0]! : null;
    if (only?.type === 'element' && only.el.kind !== 'divider' && only.rect.w >= doc.width * 0.92) {
      sections.push({ bleed: only, boxes: group, rect });
      continue;
    }
    const last = sections[sections.length - 1];
    if (last && !last.bleed && rect.y - bottom(last.rect) < breakGap) {
      last.boxes.push(...group);
      last.rect = union([last.rect, rect]);
    } else sections.push({ bleed: null, boxes: [...group], rect });
  }
  return sections;
}
