import { Copy, Download, FolderInput, HardDrive, ImagePlus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { AnalysisCancelled } from '../../analysis/client';
import type { Progress } from '../../analysis/pipeline';
import { downloadText, formatBytes, timeAgo } from '../../app/download';
import { href, navigate } from '../../app/router';
import { slug } from '../../domain/tokens';
import type { ProjectSummary } from '../../domain/types';
import { parseProjectFile } from '../../persistence/portable';
import { clearEverything, deleteProject, duplicateProject, listProjects, loadProject, saveProjectWithImages, saveThumbnail, storageStatus, type StorageStatus } from '../../persistence/repository';
import { makeThumbnail } from '../../render/images';
import { Button, EmptyState, IconButton, Modal, cx } from '../../ui/controls';
import { CropMarks, ProgressPanel, Shell } from '../../ui/shell';
import { toast, toastError } from '../../ui/toast';
import { Welcome } from '../guide/Welcome';
import { stopTour, useTour } from '../guide/tourState';
import { setPendingFile } from '../import/pending';
import { createSampleProject, projectFile } from '../projects';
import { tr, trStored } from '../../i18n';

function Thumbnail({ blob, name }: { blob: Blob | null; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url ? <img src={url} alt={tr('Screenshot of {0}', name)} className="size-full object-cover object-top" /> : <div className="checker size-full" />;
}

export function Dashboard() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [sample, setSample] = useState<Progress | null>(null);
  const [removing, setRemoving] = useState<ProjectSummary | null>(null);
  const [clearing, setClearing] = useState(false);
  const sampleAbort = useRef<AbortController | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setProjects(await listProjects());
      setStorage(await storageStatus());
      setFailure(null);
    } catch (error) {
      setProjects([]);
      setFailure(error instanceof Error ? error.message : tr('Local projects could not be read.'));
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => () => sampleAbort.current?.abort(), []);

  const openProjectFile = async (file: File) => {
    try {
      const { project, images } = parseProjectFile(await file.text());
      await saveProjectWithImages(project, images);
      const first = project.pages[0] && images.get(project.pages[0].screenshot.imageId);
      if (first) {
        const bitmap = await createImageBitmap(first);
        await saveThumbnail(project.id, await makeThumbnail(bitmap));
        bitmap.close();
      }
      navigate(href.project(project.id));
    } catch (error) {
      toastError(error);
    }
  };
  const accept = (file: File | undefined) => {
    if (!file) return;
    if (file.type === 'application/json' || file.name.endsWith('.json')) { void openProjectFile(file); return; }
    setPendingFile(file);
    navigate(href.import());
  };

  const openSample = async () => {
    const existing = projects?.find((p) => p.isSample);
    if (existing) { navigate(href.project(existing.id)); return; }
    const controller = new AbortController();
    sampleAbort.current = controller;
    setSample({ stage: 'Drawing sample pages', value: 0 });
    try {
      const project = await createSampleProject(setSample, controller.signal);
      navigate(href.project(project.id));
    } catch (error) {
      sampleAbort.current = null;
      if (!(error instanceof AnalysisCancelled)) toastError(error);
      stopTour();
      setSample(null);
    }
  };

  // The tour runs on the sample, so asking for it opens the sample first.
  const tourRequested = useTour((s) => s.requested);
  useEffect(() => {
    if (tourRequested && projects !== null && !sampleAbort.current) void openSample();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourRequested, projects !== null]);

  const run = async (work: () => Promise<unknown>, done?: string) => {
    try {
      await work();
      if (done) toast(done);
    } catch (error) {
      toastError(error);
    }
    await refresh();
  };
  const exportProject = (summary: ProjectSummary) => run(async () => {
    const project = await loadProject(summary.id);
    if (project) downloadText(await projectFile(project), `${slug(project.name)}.pixelmind.json`, 'application/json');
  });

  const drop = {
    onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); accept(e.dataTransfer.files[0]); },
  };

  return (
    <Shell actions={<Button tone="quiet" icon={FolderInput} onClick={() => projectInput.current?.click()}><span className="max-sm:sr-only">{tr('Open project file')}</span></Button>}>
      <Welcome />
      <input ref={projectInput} type="file" accept=".json,application/json" hidden onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section {...drop} aria-labelledby="start-title" className={cx('relative flex min-h-72 flex-col justify-end rounded-lg bg-panel p-8 transition-colors sm:p-10', over && 'bg-cyan-dim')}>
          <CropMarks active={over} />
          <h1 id="start-title" className="max-w-md text-3xl leading-tight font-semibold tracking-tight text-balance">
            {over ? tr('Drop it to start') : tr('Take a website screenshot apart')}
          </h1>
          <p className="mt-3 max-w-md text-soft">{tr('Drop a PNG, JPEG or WebP here. PIXELMIND measures its boxes, colours, type and spacing, then gives you an editable design.')}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button tone="primary" icon={ImagePlus} onClick={() => imageInput.current?.click()}>{tr('Choose a screenshot')}</Button>
          </div>
        </section>
        <section aria-labelledby="sample-title" className="flex flex-col justify-between gap-6 rounded-lg border border-line p-6">
          <div>
            <h2 id="sample-title" className="text-base font-semibold">{tr('No screenshot handy?')}</h2>
            <p className="mt-2 text-soft">{tr('Open a sample with two pages of a made-up furniture workshop. The pages are drawn on your device, then analysed like any other screenshot.')}</p>
          </div>
          {sample ? <ProgressPanel {...sample} onCancel={() => sampleAbort.current?.abort()} /> : <Button className="self-start" onClick={() => void openSample()}>{tr('Open the sample')}</Button>}
        </section>
      </div>

      <section aria-labelledby="projects-title" className="mt-12">
        <h2 id="projects-title" className="mb-4 text-base font-semibold">{tr('Projects')}</h2>
        {failure && <p role="alert" className="mb-4 rounded-md border border-red/50 px-4 py-3 text-red">{trStored(failure)}</p>}
        {projects === null ? <p className="text-faint">{tr('Reading local projects…')}</p> : projects.length === 0 ? (
          <EmptyState title={tr('Nothing here yet')}>{tr('Projects you start are saved in this browser and listed here, most recent first.')}</EmptyState>
        ) : (
          <ul className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id} className="group">
                <a href={href.project(p.id)} aria-label={tr('Open {0}', p.name)} className="block aspect-[8/5] overflow-hidden rounded-md border border-line bg-well transition-colors hover:border-cyan">
                  <Thumbnail blob={p.thumbnail} name={p.name} />
                </a>
                <div className="mt-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a href={href.project(p.id)} className="block truncate font-medium hover:underline" tabIndex={-1}>{p.name}</a>
                    <p className="text-xs text-faint">{p.pageCount === 1 ? tr('1 page, {0} elements, edited {1}', p.elementCount, timeAgo(p.updatedAt)) : tr('{0} pages, {1} elements, edited {2}', p.pageCount, p.elementCount, timeAgo(p.updatedAt))}</p>
                  </div>
                  <div className="flex">
                    <IconButton size="sm" icon={Download} label={tr('Download {0} as a project file', p.name)} onClick={() => void exportProject(p)} />
                    <IconButton size="sm" icon={Copy} label={tr('Duplicate {0}', p.name)} onClick={() => void run(() => duplicateProject(p.id), tr('Project duplicated'))} />
                    <IconButton size="sm" icon={Trash2} label={tr('Delete {0}', p.name)} onClick={() => setRemoving(p)} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="storage-title" className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5 text-xs text-soft">
        <h2 id="storage-title" className="flex items-center gap-2 font-medium text-text"><HardDrive size={14} aria-hidden />{' '}{tr('Local storage')}</h2>
        {storage ? (
          <>
            <span>{tr('{0} used of about {1} available', formatBytes(storage.used), formatBytes(storage.quota))}</span>
            {storage.persisted ? <span>{tr('Protected from automatic cleanup')}</span> : (
              <button type="button" className="underline underline-offset-4 hover:text-text" onClick={() => void run(async () => {
                const granted = await navigator.storage.persist();
                toast(granted ? tr('The browser will keep your projects until you delete them.') : tr('The browser declined for now. It may clear projects if the disk fills up, so keep a project file as a backup.'), granted ? 'info' : 'error');
              })}>{tr('Ask the browser to protect it')}</button>
            )}
          </>
        ) : <span>{tr('This browser does not report storage use')}</span>}
        {Boolean(projects?.length) && <button type="button" className="ml-auto text-red underline underline-offset-4" onClick={() => setClearing(true)}>{tr('Delete all local data')}</button>}
      </section>

      <Modal open={removing !== null} title={tr('Delete this project?')} onClose={() => setRemoving(null)}>
        <p className="text-soft">{tr('{0}, its screenshots and its snapshots will be removed from this browser. This cannot be undone.', removing?.name ?? '')}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button tone="quiet" onClick={() => setRemoving(null)}>{tr('Keep it')}</Button>
          <Button tone="danger" onClick={() => { const target = removing!; setRemoving(null); void run(() => deleteProject(target.id), tr('Project deleted')); }}>{tr('Delete project')}</Button>
        </div>
      </Modal>
      <Modal open={clearing} title={tr('Delete all local data?')} onClose={() => setClearing(false)}>
        <p className="text-soft">{tr('Every project, screenshot and snapshot stored by PIXELMIND in this browser will be removed, along with your view preferences. There is no other copy.')}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button tone="quiet" onClick={() => setClearing(false)}>{tr('Keep everything')}</Button>
          <Button tone="danger" onClick={() => { setClearing(false); ['view', 'intro', 'lang'].forEach((key) => localStorage.removeItem(`pixelmind.${key}`)); void run(clearEverything, tr('All local data deleted')); }}>{tr('Delete everything')}</Button>
        </div>
      </Modal>
    </Shell>
  );
}
