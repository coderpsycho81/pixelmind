import { createElement } from './factory';
import { bottom, right, union } from './rect';
import type { DesignDocument, DesignElement, Padding, Rect } from './types';

export type ElementPatch = Partial<Omit<DesignElement, 'id' | 'children' | 'parentId'>>;

export const childIds = (doc: DesignDocument, parentId: string | null): string[] =>
  parentId === null ? doc.rootIds : (doc.elements[parentId]?.children ?? []);

function withChildren(doc: DesignDocument, parentId: string | null, children: string[]): DesignDocument {
  if (parentId === null) return { ...doc, rootIds: children };
  const parent = doc.elements[parentId];
  if (!parent) return doc;
  return { ...doc, elements: { ...doc.elements, [parentId]: { ...parent, children } } };
}

/** Pre-order walk in paint order. */
export function walk(doc: DesignDocument, visit: (el: DesignElement, depth: number) => boolean | void, from: string[] = doc.rootIds, depth = 0): void {
  for (const id of from) {
    const el = doc.elements[id];
    if (!el) continue;
    if (visit(el, depth) === false) continue;
    walk(doc, visit, el.children, depth + 1);
  }
}

export function descendants(doc: DesignDocument, id: string): string[] {
  const result: string[] = [];
  walk(doc, (el) => void result.push(el.id), doc.elements[id]?.children ?? []);
  return result;
}

export function ancestors(doc: DesignDocument, id: string): string[] {
  const result: string[] = [];
  let parent = doc.elements[id]?.parentId ?? null;
  while (parent) {
    result.push(parent);
    parent = doc.elements[parent]?.parentId ?? null;
  }
  return result;
}

/** Drops ids whose ancestor is also listed, so subtree operations run once. */
export function topLevel(doc: DesignDocument, ids: readonly string[]): string[] {
  const set = new Set(ids);
  return ids.filter((id) => doc.elements[id] && !ancestors(doc, id).some((parent) => set.has(parent)));
}

export const isLocked = (doc: DesignDocument, id: string): boolean =>
  Boolean(doc.elements[id]?.locked) || ancestors(doc, id).some((parent) => doc.elements[parent]?.locked);

export const isVisible = (doc: DesignDocument, id: string): boolean =>
  Boolean(doc.elements[id]?.visible) && ancestors(doc, id).every((parent) => doc.elements[parent]?.visible);

export function updateElement(doc: DesignDocument, id: string, patch: ElementPatch): DesignDocument {
  const el = doc.elements[id];
  if (!el) return doc;
  return { ...doc, elements: { ...doc.elements, [id]: { ...el, ...patch } } };
}

export function insertElement(doc: DesignDocument, el: DesignElement, parentId: string | null = null, index?: number): DesignDocument {
  const siblings = [...childIds(doc, parentId)];
  siblings.splice(index ?? siblings.length, 0, el.id);
  return withChildren({ ...doc, elements: { ...doc.elements, [el.id]: { ...el, parentId } } }, parentId, siblings);
}

export function removeElements(doc: DesignDocument, ids: readonly string[]): DesignDocument {
  let next = doc;
  for (const id of topLevel(doc, ids)) {
    const el = next.elements[id];
    if (!el) continue;
    const gone = new Set([id, ...descendants(next, id)]);
    next = withChildren(next, el.parentId, childIds(next, el.parentId).filter((child) => child !== id));
    next = { ...next, elements: Object.fromEntries(Object.entries(next.elements).filter(([key]) => !gone.has(key))) };
  }
  return next;
}

/** Moves whole subtrees by an offset. */
export function translate(doc: DesignDocument, ids: readonly string[], dx: number, dy: number): DesignDocument {
  if (dx === 0 && dy === 0) return doc;
  const elements = { ...doc.elements };
  for (const id of topLevel(doc, ids)) {
    for (const target of [id, ...descendants(doc, id)]) {
      const el = elements[target];
      if (el) elements[target] = { ...el, rect: { ...el.rect, x: el.rect.x + dx, y: el.rect.y + dy } };
    }
  }
  return { ...doc, elements };
}

/** Places an element at `index` under `parentId`. Refuses to create cycles. */
export function reparent(doc: DesignDocument, id: string, parentId: string | null, index: number): DesignDocument {
  const el = doc.elements[id];
  if (!el || parentId === id || (parentId && (!doc.elements[parentId] || descendants(doc, id).includes(parentId)))) return doc;
  const oldSiblings = childIds(doc, el.parentId);
  const oldIndex = oldSiblings.indexOf(id);
  const target = el.parentId === parentId && oldIndex < index ? index - 1 : index;
  let next = withChildren(doc, el.parentId, oldSiblings.filter((child) => child !== id));
  next = { ...next, elements: { ...next.elements, [id]: { ...el, parentId } } };
  const siblings = [...childIds(next, parentId)];
  siblings.splice(Math.max(0, Math.min(target, siblings.length)), 0, id);
  return withChildren(next, parentId, siblings);
}

export type StackMove = 'forward' | 'backward' | 'front' | 'back';

export function restack(doc: DesignDocument, id: string, move: StackMove): DesignDocument {
  const el = doc.elements[id];
  if (!el) return doc;
  const siblings = [...childIds(doc, el.parentId)];
  const from = siblings.indexOf(id);
  const last = siblings.length - 1;
  const to = { forward: Math.min(last, from + 1), backward: Math.max(0, from - 1), front: last, back: 0 }[move];
  if (from === to) return doc;
  siblings.splice(from, 1);
  siblings.splice(to, 0, id);
  return withChildren(doc, el.parentId, siblings);
}

export function groupElements(doc: DesignDocument, ids: readonly string[], name = 'Group'): { doc: DesignDocument; groupId: string | null } {
  const members = topLevel(doc, ids);
  const first = members[0] ? doc.elements[members[0]] : undefined;
  if (!first) return { doc, groupId: null };
  const parentId = members.every((id) => doc.elements[id]?.parentId === first.parentId) ? first.parentId : null;
  const order: string[] = [];
  walk(doc, (el) => void order.push(el.id));
  members.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const siblings = childIds(doc, parentId);
  const positions = members.map((id) => siblings.indexOf(id)).filter((i) => i >= 0);
  const index = positions.length ? Math.min(...positions) : siblings.length;
  const group = createElement('container', union(members.map((id) => doc.elements[id]!.rect)), { name });
  let next = insertElement(doc, group, parentId, index);
  members.forEach((id, i) => { next = reparent(next, id, group.id, i); });
  return { doc: next, groupId: group.id };
}

export function ungroup(doc: DesignDocument, id: string): DesignDocument {
  const el = doc.elements[id];
  if (!el || el.children.length === 0) return doc;
  let next = doc;
  const index = childIds(doc, el.parentId).indexOf(id);
  el.children.forEach((child, i) => { next = reparent(next, child, el.parentId, index + 1 + i); });
  return removeElements(next, [id]);
}

/** Copies subtrees with fresh ids. Returns the ids of the new top-level copies. */
export function duplicate(doc: DesignDocument, ids: readonly string[], offset: number): { doc: DesignDocument; ids: string[] } {
  let next = doc;
  const created: string[] = [];
  const copy = (source: DesignElement, parentId: string | null, index?: number): string => {
    const shift = (r: Rect): Rect => ({ ...r, x: r.x + offset, y: r.y + offset });
    const clone = createElement(source.kind, shift(source.rect), {
      name: source.name, visible: source.visible, locked: false, style: source.style, text: source.text,
      responsive: source.responsive, evidence: source.evidence,
    });
    next = insertElement(next, clone, parentId, index);
    for (const child of source.children) copy(doc.elements[child]!, clone.id);
    return clone.id;
  };
  for (const id of topLevel(doc, ids)) {
    const el = doc.elements[id]!;
    created.push(copy(el, el.parentId, childIds(next, el.parentId).indexOf(id) + 1));
  }
  return { doc: next, ids: created };
}

/** Topmost, deepest visible element whose box contains the point. */
export function hitTest(doc: DesignDocument, x: number, y: number): string | null {
  const search = (ids: readonly string[]): string | null => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const el = doc.elements[ids[i]!];
      if (!el || !el.visible || el.locked) continue;
      const inside = search(el.children);
      if (inside) return inside;
      const slack = el.kind === 'divider' ? 3 : 0;
      const r = el.rect;
      if (x >= r.x - slack && y >= r.y - slack && x < r.x + r.w + slack && y < r.y + r.h + slack) return el.id;
    }
    return null;
  };
  return search(doc.rootIds);
}

/** Space between a box and its content, read from geometry so it is never stale. */
export function paddingOf(doc: DesignDocument, id: string): Padding | null {
  const el = doc.elements[id];
  if (!el || el.children.length === 0) return null;
  const inner = union(el.children.map((child) => doc.elements[child]!.rect));
  return { top: inner.y - el.rect.y, left: inner.x - el.rect.x, right: right(el.rect) - right(inner), bottom: bottom(el.rect) - bottom(inner) };
}

/** Changes one padding side by moving the content and growing the box to match. */
export function setPadding(doc: DesignDocument, id: string, side: keyof Padding, value: number): DesignDocument {
  const el = doc.elements[id], current = paddingOf(doc, id);
  if (!el || !current) return doc;
  const delta = value - current[side];
  const moved = side === 'left' ? translate(doc, el.children, delta, 0) : side === 'top' ? translate(doc, el.children, 0, delta) : doc;
  const horizontal = side === 'left' || side === 'right';
  return updateElement(moved, id, { rect: { ...el.rect, w: Math.max(1, el.rect.w + (horizontal ? delta : 0)), h: Math.max(1, el.rect.h + (horizontal ? 0 : delta)) } });
}
