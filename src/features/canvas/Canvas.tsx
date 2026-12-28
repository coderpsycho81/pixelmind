import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createElement as createDesignElement, createStyle } from '../../domain/factory';
import { intersection, roundRect } from '../../domain/rect';
import { ancestors, hitTest, isLocked, translate, updateElement, walk } from '../../domain/tree';
import type { DesignDocument, DesignElement, Page, Rect } from '../../domain/types';
import { HANDLES, measureBetween, resizeRect, selectionBounds, snapRect, snapTargets, type Edges, type GuideLine, type Handle, type Measurement } from '../../editor/geometry';
import { actions, currentDesign, useEditor } from '../../editor/store';
import { fitPage, useView, zoomAt } from '../../editor/view';
import { makeCanvas } from '../../render/images';
import { cx } from '../../ui/controls';
import { toast } from '../../ui/toast';
import { pickRegion } from '../../vision/pick';
import { liveMetrics } from '../projects';
import { useBitmap } from '../usePage';
import { RULER, paintCanvas, paintRuler } from './paint';
import { tr } from '../../i18n';

type Point = { x: number; y: number };
type Drag =
  | { type: 'pan'; start: Point; panX: number; panY: number }
  | { type: 'move'; start: Point; ids: string[]; bounds: Rect; targets: Rect[]; moved: boolean; clickId: string | null }
  | { type: 'resize'; start: Point; id: string; handle: Handle; rect: Rect; targets: Rect[] }
  | { type: 'marquee' | 'draw' | 'measure'; start: Point; additive: boolean };

const SNAP_DISTANCE = 6;
const CURSORS: Record<Handle, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };
const between = (a: Point, b: Point): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

function handleEdges(handle: Handle): Edges {
  return {
    x: handle.includes('w') ? ['start'] : handle.includes('e') ? ['end'] : [],
    y: handle.includes('n') ? ['start'] : handle.includes('s') ? ['end'] : [],
  };
}

function visibleElements(doc: DesignDocument): DesignElement[] {
  const list: DesignElement[] = [];
  walk(doc, (el) => { if (!el.visible) return false; list.push(el); return undefined; });
  return list;
}

function MeasureLabel({ m, toScreen }: { m: Measurement; toScreen: (x: number, y: number) => [number, number] }) {
  const [x0, y0] = toScreen(m.x0, m.y0), [x1, y1] = toScreen(m.x1, m.y1);
  const text = `${Math.round(m.value * 10) / 10}`, w = text.length * 7 + 8;
  const cxPos = (x0 + x1) / 2, cyPos = (y0 + y1) / 2;
  const vertical = m.axis === 'y';
  return (
    <g>
      <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--color-magenta)" />
      {[[x0, y0], [x1, y1]].map(([x, y], i) => <line key={i} x1={x! - (vertical ? 4 : 0)} x2={x! + (vertical ? 4 : 0)} y1={y! - (vertical ? 0 : 4)} y2={y! + (vertical ? 0 : 4)} stroke="var(--color-magenta)" />)}
      <rect x={cxPos - w / 2 + (vertical ? w / 2 + 6 : 0)} y={cyPos - 8 - (vertical ? 0 : 14)} width={w} height={16} rx={2} fill="var(--color-magenta)" />
      <text x={cxPos + (vertical ? w / 2 + 6 : 0)} y={cyPos + 4 - (vertical ? 0 : 14)} textAnchor="middle" fontSize={11} fontWeight={600} fill="#141414">{text}</text>
    </g>
  );
}

export function Canvas({ page }: { page: Page }) {
  const doc = page.design;
  const view = useView();
  const selection = useEditor((s) => s.selection);
  const { bitmap, missing } = useBitmap(page.screenshot.imageId);
  const host = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const rulerX = useRef<HTMLCanvasElement>(null);
  const rulerY = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const pixels = useRef<{ id: string; data: ImageData } | null>(null);
  const fitted = useRef<string | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<number | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [alt, setAlt] = useState(false);
  const [space, setSpace] = useState(false);
  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [box, setBox] = useState<{ type: 'marquee' | 'draw' | 'measure'; from: Point; to: Point } | null>(null);
  const { zoom, panX, panY, width, height, tool, layer, blend, heatmap, outlines, rulers } = view;

  useLayoutEffect(() => {
    const element = host.current!;
    const observer = new ResizeObserver(() => useView.getState().set({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width || fitted.current === page.id) return;
    fitted.current = page.id;
    fitPage(doc.width, doc.height);
  }, [page.id, doc.width, doc.height, width]);

  const metrics = useMemo(() => (heatmap === 'off' ? null : liveMetrics(page)), [heatmap, page]);
  const bounds = useMemo(() => selectionBounds(doc, selection), [doc, selection]);

  useLayoutEffect(() => {
    const canvas = surface.current;
    if (!canvas || !width || !height) return;
    const frame = requestAnimationFrame(() => {
      const dpr = window.devicePixelRatio || 1;
      const size = (c: HTMLCanvasElement, w: number, h: number) => {
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      };
      size(canvas, width, height);
      paintCanvas(canvas.getContext('2d')!, { doc, bitmap, layer, blend, heatmap, heat: page.analysis?.heat ?? null, heatScale: page.analysis?.scale ?? 1, metrics, zoom, panX, panY, width, height, dpr });
      if (rulers && rulerX.current && rulerY.current) {
        size(rulerX.current, width, RULER);
        size(rulerY.current, RULER, height);
        paintRuler(rulerX.current.getContext('2d')!, 'x', width, zoom, panX, bounds && [bounds.x, bounds.x + bounds.w], dpr);
        paintRuler(rulerY.current.getContext('2d')!, 'y', height, zoom, panY, bounds && [bounds.y, bounds.y + bounds.h], dpr);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [doc, bitmap, layer, blend, heatmap, metrics, page.analysis, zoom, panX, panY, width, height, rulers, bounds]);

  useEffect(() => {
    const element = host.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = element.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * unit)) * 0.006), e.clientX - rect.left, e.clientY - rect.top);
      else {
        const { panX: px, panY: py, set } = useView.getState();
        const sideways = e.shiftKey && !e.deltaX;
        set({ panX: px - (sideways ? e.deltaY : e.deltaX) * unit, panY: py - (sideways ? 0 : e.deltaY) * unit });
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && Boolean(e.target.closest('input, textarea, select, button, a, dialog, [role="tree"]'));
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt') { setAlt(true); e.preventDefault(); }
      if (e.key === ' ' && !typing(e)) { setSpace(true); e.preventDefault(); }
      if (e.key === 'Escape' && drag.current) { useEditor.getState().cancelGesture(); drag.current = null; setGuides([]); setBox(null); }
    };
    const up = (e: KeyboardEvent) => { if (e.key === 'Alt') setAlt(false); if (e.key === ' ') setSpace(false); };
    const blur = () => { setAlt(false); setSpace(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);

  const toPage = (e: { clientX: number; clientY: number }): Point => {
    const rect = host.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left - panX) / zoom, y: (e.clientY - rect.top - panY) / zoom };
  };
  const toScreen = (x: number, y: number): [number, number] => [x * zoom + panX, y * zoom + panY];

  const smartPick = (p: Point) => {
    if (!bitmap) return;
    if (pixels.current?.id !== page.screenshot.imageId) {
      const [, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      pixels.current = { id: page.screenshot.imageId, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height) };
    }
    const region = pickRegion(pixels.current.data, p.x, p.y);
    if (!region) return;
    if (region.rect.w < 4 || region.rect.h < 4) { toast(tr('That spot is too small to pick. Zoom in or click a flatter area.')); return; }
    if (region.rect.w * region.rect.h > doc.width * doc.height * 0.9) { toast(tr('That is the page background. Click inside a box, button or picture.')); return; }
    const existing = visibleElements(doc).find((el) => {
      const shared = intersection(el.rect, region.rect);
      return shared && (shared.w * shared.h) / (el.rect.w * el.rect.h + region.rect.w * region.rect.h - shared.w * shared.h) > 0.88;
    });
    if (existing) { useEditor.getState().select([existing.id]); return; }
    actions.insert(createDesignElement('container', region.rect, {
      name: 'Picked region', style: createStyle({ fill: region.fill }),
      evidence: { origin: 'detected', confidence: Math.round(Math.min(0.9, 0.3 + region.solidity * 0.55) * 100) / 100, rect: region.rect, reasons: ['Picked by hand from pixels of matching colour', `${Math.round(region.solidity * 100)}% of its box is that colour`] },
    }), 'Pick region');
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button === 2) return;
    host.current!.focus({ preventScroll: true });
    host.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      useEditor.getState().cancelGesture();
      drag.current = null;
      setBox(null);
      const [a, b] = [...pointers.current.values()];
      pinch.current = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      return;
    }
    const p = toPage(e);
    if (e.button === 1 || tool === 'pan' || space) { drag.current = { type: 'pan', start: { x: e.clientX, y: e.clientY }, panX, panY }; return; }
    if (tool === 'pick') { smartPick(p); return; }
    if (tool === 'draw' || tool === 'measure') { drag.current = { type: tool, start: p, additive: false }; setBox({ type: tool, from: p, to: p }); return; }

    const handle = (e.target as Element).getAttribute('data-handle') as Handle | null;
    if (handle && selection.length === 1) {
      const id = selection[0]!;
      useEditor.getState().beginGesture();
      drag.current = { type: 'resize', start: p, id, handle, rect: doc.elements[id]!.rect, targets: snapTargets(doc, [id]) };
      return;
    }
    let hit = hitTest(doc, p.x, p.y);
    if (hit && (e.ctrlKey || e.metaKey)) hit = doc.elements[hit]!.parentId ?? hit;
    // Dragging inside an already selected parent moves that parent, not the child under the pointer.
    const held = hit ? selection.find((id) => id === hit || ancestors(doc, hit!).includes(id)) : undefined;
    if (!hit) { drag.current = { type: 'marquee', start: p, additive: e.shiftKey }; setBox({ type: 'marquee', from: p, to: p }); if (!e.shiftKey) useEditor.getState().select([]); return; }
    if (e.shiftKey) { useEditor.getState().select([hit], true); return; }
    if (!held) useEditor.getState().select([hit]);
    const ids = (held ? selection : [hit]).filter((id) => !isLocked(doc, id));
    const moving = selectionBounds(doc, ids);
    if (moving) drag.current = { type: 'move', start: p, ids, bounds: moving, targets: snapTargets(doc, ids), moved: false, clickId: held && held !== hit ? hit : null };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()], rect = host.current!.getBoundingClientRect();
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      zoomAt(distance / pinch.current, (a!.x + b!.x) / 2 - rect.left, (a!.y + b!.y) / 2 - rect.top);
      pinch.current = distance;
      return;
    }
    const d = drag.current, p = toPage(e);
    if (!d) { setHover(tool === 'select' ? hitTest(doc, p.x, p.y) : null); return; }
    if (d.type === 'pan') { view.set({ panX: d.panX + e.clientX - d.start.x, panY: d.panY + e.clientY - d.start.y }); return; }
    const threshold = view.snapping && !e.altKey ? SNAP_DISTANCE / zoom : 0;
    if (d.type === 'move') {
      let dx = Math.round(p.x - d.start.x), dy = Math.round(p.y - d.start.y);
      if (!d.moved && Math.hypot(dx, dy) * zoom < 3) return;
      if (!d.moved) { d.moved = true; useEditor.getState().beginGesture(); }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const snap = threshold ? snapRect({ ...d.bounds, x: d.bounds.x + dx, y: d.bounds.y + dy }, d.targets, threshold) : null;
      if (snap) { dx += e.shiftKey && dx === 0 ? 0 : Math.round(snap.dx); dy += e.shiftKey && dy === 0 ? 0 : Math.round(snap.dy); }
      setGuides(snap?.guides ?? []);
      useEditor.getState().previewGesture((base) => translate(base, d.ids, dx, dy));
      return;
    }
    if (d.type === 'resize') {
      let dx = Math.round(p.x - d.start.x), dy = Math.round(p.y - d.start.y);
      const edges = handleEdges(d.handle);
      const snap = threshold && !e.shiftKey ? snapRect(resizeRect(d.rect, d.handle, dx, dy), d.targets, threshold, edges) : null;
      if (snap) { dx += Math.round(snap.dx); dy += Math.round(snap.dy); }
      setGuides(snap?.guides ?? []);
      useEditor.getState().previewGesture((base) => updateElement(base, d.id, { rect: resizeRect(d.rect, d.handle, dx, dy, e.shiftKey) }));
      return;
    }
    let to = p;
    if (d.type === 'measure' && !e.shiftKey) to = Math.abs(p.x - d.start.x) > Math.abs(p.y - d.start.y) ? { x: p.x, y: d.start.y } : { x: d.start.x, y: p.y };
    setBox({ type: d.type, from: d.start, to });
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current) { if (pointers.current.size < 2) pinch.current = null; return; }
    const d = drag.current;
    drag.current = null;
    setGuides([]);
    if (!d) return;
    if (d.type === 'move') {
      if (d.moved) useEditor.getState().endGesture('Move');
      else if (d.clickId) useEditor.getState().select([d.clickId]);
    } else if (d.type === 'resize') useEditor.getState().endGesture('Resize');
    else if (d.type === 'marquee' && box) {
      setBox(null);
      const area = between(box.from, box.to);
      if (area.w * zoom < 3 && area.h * zoom < 3) return;
      const hits = visibleElements(doc).filter((el) => !isLocked(doc, el.id) && area.x <= el.rect.x && area.y <= el.rect.y && area.x + area.w >= el.rect.x + el.rect.w && area.y + area.h >= el.rect.y + el.rect.h);
      const ids = new Set(hits.map((el) => el.id));
      const tops = hits.filter((el) => !ancestors(doc, el.id).some((a) => ids.has(a))).map((el) => el.id);
      useEditor.getState().select(d.additive ? [...new Set([...selection, ...tops])] : tops);
    } else if (d.type === 'draw' && box) {
      setBox(null);
      const rect = roundRect(between(box.from, box.to));
      if (rect.w >= 4 || rect.h >= 4) { actions.draw(view.drawKind, rect); view.set({ tool: 'select' }); }
    }
  };

  const elements = useMemo(() => visibleElements(doc), [doc]);
  const single = selection.length === 1 ? doc.elements[selection[0]!] : undefined;
  const hovered = hover ? doc.elements[hover] : undefined;
  const measurements = useMemo((): Measurement[] => {
    if (selection.length === 2) {
      const [a, b] = selection.map((id) => doc.elements[id]);
      return a && b ? measureBetween(a.rect, b.rect) : [];
    }
    if (alt && single && hovered && hovered.id !== single.id) return measureBetween(single.rect, hovered.rect);
    return [];
  }, [alt, doc, hovered, selection, single]);

  const outline = (r: Rect, props: Record<string, string | number>, key?: string) => {
    const [x, y] = toScreen(r.x, r.y);
    return <rect key={key} x={x} y={y} width={r.w * zoom} height={r.h * zoom} fill="none" {...props} />;
  };
  const cursor = space || tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : 'crosshair';

  return (
    <div className="relative size-full overflow-hidden bg-well">
      <div ref={host} tabIndex={0} role="application" aria-label={tr('Canvas for {0}. Arrow keys move the selection. Use the layers panel to select elements by keyboard.', page.name)} data-canvas
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => setHover(null)}
        className="absolute inset-0 touch-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-2" style={{ cursor }}>
        <canvas ref={surface} className="pointer-events-none absolute inset-0 size-full" />
        <svg className="absolute inset-0 size-full overflow-hidden">
          {outline({ x: 0, y: 0, w: doc.width, h: doc.height }, { stroke: 'var(--color-line-strong)' })}
          {outlines && heatmap === 'off' && elements.map((el) => {
            const uncertain = el.evidence.origin === 'detected' && el.evidence.confidence < 0.6;
            return outline(el.rect, { stroke: uncertain ? 'var(--color-yellow)' : 'var(--color-cyan)', strokeOpacity: 0.55, ...(uncertain ? { strokeDasharray: '4 3' } : {}) }, el.id);
          })}
          {hovered && !selection.includes(hovered.id) && outline(hovered.rect, { stroke: 'var(--color-cyan)', strokeWidth: 2 })}
          {selection.map((id) => doc.elements[id] && outline(doc.elements[id].rect, { stroke: 'var(--color-cyan)', strokeWidth: 2 }, id))}
          {guides.map((g) => {
            const [x0, y0] = g.axis === 'x' ? toScreen(g.position, g.from) : toScreen(g.from, g.position);
            const [x1, y1] = g.axis === 'x' ? toScreen(g.position, g.to) : toScreen(g.to, g.position);
            return <line key={`${g.axis}${g.position}`} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--color-magenta)" />;
          })}
          {measurements.map((m, i) => <MeasureLabel key={i} m={m} toScreen={toScreen} />)}
          {single && !isLocked(doc, single.id) && tool === 'select' && HANDLES.map((h) => {
            const r = single.rect;
            const [x, y] = toScreen(r.x + (h.includes('e') ? r.w : h.includes('w') ? 0 : r.w / 2), r.y + (h.includes('s') ? r.h : h.includes('n') ? 0 : r.h / 2));
            if (h.length === 1 && (h === 'n' || h === 's' ? r.w : r.h) * zoom < 28) return null;
            return <rect key={h} data-handle={h} x={x - 4} y={y - 4} width={8} height={8} rx={1} fill="#141414" stroke="var(--color-cyan)" strokeWidth={1.5} style={{ cursor: CURSORS[h] }} />;
          })}
          {bounds && selection.length > 0 && (() => {
            const [x, y] = toScreen(bounds.x + bounds.w / 2, bounds.y + bounds.h);
            const text = `${Math.round(bounds.w)} × ${Math.round(bounds.h)}`, w = text.length * 6.4 + 12;
            return <g><rect x={x - w / 2} y={y + 9} width={w} height={17} rx={2} fill="var(--color-cyan)" /><text x={x} y={y + 21} textAnchor="middle" fontSize={11} fontWeight={600} fill="#141414">{text}</text></g>;
          })()}
          {box && box.type !== 'measure' && outline(between(box.from, box.to), { stroke: 'var(--color-cyan)', fill: 'rgb(56 189 216 / 0.12)' })}
          {box?.type === 'measure' && (() => {
            const [x0, y0] = toScreen(box.from.x, box.from.y), [x1, y1] = toScreen(box.to.x, box.to.y);
            const text = `${Math.round(Math.hypot(box.to.x - box.from.x, box.to.y - box.from.y) * 10) / 10}px`, w = text.length * 6.6 + 12;
            return <g><line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--color-magenta)" strokeWidth={1.5} /><circle cx={x0} cy={y0} r={3} fill="var(--color-magenta)" /><circle cx={x1} cy={y1} r={3} fill="var(--color-magenta)" />
              <rect x={x1 + 10} y={y1 + 10} width={w} height={18} rx={2} fill="var(--color-magenta)" /><text x={x1 + 10 + w / 2} y={y1 + 23} textAnchor="middle" fontSize={11} fontWeight={600} fill="#141414">{text}</text></g>;
          })()}
        </svg>
      </div>
      {rulers && (
        <div aria-hidden className="pointer-events-none">
          <canvas ref={rulerX} className="absolute top-0 left-0 h-5 w-full border-b border-line bg-panel" />
          <canvas ref={rulerY} className="absolute top-0 left-0 h-full w-5 border-r border-line bg-panel" />
          <span className="absolute top-0 left-0 size-5 border-r border-b border-line bg-panel" />
        </div>
      )}
      {missing && <p role="alert" className="absolute inset-x-0 top-10 mx-auto w-fit rounded-md border border-red/50 bg-panel px-4 py-2 text-red">{tr('The stored screenshot for this page could not be opened. The design is still editable.')}</p>}
      {elements.length === 0 && currentDesign() && (
        <p className={cx('pointer-events-none absolute inset-x-0 bottom-20 mx-auto w-fit max-w-md rounded-md bg-raised px-4 py-2 text-center text-soft shadow-pop')}>{tr('No elements on this page. Draw one, or use the smart pick tool on the screenshot.')}</p>
      )}
    </div>
  );
}
