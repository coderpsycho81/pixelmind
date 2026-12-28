import type {
  DesignDocument, DesignElement, ElementKind, ElementStyle, Page, Project, Rect, ScreenshotMeta, TextStyle, TokenSet,
} from './types';
import { SCHEMA_VERSION } from './types';

/** randomUUID only exists on secure origins, so plain-http hosting needs the fallback. */
export function createId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const DEFAULT_FONT = 'system-ui, sans-serif';

export const KIND_LABELS: Record<ElementKind, string> = {
  container: 'Container', header: 'Header', navigation: 'Navigation', card: 'Card', button: 'Button',
  input: 'Input', image: 'Image', icon: 'Icon', text: 'Text', divider: 'Divider',
};

export const CONTAINER_KINDS: ReadonlySet<ElementKind> = new Set(['container', 'header', 'navigation', 'card', 'button', 'input']);

export function createStyle(patch: Partial<ElementStyle> = {}): ElementStyle {
  return {
    fill: null, gradient: null, borderColor: null, borderWidth: 0, radius: 0, shadow: null, opacity: 1, ...patch,
  };
}

export function createText(patch: Partial<TextStyle> = {}): TextStyle {
  return {
    content: '', role: 'body', color: '#111111', fontFamily: DEFAULT_FONT, fontSize: 16, fontWeight: 400,
    lineHeight: 24, letterSpacing: 0, align: 'left', lines: [],
    provenance: { fontSize: 'edited', fontWeight: 'edited', fontFamily: 'unknown' }, ...patch,
  };
}

export function createElement(kind: ElementKind, rect: Rect, patch: Partial<DesignElement> = {}): DesignElement {
  return {
    id: createId(), name: KIND_LABELS[kind], kind, parentId: null, children: [], rect, visible: true, locked: false,
    style: createStyle(), text: kind === 'text' ? createText() : null,
    responsive: { stackAt: 'auto', hideOnTablet: false, hideOnMobile: false },
    evidence: { origin: 'manual', confidence: 1, reasons: ['Created by hand'], rect },
    ...patch,
  };
}

export function createDesign(width: number, height: number, background = '#ffffff'): DesignDocument {
  return { width, height, background, rootIds: [], elements: {} };
}

export const emptyTokens = (): TokenSet => ({ colors: [], spacing: [], radii: [], type: [] });

export function createPage(name: string, screenshot: ScreenshotMeta): Page {
  return { id: createId(), name, screenshot, analysis: null, design: createDesign(screenshot.width, screenshot.height) };
}

export function createProject(name: string, isSample = false): Project {
  const now = Date.now();
  return {
    id: createId(), schemaVersion: SCHEMA_VERSION, name, createdAt: now, updatedAt: now, isSample,
    pages: [], activePageId: null, tokens: emptyTokens(),
  };
}
