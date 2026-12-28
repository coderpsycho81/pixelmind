import { createDesign, createElement, createStyle, createText, DEFAULT_FONT } from '../domain/factory';
import { area, bottom, contains, intersection, right, roundRect, union } from '../domain/rect';
import type { DesignDocument, DesignElement, ElementKind, Hex, Rect, TextRole } from '../domain/types';
import type { InkScan } from '../vision/ink';
import type { Surface, SurfaceScan } from '../vision/surfaces';
import { commonSize, type TextBlock } from '../vision/text';

export interface Detection {
  width: number;
  height: number;
  scan: SurfaceScan;
  ink: InkScan;
  blocks: TextBlock[];
  icons: { rect: Rect; owner: number }[];
}

interface Node {
  kind: ElementKind;
  rect: Rect;
  parent: Node | null;
  children: Node[];
  surface: Surface | null;
  block: TextBlock | null;
  color: Hex | null;
  confidence: number;
  reasons: string[];
}

const node = (kind: ElementKind, rect: Rect, confidence: number, reasons: string[], extra: Partial<Node> = {}): Node => ({
  kind, rect, parent: null, children: [], surface: null, block: null, color: null, confidence, reasons, ...extra,
});

const percent = (v: number) => `${Math.round(v * 100)}%`;

function surfaceNode(s: Surface): Node {
  const reasons = [`${percent(s.coverage)} of its sides are unbroken`];
  let confidence = 0.35 + 0.45 * s.coverage;
  if (s.borderWidth) { confidence += 0.1; reasons.push(`${s.borderWidth}px outline on all four sides`); }
  if (s.radius) reasons.push('Corner rounding matches on all corners');
  if (s.gradient) reasons.push('Colour follows an even linear gradient');
  if (s.irregular) { confidence = 0.35; reasons.push('Partly covered by other content, so its edges are inferred'); }
  return node('container', s.rect, Math.min(0.97, confidence), reasons, { surface: s });
}

function attach(nodes: Node[], width: number, height: number): Node[] {
  const roots: Node[] = [];
  const holders = nodes.filter((n) => n.kind === 'container').sort((a, b) => area(a.rect) - area(b.rect));
  for (const n of nodes) {
    const slack = n.kind === 'text' ? 4 : 2;
    n.parent = holders.find((h) => h !== n && area(h.rect) > area(n.rect) && contains(h.rect, n.rect, slack)) ?? null;
    if (n.parent) n.parent.children.push(n);
    else if (n.rect.w * n.rect.h < width * height * 0.98 || n.kind !== 'container') roots.push(n);
  }
  return roots;
}

/** A picture sitting flush against a panel of the same width reads as one card. */
function joinPictureCards(nodes: Node[]): Node[] {
  const result = [...nodes];
  for (const image of nodes.filter((n) => n.kind === 'image')) {
    const panel = result.find((n) => {
      if (n.kind !== 'container' || !n.surface || n.surface.irregular) return false;
      const a = image.rect, b = n.rect;
      const stacked = Math.abs(a.x - b.x) <= 3 && Math.abs(a.w - b.w) <= 5 && (Math.abs(bottom(a) - b.y) <= 3 || Math.abs(bottom(b) - a.y) <= 3);
      const beside = Math.abs(a.y - b.y) <= 3 && Math.abs(a.h - b.h) <= 5 && (Math.abs(right(a) - b.x) <= 3 || Math.abs(right(b) - a.x) <= 3);
      return stacked || beside;
    });
    if (!panel) continue;
    panel.rect = union([panel.rect, image.rect]);
    panel.reasons = [...panel.reasons, 'An adjoining picture shares its width'];
  }
  return result;
}

const rowOf = (nodes: Node[], seed: Node) => {
  const cy = seed.rect.y + seed.rect.h / 2;
  return nodes.filter((n) => Math.abs(n.rect.y + n.rect.h / 2 - cy) <= Math.max(5, seed.rect.h * 0.35));
};

function classifySurface(n: Node, width: number, height: number): void {
  const { rect } = n;
  const inner = n.children;
  const texts = inner.filter((c) => c.kind === 'text');
  const single = texts.length === 1 && inner.length <= 2 && texts[0]!.block!.lines.length === 1;
  if (rect.y <= height * 0.05 && rect.w >= width * 0.85 && rect.h >= 36 && rect.h <= 150 && inner.length >= 2) {
    n.kind = 'header';
    n.reasons.push('Spans the top of the page');
  } else if (single && rect.h >= 20 && rect.h <= 76 && rect.w <= 460) {
    const text = texts[0]!.rect;
    const leftGap = text.x - rect.x, rightGap = right(rect) - right(text);
    const centred = Math.abs(leftGap - rightGap) <= Math.max(6, rect.w * 0.08);
    n.kind = !centred && rect.w > 140 && rightGap > leftGap * 2 ? 'input' : 'button';
    n.reasons.push(n.kind === 'button' ? 'Compact box around one line of text' : 'Wide box with one line at its left edge');
    n.confidence = Math.min(n.confidence, centred ? 0.85 : 0.6);
  } else if (inner.length >= 2 && rect.w < width * 0.85 && rect.h >= 60) {
    n.kind = 'card';
    n.reasons.push(`Groups ${inner.length} items in one box`);
    n.confidence = Math.min(n.confidence, 0.85);
  }
}

function wrap(kind: ElementKind, members: Node[], siblings: Node[], confidence: number, reasons: string[], rect?: Rect): Node {
  const group = node(kind, rect ?? union(members.map((m) => m.rect)), confidence, reasons);
  group.parent = members[0]!.parent;
  group.children = members;
  members.forEach((m) => { m.parent = group; });
  siblings.splice(siblings.indexOf(members[0]!), 0, group);
  for (const m of members) siblings.splice(siblings.indexOf(m), 1);
  return group;
}

/** Top row without its own box: infer a header around it. */
function inferHeader(roots: Node[], all: Node[], width: number): void {
  if (all.some((n) => n.kind === 'header')) return;
  const small = roots.filter((n) => n.rect.h <= 80 && bottom(n.rect) <= 130 && n.kind !== 'divider');
  const first = [...small].sort((a, b) => a.rect.y - b.rect.y)[0];
  if (!first) return;
  const row = rowOf(small, small.reduce((a, b) => (b.rect.h > a.rect.h && Math.abs(b.rect.y - first.rect.y) < 30 ? b : a), first));
  if (row.length < 3) return;
  const box = union(row.map((n) => n.rect));
  if (box.w < width * 0.5) return;
  const pad = Math.max(0, box.y);
  all.push(wrap('header', row, roots, 0.55, ['First row of the page, several items across'], { x: 0, y: 0, w: width, h: bottom(box) + pad }));
}

function inferNavigation(siblings: Node[], all: Node[]): void {
  const texts = siblings.filter((n) => n.kind === 'text' && n.block!.lines.length === 1).sort((a, b) => a.rect.x - b.rect.x);
  for (const seed of texts) {
    const row = rowOf(texts, seed).filter((n) => Math.abs(n.block!.fontSize - seed.block!.fontSize) <= 2 && Math.abs(n.block!.fontWeight - seed.block!.fontWeight) <= 200);
    const run: Node[] = [];
    for (const n of row) {
      const last = run[run.length - 1];
      if (last && n.rect.x - right(last.rect) > 72) {
        if (run.length >= 3) break;
        run.length = 0;
      }
      run.push(n);
    }
    if (run.length < 3) continue;
    all.push(wrap('navigation', run, siblings, 0.7, [`${run.length} short labels of matching size in one row`]));
    return;
  }
}

function bodySize(blocks: TextBlock[]): number {
  const weight = new Map<number, number>();
  for (const b of blocks) weight.set(b.fontSize, (weight.get(b.fontSize) ?? 0) + b.lines.reduce((n, l) => n + l.rect.w, 0) / b.fontSize);
  return [...weight].filter(([size]) => size >= 11 && size <= 24).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 16;
}

function textRole(block: TextBlock, body: number, parent: Node | null): TextRole {
  if (parent?.kind === 'button' || parent?.kind === 'navigation' || parent?.kind === 'input') return 'label';
  if (block.fontSize >= body * 1.3 || (block.fontSize >= body * 1.1 && block.fontWeight >= 600)) return 'heading';
  return block.lines.length === 1 && block.fontSize < body ? 'label' : 'body';
}

/** Reading order, with anything overlapping a larger sibling painted last. */
function paintOrder(nodes: Node[]): Node[] {
  const rows = [...nodes].sort((a, b) => (Math.abs(a.rect.y - b.rect.y) > 6 ? a.rect.y - b.rect.y : 0) || a.rect.x - b.rect.x || a.rect.y - b.rect.y);
  const above = rows.filter((n) => rows.some((o) => o !== n && area(o.rect) > area(n.rect) && intersection(o.rect, n.rect)));
  return [...rows.filter((n) => !above.includes(n)), ...above.sort((a, b) => area(b.rect) - area(a.rect))];
}

/** Turns raw detections into an editable element tree in screenshot pixels. */
export function composeDesign(detection: Detection, scale: number, pageWidth: number, pageHeight: number): DesignDocument {
  const { scan, ink, width, height } = detection;
  const doc = createDesign(pageWidth, pageHeight, scan.background.fill);
  const inPicture = (rect: Rect) => ink.images.some((im) => contains(im.rect, rect, 1));

  let nodes: Node[] = [];
  for (const s of scan.surfaces) {
    if (s.irregular && s.rect.w < width * 0.9) continue;
    if (inPicture(s.rect) && !(s.coverage >= 0.95 && s.rect.w >= 60 && s.rect.h >= 24 && !s.gradient)) continue;
    nodes.push(surfaceNode(s));
  }
  for (const im of ink.images) {
    nodes.push(node('image', im.rect, Math.min(0.92, 0.4 + im.variety * 0.012 + im.fill * 0.25), [
      `${im.variety} distinct colour groups`, `${percent(im.fill)} of the box differs from its background`,
    ]));
  }
  nodes = joinPictureCards(nodes);
  for (const d of ink.dividers) nodes.push(node('divider', d.rect, 0.85, ['Thin line of even colour'], { color: d.color }));
  for (const i of detection.icons) if (!inPicture(i.rect)) nodes.push(node('icon', i.rect, 0.5, ['Compact shape that does not behave like text']));
  for (const b of detection.blocks) nodes.push(node('text', b.rect, b.confidence, b.reasons, { block: b }));

  const roots = attach(nodes, width, height);
  nodes.filter((n) => n.kind === 'container').forEach((n) => classifySurface(n, width, height));
  inferHeader(roots, nodes, width);
  for (const n of nodes.filter((h) => h.kind === 'header')) inferNavigation(n.children, nodes);
  if (!nodes.some((n) => n.kind === 'navigation')) inferNavigation(roots, nodes);

  const body = bodySize(detection.blocks);
  const toPage = (r: Rect): Rect => roundRect({ x: r.x / scale, y: r.y / scale, w: r.w / scale, h: r.h / scale });
  const numbering = new Map<string, number>();
  const nameFor = (base: string) => {
    const n = (numbering.get(base) ?? 0) + 1;
    numbering.set(base, n);
    return `${base} ${n}`;
  };

  const emit = (n: Node, parentId: string | null): string => {
    const rect = toPage(n.rect);
    const s = n.surface;
    const role = n.block ? textRole(n.block, body, n.parent) : null;
    const base = role ? { heading: 'Heading', body: 'Paragraph', label: 'Label' }[role]
      : { container: 'Section', header: 'Header', navigation: 'Navigation', card: 'Card', button: 'Button', input: 'Input', image: 'Image', icon: 'Icon', divider: 'Divider', text: 'Text' }[n.kind];
    const el: DesignElement = createElement(n.kind, rect, {
      name: nameFor(base), parentId,
      evidence: { origin: 'detected', confidence: Math.round(n.confidence * 100) / 100, reasons: n.reasons, rect },
      style: createStyle({
        fill: s ? s.fill : n.color, gradient: s?.gradient ?? null, borderColor: s?.borderColor ?? null,
        borderWidth: s ? Math.max(s.borderWidth ? 1 : 0, Math.round(s.borderWidth / scale)) : 0,
        radius: s ? Math.round(Math.min(s.radius / scale, Math.min(rect.w, rect.h) / 2)) : 0,
        shadow: s?.shadow ? { ...s.shadow, y: Math.round(s.shadow.y / scale), blur: Math.round(s.shadow.blur / scale) } : null,
      }),
    });
    if (n.block) {
      const b = n.block;
      el.text = createText({
        role: role!, color: b.color, fontFamily: DEFAULT_FONT, fontSize: commonSize(b.exactSize / scale), fontWeight: b.fontWeight,
        lineHeight: Math.round(b.lineHeight / scale), align: b.align,
        lines: b.lines.map((l) => {
          const abs = toPage(l.rect);
          return { ...abs, x: abs.x - rect.x, y: abs.y - rect.y };
        }),
        provenance: { fontSize: 'estimated', fontWeight: 'estimated', fontFamily: 'unknown' },
      });
    }
    doc.elements[el.id] = el;
    el.children = paintOrder(n.children).map((c) => emit(c, el.id));
    return el.id;
  };
  doc.rootIds = paintOrder(roots).map((n) => emit(n, null));
  unifyRadii(doc);
  return doc;
}

/** Corner estimates scatter by about a pixel, so near-equal radii take the most used value. */
function unifyRadii(doc: DesignDocument): void {
  const rounded = Object.values(doc.elements).filter((el) => el.style.radius > 0);
  const uses = new Map<number, number>();
  rounded.forEach((el) => uses.set(el.style.radius, (uses.get(el.style.radius) ?? 0) + 1));
  const ranked = [...uses].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([radius]) => radius);
  for (const el of rounded) {
    const common = ranked.find((radius) => Math.abs(radius - el.style.radius) <= 1 && radius <= Math.min(el.rect.w, el.rect.h) / 2);
    if (common) el.style = { ...el.style, radius: common };
  }
}
