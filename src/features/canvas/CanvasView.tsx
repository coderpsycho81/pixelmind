import { BoxSelect, Hand, Magnet, Minus, MousePointer2, PanelLeft, PanelRight, PencilRuler, Plus, RefreshCw, Ruler, SquarePen, Wand, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { AnalysisCancelled } from '../../analysis/client';
import type { Progress } from '../../analysis/pipeline';
import { KIND_LABELS } from '../../domain/factory';
import type { ElementKind, Page } from '../../domain/types';
import { useEditor } from '../../editor/store';
import { fitPage, useView, zoomAt, type Heatmap, type Layer, type Tool } from '../../editor/view';
import { Button, IconButton, Modal, Segmented, Slider, cx } from '../../ui/controls';
import { ProgressPanel } from '../../ui/shell';
import { toast, toastError } from '../../ui/toast';
import { Inspector } from '../panels/Inspector';
import { LayersPanel } from '../panels/LayersPanel';
import { reanalyseActivePage } from '../projects';
import { Canvas } from './Canvas';
import { tr } from '../../i18n';

const TOOLS: [Tool, string, string, LucideIcon][] = [
  ['select', 'Select', 'V', MousePointer2], ['pan', 'Pan', 'H', Hand], ['draw', 'Draw element', 'R', SquarePen], ['pick', 'Smart pick', 'W', Wand], ['measure', 'Pixel ruler', 'M', Ruler],
];
const DRAWABLE: ElementKind[] = ['container', 'card', 'button', 'text', 'image', 'input', 'divider'];
const HEATMAPS: { value: Heatmap; label: string; note: string }[] = [
  { value: 'off', label: 'No heatmap', note: '' },
  { value: 'detail', label: 'Dense areas', note: 'Warmer cells hold more edges and detail.' },
  { value: 'space', label: 'Whitespace', note: 'Cyan cells hold almost no detail.' },
  { value: 'alignment', label: 'Alignment', note: 'Lines shared by three or more elements, with the count.' },
  { value: 'balance', label: 'Visual balance', note: 'Warmer cells differ more from the background. The cross marks their centre of mass.' },
];

function PageTabs({ page }: { page: Page }) {
  const pages = useEditor((s) => s.project!.pages);
  if (pages.length < 2) return null;
  return (
    <div className="border-b border-line p-2">
      <label className="sr-only" htmlFor="page-select">{tr('Page')}</label>
      <select id="page-select" value={page.id} onChange={(e) => useEditor.getState().setActivePage(e.target.value)} className="h-7 w-full rounded-sm bg-well px-2 text-xs [&>option]:bg-raised">
        {pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}

export function CanvasView({ page }: { page: Page }) {
  const view = useView();
  // On narrow screens panels open over the canvas, one at a time.
  const [panel, setPanel] = useState<'layers' | 'inspector' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const abort = useRef<AbortController | null>(null);
  const heat = HEATMAPS.find((h) => h.value === view.heatmap)!;

  const reanalyse = async () => {
    setConfirming(false);
    abort.current = new AbortController();
    setProgress({ stage: 'Preparing', value: 0 });
    try {
      await reanalyseActivePage(setProgress, abort.current.signal);
      toast(tr('Page analysed again. Undo brings back your previous version.'));
    } catch (error) {
      if (!(error instanceof AnalysisCancelled)) toastError(error);
    }
    setProgress(null);
  };

  const side = 'z-10 flex w-64 shrink-0 flex-col bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:w-72 max-lg:max-w-[85vw] max-lg:shadow-pop';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="toolbar" aria-label={tr('Canvas tools')} className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-panel px-2">
        <IconButton icon={PanelLeft} data-tour="layers-toggle" label={tr('Layers panel')} className="lg:hidden" pressed={panel === 'layers'} onClick={() => setPanel(panel === 'layers' ? null : 'layers')} />
        <div data-tour="tools" className="flex shrink-0 items-center gap-1">{TOOLS.map(([tool, label, key, icon]) => <IconButton key={tool} icon={icon} label={tr(label)} shortcut={key} pressed={view.tool === tool} onClick={() => view.set({ tool })} />)}</div>
        {view.tool === 'draw' && (
          <select aria-label={tr('Element to draw')} value={view.drawKind} onChange={(e) => view.set({ drawKind: e.target.value as ElementKind })} className="h-7 rounded-sm bg-well px-1.5 text-xs [&>option]:bg-raised">
            {DRAWABLE.map((k) => <option key={k} value={k}>{tr(KIND_LABELS[k])}</option>)}
          </select>
        )}
        <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-line" />
        <Segmented<Layer> label={tr('Canvas view')} className="shrink-0" tour="layer-view" value={view.layer} onChange={(layer) => view.set({ layer })} options={[{ value: 'source', label: tr('Source') }, { value: 'blend', label: tr('Blend') }, { value: 'design', label: tr('Design') }]} />
        {view.layer === 'blend' && <Slider label={tr('Design')} className="w-44 shrink-0" value={view.blend} onChange={(blend) => view.set({ blend })} />}
        <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-line" />
        <IconButton icon={BoxSelect} label={tr('Element outlines')} shortcut="O" pressed={view.outlines} onClick={() => view.set({ outlines: !view.outlines })} />
        <IconButton icon={Magnet} label={tr('Snap to edges and centres')} pressed={view.snapping} onClick={() => view.set({ snapping: !view.snapping })} />
        <IconButton icon={PencilRuler} label={tr('Rulers')} pressed={view.rulers} onClick={() => view.set({ rulers: !view.rulers })} />
        <select aria-label={tr('Layout heatmap')} value={view.heatmap} disabled={!page.analysis} onChange={(e) => view.set({ heatmap: e.target.value as Heatmap })} className="ml-1 h-7 shrink-0 rounded-sm bg-well px-1.5 text-xs [&>option]:bg-raised">
          {HEATMAPS.map((h) => <option key={h.value} value={h.value}>{tr(h.label)}</option>)}
        </select>
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-3">
          <Button tone="quiet" icon={RefreshCw} onClick={() => setConfirming(true)}>{tr('Analyse again')}</Button>
          <IconButton icon={PanelRight} data-tour="inspector-toggle" label={tr('Inspector panel')} className="lg:hidden" pressed={panel === 'inspector'} onClick={() => setPanel(panel === 'inspector' ? null : 'inspector')} />
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        <aside data-tour="layers" aria-label={tr('Layers')} className={cx(side, 'left-0 border-r border-line', panel !== 'layers' && 'max-lg:hidden')}><PageTabs page={page} /><LayersPanel key={page.id} doc={page.design} /></aside>
        <div data-tour="canvas" className="relative min-w-0 flex-1">
          <Canvas page={page} />
          {heat.note && <p className="pointer-events-none absolute bottom-4 left-8 max-w-[60%] rounded-md bg-raised px-3 py-1.5 text-xs text-soft shadow-pop">{tr(heat.note)}</p>}
          <div className="absolute right-3 bottom-3 flex items-center rounded-md border border-line-strong bg-raised shadow-pop">
            <IconButton icon={Minus} label={tr('Zoom out')} shortcut="−" onClick={() => zoomAt(0.8)} />
            <button type="button" title={tr('Fit page width (0)')} aria-label={tr('Zoom {0}%, fit page width', Math.round(view.zoom * 100))} className="h-8 w-12 text-xs hover:text-cyan" onClick={() => fitPage(page.design.width, page.design.height)}>{Math.round(view.zoom * 100)}%</button>
            <IconButton icon={Plus} label={tr('Zoom in')} shortcut="+" onClick={() => zoomAt(1.25)} />
          </div>
        </div>
        <aside data-tour="inspector" aria-label={tr('Inspector')} className={cx(side, 'right-0 border-l border-line lg:w-72', panel !== 'inspector' && 'max-lg:hidden')}><div className="min-h-0 flex-1 overflow-y-auto"><Inspector page={page} /></div></aside>
      </div>
      <Modal open={confirming} title={tr('Analyse {0} again?', page.name)} onClose={() => setConfirming(false)}>
        <p className="text-soft">{tr('Detection starts over and replaces every element on this page, including your corrections and typed wording. A snapshot is saved first, and undo works too.')}</p>
        <div className="mt-6 flex justify-end gap-2"><Button tone="quiet" onClick={() => setConfirming(false)}>{tr('Keep my edits')}</Button><Button tone="primary" onClick={() => void reanalyse()}>{tr('Analyse again')}</Button></div>
      </Modal>
      <Modal open={progress !== null} title={tr('Analysing page')} onClose={() => abort.current?.abort()}>
        {progress && <ProgressPanel stage={progress.stage} value={progress.value} onCancel={() => abort.current?.abort()} />}
      </Modal>
    </div>
  );
}
