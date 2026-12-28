import { CircleHelp, CloudAlert, History, Redo2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { href, navigate, type View } from '../app/router';
import { activePage, useEditor } from '../editor/store';
import { startAutosave } from '../persistence/autosave';
import { toStorageError } from '../persistence/errors';
import { loadProject, pruneImages } from '../persistence/repository';
import { releaseBitmaps } from '../render/images';
import { Mark } from '../ui/brand';
import { Button, EmptyState, IconButton, Modal, TextField, cx } from '../ui/controls';
import { CreditBar, LanguageSwitch, LocalBadge, Shell } from '../ui/shell';
import { BoardView } from './board/BoardView';
import { CanvasView } from './canvas/CanvasView';
import { MOD, useShortcuts } from './canvas/shortcuts';
import { CodeView } from './code/CodeView';
import { ColorView } from './color/ColorView';
import { CompareView } from './compare/CompareView';
import { ShortcutTable } from './guide/GuidePage';
import { Tour } from './guide/Tour';
import { startTour, stopTour, useTour } from './guide/tourState';
import { HistoryDialog } from './history/HistoryDialog';
import { ReportView } from './report/ReportView';
import { ResponsiveView } from './responsive/ResponsiveView';
import { TypeView } from './type/TypeView';
import { tr, trStored } from '../i18n';

const TABS: [View, string][] = [['canvas', 'Canvas'], ['color', 'Colour'], ['type', 'Type'], ['responsive', 'Responsive'], ['compare', 'Compare'], ['board', 'Pages'], ['code', 'Code'], ['report', 'Report']];

function SaveStatus() {
  const { saveState, saveError, setSave } = useEditor();
  if (saveState === 'error') return <button type="button" onClick={() => setSave('pending')} title={saveError ? trStored(saveError) : undefined} className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-red"><CloudAlert size={14} aria-hidden />{' '}{tr('Not saved, try again')}</button>;
  return <span role="status" className="w-14 text-xs text-faint max-md:sr-only">{saveState === 'saved' ? tr('Saved') : tr('Saving…')}</span>;
}

export function Workspace({ id, view }: { id: string; view: View }) {
  const project = useEditor((s) => s.project);
  const canUndo = useEditor((s) => s.past.length > 0), canRedo = useEditor((s) => s.future.length > 0);
  const saveError = useEditor((s) => s.saveError);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | string>('loading');
  const [help, setHelp] = useState(false);
  const [history, setHistory] = useState(false);
  const openHelp = useCallback(() => setHelp(true), []);
  useShortcuts(view === 'canvas', openHelp);

  useEffect(() => {
    let live = true;
    let stop: (() => void) | null = null;
    setStatus('loading');
    loadProject(id).then((loaded) => {
      if (!live) return;
      if (!loaded) { setStatus('missing'); return; }
      useEditor.getState().open(loaded);
      stop = startAutosave();
      // Undo history is empty now, so images of pages removed earlier are safe to drop.
      void pruneImages(loaded).catch(() => {});
      setStatus('ready');
      if (useTour.getState().requested) startTour();
    }).catch((error: unknown) => { if (live) setStatus(toStorageError(error).message); });
    return () => { live = false; stop?.(); if (useTour.getState().step !== null) stopTour(); useEditor.getState().close(); releaseBitmaps(); };
  }, [id]);

  // On phones the tabs scroll sideways, so keep the open one visible.
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => { tabs.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [view, status]);

  useEffect(() => { if (project) document.title = `${project.name}, PIXELMIND`; return () => { document.title = 'PIXELMIND'; }; }, [project]);

  if (status !== 'ready' || !project) {
    if (status === 'loading' || status === 'ready') return <p className="grid h-full place-items-center text-faint">{tr('Opening project…')}</p>;
    return <Shell><EmptyState title={status === 'missing' ? tr('This project is not in this browser') : tr('The project could not be opened')} action={<a href={href.home} className="text-cyan underline underline-offset-4">{tr('Go to projects')}</a>}>{status === 'missing' ? tr('It may have been deleted, or it was made in another browser. Projects never leave the browser they were made in unless you export them.') : trStored(status)}</EmptyState></Shell>;
  }
  const page = activePage(project);
  const current = page ? view : 'board';

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <header className="flex min-h-12 shrink-0 items-center gap-x-2 border-b border-line bg-ground px-3 max-md:flex-wrap max-md:pt-2">
        <a href={href.home} aria-label={tr('All projects')} title={tr('All projects')} className="rounded-sm p-1"><Mark size={18} /></a>
        <div className="min-w-0 max-md:flex-1 md:w-44 md:shrink-0"><TextField showLabel={false} label={tr('Project name')} value={project.name} onCommit={(name) => { if (name.trim()) useEditor.getState().commit('Rename project', (p) => ({ ...p, name: name.trim() })); }} /></div>
        <nav ref={tabs} aria-label={tr('Workspace')} className="flex min-w-0 flex-1 self-stretch overflow-x-auto max-md:order-last max-md:-mx-3 max-md:h-10 max-md:basis-[calc(100%+1.5rem)] max-md:px-1 lg:justify-center">
          {TABS.map(([v, label]) => <a key={v} data-tour={`tab-${v}`} href={href.project(id, v)} aria-current={current === v ? 'page' : undefined} className={cx('flex items-center border-b-2 px-2.5 text-xs whitespace-nowrap transition-colors -outline-offset-2', current === v ? 'border-cyan text-text' : 'border-transparent text-faint hover:text-text')}>{tr(label)}</a>)}
        </nav>
        <SaveStatus />
        <IconButton icon={Undo2} label={tr('Undo')} shortcut={`${MOD} Z`} disabled={!canUndo} onClick={() => useEditor.getState().undo()} />
        <IconButton icon={Redo2} label={tr('Redo')} shortcut={`${MOD} Shift Z`} disabled={!canRedo} onClick={() => useEditor.getState().redo()} />
        <IconButton icon={History} label={tr('Project history')} data-tour="history" onClick={() => setHistory(true)} />
        <IconButton icon={CircleHelp} label={tr('Help and shortcuts')} shortcut="?" data-tour="help" onClick={openHelp} />
        <LocalBadge compact />
      </header>
      {saveError && <p role="alert" className="shrink-0 border-b border-red/40 px-4 py-2 text-red">{trStored(saveError)}</p>}
      <main className="flex min-h-0 flex-1 flex-col">
        {current === 'canvas' && page && <CanvasView page={page} />}
        {current === 'color' && page && <ColorView page={page} />}
        {current === 'type' && page && <TypeView page={page} />}
        {current === 'responsive' && page && <ResponsiveView page={page} />}
        {current === 'compare' && page && <CompareView page={page} />}
        {current === 'board' && <BoardView project={project} />}
        {current === 'code' && page && <CodeView project={project} page={page} />}
        {current === 'report' && page && <ReportView project={project} page={page} />}
      </main>
      <CreditBar><LanguageSwitch compact /></CreditBar>
      <HistoryDialog open={history} onClose={() => setHistory(false)} />
      <Modal open={help} onClose={() => setHelp(false)} title={tr('Help and shortcuts')} width="max-w-2xl">
        <div className="mb-6 flex flex-wrap gap-2 border-b border-line pb-5">
          <Button tone="primary" onClick={() => { setHelp(false); startTour(); }}>{tr('Start the tour')}</Button>
          <Button onClick={() => navigate(href.guide)}>{tr('Read the guide')}</Button>
        </div>
        <ShortcutTable />
      </Modal>
      {page && <Tour projectId={id} />}
    </div>
  );
}
