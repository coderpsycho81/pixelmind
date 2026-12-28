import { createDesign, createElement, createId, createStyle, createText, DEFAULT_FONT, emptyTokens, KIND_LABELS } from '../domain/factory';
import {
  SCHEMA_VERSION, type AnalysisResult, type DesignDocument, type DesignElement, type ElementKind, type Gradient, type Page, type Project, type Rect, type TokenSet,
} from '../domain/types';
import { normalizeHex } from '../vision/color';

const FORMAT = 'pixelmind-project';

export class ProjectFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectFileError';
  }
}

async function toDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/png'};base64,${btoa(binary)}`;
}

function fromDataUrl(url: unknown): Blob | null {
  const match = typeof url === 'string' ? /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url) : null;
  if (!match) return null;
  try {
    return new Blob([Uint8Array.from(atob(match[2]!), (c) => c.charCodeAt(0))], { type: match[1]! });
  } catch {
    return null;
  }
}

export async function serializeProject(project: Project, loadImage: (id: string) => Promise<Blob | null>): Promise<string> {
  const images: Record<string, string> = {};
  for (const page of project.pages) {
    const blob = await loadImage(page.screenshot.imageId);
    if (blob) images[page.screenshot.imageId] = await toDataUrl(blob);
  }
  return JSON.stringify({ format: FORMAT, schemaVersion: SCHEMA_VERSION, project, images });
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Loose => (isObject(v) ? v : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number, min = -1e6, max = 1e6) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const str = (v: unknown, fallback: string, max = 200) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback);
const hex = (v: unknown) => (typeof v === 'string' ? normalizeHex(v) : null);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T) => (options.includes(v as T) ? (v as T) : fallback);

function readRect(value: unknown, fallback: Rect): Rect {
  const r = obj(value);
  return { x: num(r.x, fallback.x), y: num(r.y, fallback.y), w: num(r.w, fallback.w, 0), h: num(r.h, fallback.h, 0) };
}

function readGradient(value: unknown): Gradient | null {
  if (!isObject(value)) return null;
  const stops = list(value.stops).map(obj).flatMap((s) => {
    const color = hex(s.color);
    return color ? [{ color, at: num(s.at, 0, 0, 1) }] : [];
  });
  return stops.length >= 2 ? { angle: num(value.angle, 180, 0, 360), stops } : null;
}

function readElement(id: string, value: unknown): DesignElement {
  const e = obj(value), s = obj(e.style), t = obj(e.text), v = obj(t.provenance), r = obj(e.responsive), ev = obj(e.evidence), sh = obj(s.shadow);
  const kind = oneOf(e.kind, Object.keys(KIND_LABELS) as ElementKind[], 'container');
  const rect = readRect(e.rect, { x: 0, y: 0, w: 10, h: 10 });
  return createElement(kind, rect, {
    id, name: str(e.name, KIND_LABELS[kind]), visible: e.visible !== false, locked: e.locked === true,
    style: createStyle({
      fill: hex(s.fill), gradient: readGradient(s.gradient), borderColor: hex(s.borderColor), borderWidth: num(s.borderWidth, 0, 0, 200),
      radius: num(s.radius, 0, 0, 5000), opacity: num(s.opacity, 1, 0, 1),
      shadow: isObject(s.shadow) ? { y: num(sh.y, 0, -200, 200), blur: num(sh.blur, 0, 0, 400), color: hex(sh.color) ?? '#000000', alpha: num(sh.alpha, 0.1, 0, 1) } : null,
    }),
    text: kind === 'text' || isObject(e.text) ? createText({
      content: typeof t.content === 'string' ? t.content.slice(0, 20_000) : '', role: oneOf(t.role, ['heading', 'body', 'label'] as const, 'body'),
      color: hex(t.color) ?? '#111111', fontFamily: str(t.fontFamily, DEFAULT_FONT), fontSize: num(t.fontSize, 16, 1, 1000),
      fontWeight: num(t.fontWeight, 400, 100, 900), lineHeight: num(t.lineHeight, 24, 1, 2000), letterSpacing: num(t.letterSpacing, 0, -100, 100),
      align: oneOf(t.align, ['left', 'center', 'right'] as const, 'left'), lines: list(t.lines).slice(0, 2000).map((l) => readRect(l, { x: 0, y: 0, w: 10, h: 10 })),
      provenance: {
        fontSize: oneOf(v.fontSize, ['estimated', 'edited'] as const, 'estimated'), fontWeight: oneOf(v.fontWeight, ['estimated', 'edited'] as const, 'estimated'),
        fontFamily: oneOf(v.fontFamily, ['unknown', 'edited'] as const, 'unknown'),
      },
    }) : null,
    responsive: { stackAt: oneOf(r.stackAt, ['auto', 'tablet', 'mobile', 'never'] as const, 'auto'), hideOnTablet: r.hideOnTablet === true, hideOnMobile: r.hideOnMobile === true },
    evidence: { origin: oneOf(ev.origin, ['detected', 'manual'] as const, 'manual'), confidence: num(ev.confidence, 0, 0, 1), reasons: list(ev.reasons).filter((x) => typeof x === 'string').slice(0, 12), rect: readRect(ev.rect, rect) },
  });
}

/** Rebuilds the tree from scratch so broken links or cycles cannot survive. */
function readDesign(value: unknown, width: number, height: number): DesignDocument {
  const d = obj(value), source = obj(d.elements);
  const design = createDesign(width, height, hex(d.background) ?? '#ffffff');
  const visit = (ids: unknown, parentId: string | null, depth: number): string[] => list(ids).flatMap((id) => {
    if (typeof id !== 'string' || !Object.hasOwn(source, id) || Object.hasOwn(design.elements, id) || depth > 100) return [];
    const el = readElement(id, source[id]);
    design.elements[id] = el;
    el.parentId = parentId;
    el.children = visit(obj(source[id]).children, id, depth + 1);
    return [id];
  });
  design.rootIds = visit(d.rootIds, null, 0);
  return design;
}

function readTokens(value: unknown): TokenSet {
  const t = obj(value);
  const sizes = (v: unknown) => list(v).slice(0, 100).map(obj).map((s) => ({ id: createId(), name: str(s.name, 'token', 60), value: num(s.value, 0, 0) }));
  return {
    ...emptyTokens(),
    colors: list(t.colors).slice(0, 100).map(obj).flatMap((c) => { const v = hex(c.value); return v ? [{ id: createId(), name: str(c.name, 'color', 60), value: v }] : []; }),
    spacing: sizes(t.spacing), radii: sizes(t.radii),
    type: list(t.type).slice(0, 100).map(obj).map((x) => ({ id: createId(), name: str(x.name, 'type', 60), size: num(x.size, 16, 1, 1000), weight: num(x.weight, 400, 100, 900), lineHeight: num(x.lineHeight, 24, 1, 2000), family: str(x.family, DEFAULT_FONT) })),
  };
}

/** Analysis is optional: anything incomplete is dropped and can be recomputed. */
function readAnalysis(value: unknown): AnalysisResult | null {
  if (!isObject(value)) return null;
  const m = obj(value.metrics), heat = obj(value.heat);
  const cells = num(heat.cols, 0) * num(heat.rows, 0);
  const complete = Array.isArray(value.palette) && value.palette.every((c) => isObject(c) && hex(c.hex) && typeof c.share === 'number')
    && Array.isArray(value.gradients) && Array.isArray(value.warnings) && isObject(value.counts)
    && [m.alignments, m.spacing, m.radii, m.typeSizes].every(Array.isArray) && isObject(m.balance) && typeof m.density === 'number'
    && cells > 0 && [heat.detail, heat.mass].every((a) => Array.isArray(a) && a.length === cells && a.every((n) => typeof n === 'number'));
  return complete ? (value as unknown as AnalysisResult) : null;
}

/** Parses a project file. Everything is validated because files can come from anywhere. */
export function parseProjectFile(text: string): { project: Project; images: Map<string, Blob> } {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    throw new ProjectFileError('This file is not valid JSON, so it cannot be a PIXELMIND project.');
  }
  if (!isObject(root) || root.format !== FORMAT || !isObject(root.project)) throw new ProjectFileError('This JSON file is not a PIXELMIND project.');
  if (num(root.schemaVersion, 0) > SCHEMA_VERSION) throw new ProjectFileError('This project was made with a newer version of PIXELMIND.');
  const source = root.project, blobs = obj(root.images), images = new Map<string, Blob>();
  const activeIndex = list(source.pages).findIndex((p) => obj(p).id === source.activePageId);
  const pages = list(source.pages).map((value, i): Page => {
    const p = obj(value), s = obj(p.screenshot);
    const blob = typeof s.imageId === 'string' && Object.hasOwn(blobs, s.imageId) ? fromDataUrl(blobs[s.imageId]) : null;
    if (!blob) throw new ProjectFileError(`The screenshot for page ${i + 1} is missing or damaged in this file.`);
    const imageId = createId();
    images.set(imageId, blob);
    const width = Math.round(num(s.width, 0, 0, 20000)), height = Math.round(num(s.height, 0, 0, 20000));
    if (!width || !height) throw new ProjectFileError(`Page ${i + 1} has no usable dimensions.`);
    return {
      id: createId(), name: str(p.name, `Page ${i + 1}`),
      screenshot: { imageId, fileName: str(s.fileName, 'screenshot.png'), mime: blob.type, width, height, byteSize: blob.size, sha256: typeof s.sha256 === 'string' ? s.sha256.slice(0, 64) : null },
      analysis: readAnalysis(p.analysis), design: readDesign(p.design, width, height),
    };
  });
  const now = Date.now();
  return {
    images,
    project: {
      id: createId(), schemaVersion: SCHEMA_VERSION, name: str(source.name, 'Imported project'), createdAt: num(source.createdAt, now, 0, 1e15), updatedAt: now,
      isSample: false, pages, activePageId: (pages[activeIndex] ?? pages[0])?.id ?? null, tokens: readTokens(source.tokens),
    },
  };
}
