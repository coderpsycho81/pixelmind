import { create } from 'zustand';
import { createElement, createText } from '../domain/factory';
import { bottom, contains, right } from '../domain/rect';
import {
  duplicate, groupElements, insertElement, isLocked, removeElements, reparent, restack, setPadding, topLevel, translate, ungroup, updateElement, walk, type ElementPatch, type StackMove,
} from '../domain/tree';
import type { DesignDocument, DesignElement, ElementKind, ElementStyle, Padding, Page, Project, Rect, TextStyle } from '../domain/types';
import { alignOffset, selectionBounds, type AlignMode } from './geometry';

export const HISTORY_LIMIT = 200;
const COALESCE_MS = 900;

export interface HistoryEntry { label: string; project: Project }
export type SaveState = 'saved' | 'pending' | 'saving' | 'error';

export interface EditorState {
  project: Project | null;
  selection: string[];
  past: HistoryEntry[];
  future: HistoryEntry[];
  saveState: SaveState;
  saveError: string | null;
  /** Project state before the running drag, or null when idle. */
  gesture: Project | null;
  lastEdit: { key: string; at: number } | null;

  open: (project: Project) => void;
  close: () => void;
  setSave: (state: SaveState, error?: string | null) => void;
  select: (ids: string[], additive?: boolean) => void;
  setActivePage: (id: string) => void;

  /** Applies one undoable change. Repeated calls with the same key merge into one step. */
  commit: (label: string, change: (project: Project) => Project, mergeKey?: string) => void;
  /** Changes the open project outside undo history, e.g. when analysis finishes. */
  replaceProject: (change: (project: Project) => Project) => void;
  beginGesture: () => void;
  previewGesture: (change: (doc: DesignDocument) => DesignDocument) => void;
  endGesture: (label: string) => void;
  cancelGesture: () => void;
  undo: () => void;
  redo: () => void;
}

export const activePage = (project: Project | null): Page | null =>
  project?.pages.find((p) => p.id === project.activePageId) ?? project?.pages[0] ?? null;

export const withDesign = (project: Project, change: (doc: DesignDocument) => DesignDocument): Project => {
  const page = activePage(project);
  if (!page) return project;
  const design = change(page.design);
  if (design === page.design) return project;
  return { ...project, pages: project.pages.map((p) => (p.id === page.id ? { ...p, design } : p)) };
};

const stamp = (project: Project): Project => ({ ...project, updatedAt: Date.now() });

/** Keeps only ids that still exist on the active page. */
const validSelection = (project: Project, ids: string[]): string[] => {
  const elements = activePage(project)?.design.elements ?? {};
  return ids.filter((id) => elements[id]);
};

export const useEditor = create<EditorState>()((set, get) => ({
  project: null, selection: [], past: [], future: [], saveState: 'saved', saveError: null, gesture: null, lastEdit: null,

  open: (project) => set({ project, selection: [], past: [], future: [], saveState: 'saved', saveError: null, gesture: null, lastEdit: null }),
  close: () => set({ project: null, selection: [], past: [], future: [], gesture: null, lastEdit: null, saveState: 'saved', saveError: null }),
  setSave: (saveState, saveError = null) => set({ saveState, saveError }),

  select: (ids, additive = false) => set((s) => {
    if (!additive) return { selection: ids, lastEdit: null };
    const next = new Set(s.selection);
    ids.forEach((id) => { if (next.has(id)) next.delete(id); else next.add(id); });
    return { selection: [...next], lastEdit: null };
  }),
  setActivePage: (id) => set((s) => (s.project && s.project.activePageId !== id
    ? { project: stamp({ ...s.project, activePageId: id }), selection: [], saveState: 'pending' } : s)),

  commit: (label, change, mergeKey) => set((s) => {
    if (!s.project || s.gesture) return s;
    const changed = change(s.project);
    if (changed === s.project) return s;
    const now = Date.now();
    const merge = mergeKey !== undefined && s.lastEdit?.key === mergeKey && now - s.lastEdit.at < COALESCE_MS && s.past.length > 0;
    const project = stamp(changed);
    return {
      project, future: [], saveState: 'pending', selection: validSelection(project, s.selection),
      past: merge ? s.past : [...s.past, { label, project: s.project }].slice(-HISTORY_LIMIT),
      lastEdit: mergeKey === undefined ? null : { key: mergeKey, at: now },
    };
  }),
  replaceProject: (change) => set((s) => (s.project ? { project: stamp(change(s.project)), saveState: 'pending' } : s)),

  beginGesture: () => set((s) => (s.gesture ? s : { gesture: s.project })),
  previewGesture: (change) => set((s) => (s.gesture ? { project: withDesign(s.gesture, change) } : s)),
  endGesture: (label) => set((s) => {
    if (!s.gesture || !s.project) return { gesture: null };
    if (s.project === s.gesture) return { gesture: null };
    return {
      gesture: null, project: stamp(s.project), future: [], saveState: 'pending', lastEdit: null,
      past: [...s.past, { label, project: s.gesture }].slice(-HISTORY_LIMIT),
    };
  }),
  cancelGesture: () => set((s) => (s.gesture ? { project: s.gesture, gesture: null } : s)),

  undo: () => {
    const { past, project, future, gesture, selection } = get();
    const entry = past[past.length - 1];
    if (!entry || !project || gesture) return;
    const restored = stamp(entry.project);
    set({ project: restored, past: past.slice(0, -1), future: [{ label: entry.label, project }, ...future], saveState: 'pending', selection: validSelection(restored, selection), lastEdit: null });
  },
  redo: () => {
    const { past, project, future, gesture, selection } = get();
    const entry = future[0];
    if (!entry || !project || gesture) return;
    const restored = stamp(entry.project);
    set({ project: restored, past: [...past, { label: entry.label, project }], future: future.slice(1), saveState: 'pending', selection: validSelection(restored, selection), lastEdit: null });
  },
}));

export const currentDesign = (): DesignDocument | null => activePage(useEditor.getState().project)?.design ?? null;

const edit = (label: string, change: (doc: DesignDocument) => DesignDocument, mergeKey?: string) =>
  useEditor.getState().commit(label, (p) => withDesign(p, change), mergeKey);

const editable = (): string[] => {
  const doc = currentDesign();
  return doc ? useEditor.getState().selection.filter((id) => doc.elements[id] && !isLocked(doc, id)) : [];
};

/** Smallest container that fully holds a box, used to file new elements. */
export function containerFor(doc: DesignDocument, rect: Rect): string | null {
  let best: DesignElement | null = null;
  walk(doc, (el) => {
    if (!el.visible) return false;
    if (['container', 'card', 'header', 'navigation'].includes(el.kind) && contains(el.rect, rect) && (!best || el.rect.w * el.rect.h < best.rect.w * best.rect.h)) best = el;
    return undefined;
  });
  return (best as DesignElement | null)?.id ?? null;
}

/** Every user-facing edit goes through here, so all of them are undoable. */
export const actions = {
  update: (ids: string[], label: string, patch: (el: DesignElement) => ElementPatch, mergeKey?: string) =>
    edit(label, (doc) => ids.reduce((d, id) => (d.elements[id] ? updateElement(d, id, patch(d.elements[id])) : d), doc), mergeKey && `${mergeKey}:${ids.join()}`),
  style: (ids: string[], patch: Partial<ElementStyle>, mergeKey?: string) =>
    actions.update(ids, 'Change style', (el) => ({ style: { ...el.style, ...patch } }), mergeKey),
  text: (ids: string[], patch: Partial<TextStyle>, mergeKey?: string) =>
    actions.update(ids, 'Change text', (el) => (el.text ? { text: { ...el.text, ...patch } } : {}), mergeKey),
  rename: (id: string, name: string) => { if (name.trim()) actions.update([id], 'Rename', () => ({ name: name.trim() })); },
  toggleVisible: (id: string) => actions.update([id], 'Toggle visibility', (el) => ({ visible: !el.visible })),
  toggleLocked: (id: string) => actions.update([id], 'Toggle lock', (el) => ({ locked: !el.locked })),
  setKind: (ids: string[], kind: ElementKind) => actions.update(ids, 'Change component type', (el) => ({
    kind, text: kind === 'text' ? el.text ?? createText({ fontSize: Math.max(8, Math.round(Math.min(48, el.rect.h * 0.7))), lineHeight: Math.max(10, Math.round(el.rect.h)) }) : null,
  })),
  /** Sets position or size. Position changes carry the children along. */
  setRect: (id: string, patch: Partial<Rect>) => edit('Edit geometry', (doc) => {
    const el = doc.elements[id];
    if (!el || isLocked(doc, id)) return doc;
    const moved = translate(doc, [id], (patch.x ?? el.rect.x) - el.rect.x, (patch.y ?? el.rect.y) - el.rect.y);
    const rect = moved.elements[id]!.rect;
    return updateElement(moved, id, { rect: { ...rect, w: Math.max(1, patch.w ?? rect.w), h: Math.max(1, patch.h ?? rect.h) } });
  }, `rect:${id}`),
  setPadding: (id: string, side: keyof Padding, value: number) => edit('Change padding', (doc) => (isLocked(doc, id) ? doc : setPadding(doc, id, side, value)), `padding:${id}`),
  nudge: (dx: number, dy: number) => { const ids = editable(); if (ids.length) edit('Nudge', (doc) => translate(doc, ids, dx, dy), `nudge:${ids.join()}`); },
  remove: () => { const ids = editable(); if (ids.length) edit(ids.length > 1 ? 'Delete elements' : 'Delete element', (doc) => removeElements(doc, ids)); },
  duplicate: () => {
    const ids = editable();
    let created: string[] = [];
    if (ids.length) edit('Duplicate', (doc) => { const r = duplicate(doc, ids, 16); created = r.ids; return r.doc; });
    if (created.length) useEditor.getState().select(created);
  },
  group: () => {
    const ids = editable();
    let groupId: string | null = null;
    if (ids.length) edit('Group', (doc) => { const r = groupElements(doc, ids); groupId = r.groupId; return r.doc; });
    if (groupId) useEditor.getState().select([groupId]);
  },
  ungroup: () => {
    const doc = currentDesign();
    const ids = editable().filter((id) => doc?.elements[id]?.children.length);
    if (!doc || !ids.length) return;
    const children = ids.flatMap((id) => doc.elements[id]!.children);
    edit('Ungroup', (d) => ids.reduce(ungroup, d));
    useEditor.getState().select(children);
  },
  restack: (move: StackMove) => { const ids = editable(); if (ids.length) edit('Change order', (doc) => ids.reduce((d, id) => restack(d, id, move), doc)); },
  move: (id: string, parentId: string | null, index: number) => edit('Move layer', (doc) => reparent(doc, id, parentId, index)),
  align: (mode: AlignMode) => {
    const doc = currentDesign();
    const ids = doc ? topLevel(doc, editable()) : [];
    if (!doc || !ids.length) return;
    const parent = ids.length === 1 ? doc.elements[ids[0]!]!.parentId : null;
    const bounds = ids.length > 1 ? selectionBounds(doc, ids)! : parent ? doc.elements[parent]!.rect : { x: 0, y: 0, w: doc.width, h: doc.height };
    edit('Align', (d) => ids.reduce((next, id) => { const { dx, dy } = alignOffset(d.elements[id]!.rect, bounds, mode); return translate(next, [id], dx, dy); }, d));
  },
  /** Evens out the gaps between three or more elements. */
  distribute: (axis: 'x' | 'y') => {
    const doc = currentDesign();
    const ids = doc ? topLevel(doc, editable()) : [];
    if (!doc || ids.length < 3) return;
    const size = axis === 'x' ? 'w' : 'h', end = axis === 'x' ? right : bottom;
    const sorted = [...ids].sort((a, b) => doc.elements[a]!.rect[axis] - doc.elements[b]!.rect[axis]);
    const first = doc.elements[sorted[0]!]!.rect, last = doc.elements[sorted[sorted.length - 1]!]!.rect;
    const free = end(last) - first[axis] - sorted.reduce((n, id) => n + doc.elements[id]!.rect[size], 0);
    let cursor = first[axis];
    edit('Distribute', (d) => sorted.reduce((next, id) => {
      const rect = d.elements[id]!.rect;
      const delta = Math.round(cursor) - rect[axis];
      cursor += rect[size] + free / (sorted.length - 1);
      return translate(next, [id], axis === 'x' ? delta : 0, axis === 'y' ? delta : 0);
    }, d));
  },
  insert: (el: DesignElement, label = 'Add element') => {
    edit(label, (doc) => insertElement(doc, el, containerFor(doc, el.rect)));
    useEditor.getState().select([el.id]);
  },
  draw: (kind: ElementKind, rect: Rect) => {
    const el = createElement(kind, rect);
    if (kind === 'text') el.text = createText({ fontSize: Math.max(8, Math.min(72, Math.round(rect.h * 0.7))), lineHeight: Math.max(10, Math.round(rect.h)) });
    if (kind === 'divider') el.style.fill = '#b8b8b8';
    if (kind !== 'text' && kind !== 'image' && kind !== 'icon' && kind !== 'divider') el.style = { ...el.style, borderColor: '#8a8a8a', borderWidth: 1 };
    actions.insert(el);
  },
};
