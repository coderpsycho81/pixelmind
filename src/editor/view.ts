import { create } from 'zustand';
import type { ElementKind, Rect } from '../domain/types';

export type Tool = 'select' | 'pan' | 'draw' | 'pick' | 'measure';
export type Layer = 'source' | 'blend' | 'design';
export type Heatmap = 'off' | 'detail' | 'space' | 'balance' | 'alignment';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 16;

interface Preferences { layer: Layer; blend: number; outlines: boolean; snapping: boolean; rulers: boolean; drawKind: ElementKind }

interface ViewState extends Preferences {
  tool: Tool;
  heatmap: Heatmap;
  zoom: number;
  panX: number;
  panY: number;
  /** Size of the visible canvas area, needed to fit and centre. */
  width: number;
  height: number;
  set: (patch: Partial<Omit<ViewState, 'set'>>) => void;
}

const KEY = 'pixelmind.view';
const DEFAULTS: Preferences = { layer: 'source', blend: 0.5, outlines: true, snapping: true, rulers: true, drawKind: 'container' };

function restore(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Preferences>;
    return {
      layer: ['source', 'blend', 'design'].includes(saved.layer ?? '') ? saved.layer! : DEFAULTS.layer,
      blend: typeof saved.blend === 'number' ? Math.min(1, Math.max(0, saved.blend)) : DEFAULTS.blend,
      outlines: saved.outlines ?? DEFAULTS.outlines, snapping: saved.snapping ?? DEFAULTS.snapping, rulers: saved.rulers ?? DEFAULTS.rulers,
      drawKind: DEFAULTS.drawKind,
    };
  } catch {
    return DEFAULTS;
  }
}

export const useView = create<ViewState>()((set, get) => ({
  ...restore(), tool: 'select', heatmap: 'off', zoom: 1, panX: 0, panY: 0, width: 0, height: 0,
  set: (patch) => {
    set(patch);
    if ('layer' in patch || 'blend' in patch || 'outlines' in patch || 'snapping' in patch || 'rulers' in patch) {
      const { layer, blend, outlines, snapping, rulers } = get();
      try {
        localStorage.setItem(KEY, JSON.stringify({ layer, blend, outlines, snapping, rulers }));
      } catch { /* Preferences are optional; the view still works without them. */ }
    }
  },
}));

/** Zooms while keeping the page point under (x, y) in place. */
export function zoomAt(factor: number, x = useView.getState().width / 2, y = useView.getState().height / 2): void {
  const { zoom, panX, panY, set } = useView.getState();
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor));
  set({ zoom: next, panX: x - ((x - panX) / zoom) * next, panY: y - ((y - panY) / zoom) * next });
}

/** Fits the page width and shows it from the top; tall captures stay readable. */
export function fitPage(pageWidth: number, pageHeight: number, whole = false): void {
  const { width, height, set } = useView.getState();
  if (!width || !height) return;
  const margin = 40;
  const zoom = Math.max(MIN_ZOOM, Math.min(1, (width - margin * 2) / pageWidth, whole ? (height - margin * 2) / pageHeight : Infinity));
  set({ zoom, panX: (width - pageWidth * zoom) / 2, panY: Math.max(margin, whole ? (height - pageHeight * zoom) / 2 : margin) });
}

/** Scrolls a box into view if it is not already visible. */
export function reveal(rect: Rect): void {
  const { zoom, panX, panY, width, height, set } = useView.getState();
  const x = rect.x * zoom + panX, y = rect.y * zoom + panY, w = rect.w * zoom, h = rect.h * zoom;
  if (x + w > 24 && x < width - 24 && y + h > 24 && y < height - 24) return;
  set({ panX: width / 2 - (rect.x + rect.w / 2) * zoom, panY: h > height ? 40 - rect.y * zoom : height / 2 - (rect.y + rect.h / 2) * zoom });
}
