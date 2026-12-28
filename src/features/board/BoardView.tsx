import { Check, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { href, navigate } from '../../app/router';
import type { Page, Project } from '../../domain/types';
import { useEditor } from '../../editor/store';
import { Button, IconButton, Modal, TextField, cx } from '../../ui/controls';
import { colorDistance } from '../../vision/color';
import { liveMetrics } from '../projects';
import { useBitmap } from '../usePage';
import { tr } from '../../i18n';

function Preview({ page }: { page: Page }) {
  const { bitmap } = useBitmap(page.screenshot.imageId);
  const draw = (canvas: HTMLCanvasElement | null) => {
    if (!canvas || !bitmap) return;
    const width = 640, scale = width / bitmap.width;
    canvas.width = width;
    canvas.height = Math.min(1200, bitmap.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, bitmap.height * scale);
  };
  return <canvas ref={draw} aria-hidden className="block w-full" />;
}

interface SharedColor { hex: string; pages: Set<string> }

/** Groups palette colours that look the same across pages. */
function shareColors(pages: Page[]): SharedColor[] {
  const groups: SharedColor[] = [];
  for (const page of pages) {
    for (const color of page.analysis?.palette ?? []) {
      const known = groups.find((g) => colorDistance(g.hex, color.hex) < 0.03);
      if (known) known.pages.add(page.id);
      else groups.push({ hex: color.hex, pages: new Set([page.id]) });
    }
  }
  return groups.sort((a, b) => b.pages.size - a.pages.size);
}

export function BoardView({ project }: { project: Project }) {
  const { pages } = project;
  const [removing, setRemoving] = useState<Page | null>(null);
  const colors = useMemo(() => shareColors(pages), [pages]);
  const facts = useMemo(() => pages.map((page) => ({ page, metrics: liveMetrics(page) })), [pages]);
  const rows: [string, (f: (typeof facts)[number]) => string][] = [
    ['Page width', ({ page }) => `${page.design.width}px`],
    ['Content width', ({ metrics }) => (metrics ? `${metrics.contentRight - metrics.contentLeft}px` : tr('Not analysed'))],
    ['Spacing unit', ({ metrics }) => (metrics?.baseUnit ? `${metrics.baseUnit.unit}px` : tr('No clear unit'))],
    ['Repeating columns', ({ metrics }) => (metrics?.columns ? tr('{0} at {1}px, {2}px apart', metrics.columns.count, metrics.columns.width, metrics.columns.gutter) : tr('None'))],
    ['Text sizes', ({ metrics }) => metrics?.typeSizes.map((t) => t.size).join(', ') || tr('None')],
    ['Corner radii', ({ metrics }) => metrics?.radii.map((r) => r.value).sort((a, b) => a - b).join(', ') || tr('Square')],
    ['Detail', ({ metrics }) => (metrics ? tr('{0}% of the page', Math.round(metrics.density * 100)) : tr('Not analysed'))],
  ];
  // Two pixels of edge smoothing is not a real difference in width.
  const widths = facts.map((f) => (f.metrics ? f.metrics.contentRight - f.metrics.contentLeft : NaN));
  const widthsMatch = Math.max(...widths) - Math.min(...widths) <= 2;
  const rename = (id: string, name: string) => { if (name.trim()) useEditor.getState().commit('Rename page', (p) => ({ ...p, pages: p.pages.map((q) => (q.id === id ? { ...q, name: name.trim() } : q)) })); };
  const remove = (id: string) => useEditor.getState().commit('Remove page', (p) => {
    const rest = p.pages.filter((q) => q.id !== id);
    return { ...p, pages: rest, activePageId: p.activePageId === id ? (rest[0]?.id ?? null) : p.activePageId };
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-base font-semibold">{tr('Pages in this project')}</h2><p className="mt-1 text-soft">{tr('Add more screens of the same site to see what they share.')}</p></div>
          <Button tone="primary" icon={Plus} onClick={() => navigate(href.import(project.id))}>{tr('Add a page')}</Button>
        </div>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {pages.map((page) => (
            <li key={page.id}>
              <button type="button" aria-label={tr('Open {0} on the canvas', page.name)} onClick={() => { useEditor.getState().setActivePage(page.id); navigate(href.project(project.id)); }}
                className={cx('block max-h-96 w-full overflow-hidden rounded-md border bg-well text-left hover:border-cyan', project.activePageId === page.id ? 'border-line-strong' : 'border-line')}><Preview page={page} /></button>
              <div className="mt-2 flex items-center gap-2"><TextField showLabel={false} className="flex-1" label={tr('Name of {0}', page.name)} value={page.name} onCommit={(name) => rename(page.id, name)} /><IconButton size="sm" icon={Trash2} label={tr('Remove {0}', page.name)} onClick={() => setRemoving(page)} /></div>
            </li>
          ))}
        </ul>
        {pages.length > 1 ? (
          <>
            <h2 className="mt-12 mb-3 text-base font-semibold">{tr('Measurements side by side')}</h2>
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-xl text-left text-xs">
                <thead><tr className="border-b border-line bg-panel"><th scope="col" className="px-3 py-2 font-medium text-faint">{tr('Measure')}</th>{pages.map((p) => <th key={p.id} scope="col" className="px-3 py-2 font-semibold">{p.name}</th>)}</tr></thead>
                <tbody>{rows.map(([label, read]) => {
                  const values = facts.map(read), same = values.every((v) => v === values[0]) || (label === 'Content width' && widthsMatch);
                  return <tr key={label} className="border-b border-line last:border-0"><th scope="row" className="px-3 py-2 font-normal text-faint">{tr(label)}</th>{values.map((v, i) => <td key={pages[i]!.id} className={cx('px-3 py-2', !same && 'text-yellow')}>{v}</td>)}</tr>;
                })}</tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-faint">{tr('Rows in yellow differ between pages.')}</p>
            <h2 className="mt-12 mb-3 text-base font-semibold">{tr('Shared colours')}</h2>
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-xl text-left text-xs">
                <thead><tr className="border-b border-line bg-panel"><th scope="col" className="px-3 py-2 font-medium text-faint">{tr('Colour')}</th>{pages.map((p) => <th key={p.id} scope="col" className="px-3 py-2 font-semibold">{p.name}</th>)}</tr></thead>
                <tbody>{colors.map((c) => (
                  <tr key={c.hex} className="border-b border-line last:border-0"><th scope="row" className="px-3 py-1.5 font-normal"><span className="flex items-center gap-2"><span className="size-5 rounded-xs border border-line-strong" style={{ background: c.hex }} /><span className="font-mono">{c.hex}</span></span></th>
                    {pages.map((p) => <td key={p.id} className="px-3 py-1.5">{c.pages.has(p.id) ? <Check size={14} className="text-green" aria-label={tr('Used')} /> : <span className="text-faint" aria-label={tr('Not used')}>–</span>}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          </>
        ) : <p className="mt-10 text-soft">{tr('With two or more pages you will see their measurements and shared colours compared here.')}</p>}
      </div>
      <Modal open={removing !== null} title={tr('Remove {0}?', removing?.name ?? '')} onClose={() => setRemoving(null)}>
        <p className="text-soft">{tr('The page and its elements leave this project. You can undo this until you close the project.')}</p>
        <div className="mt-6 flex justify-end gap-2"><Button tone="quiet" onClick={() => setRemoving(null)}>{tr('Keep it')}</Button><Button tone="danger" onClick={() => { remove(removing!.id); setRemoving(null); }}>{tr('Remove page')}</Button></div>
      </Modal>
    </div>
  );
}
