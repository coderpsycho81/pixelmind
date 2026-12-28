import { ArrowLeft, ImagePlus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { AnalysisCancelled } from '../../analysis/client';
import type { Progress } from '../../analysis/pipeline';
import { formatBytes } from '../../app/download';
import { href, navigate } from '../../app/router';
import { ImageFileError, MAX_FILE_BYTES, MIN_SIDE, openImageFile } from '../../domain/imageFile';
import type { Rect } from '../../domain/types';
import { HANDLES, resizeRect, type Handle } from '../../editor/geometry';
import { loadProject } from '../../persistence/repository';
import { makeCanvas, toBlob } from '../../render/images';
import { Button, NumberField, Segmented, TextField, cx } from '../../ui/controls';
import { CropMarks, ProgressPanel, Shell } from '../../ui/shell';
import { importScreenshot, pageNameFrom } from '../projects';
import { takePendingFile } from './pending';
import { tr, trStored } from '../../i18n';

interface Loaded { file: File; bitmap: ImageBitmap; url: string }
type Density = '1' | '1.5' | '2' | '3';

const CURSORS: Record<Handle, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };

function clampCrop(r: Rect, width: number, height: number): Rect {
  const w = Math.min(width, Math.max(MIN_SIDE, Math.round(r.w))), h = Math.min(height, Math.max(MIN_SIDE, Math.round(r.h)));
  return { w, h, x: Math.min(width - w, Math.max(0, Math.round(r.x))), y: Math.min(height - h, Math.max(0, Math.round(r.y))) };
}

function CropStage({ loaded, crop, onCrop }: { loaded: Loaded; crop: Rect; onCrop: (r: Rect) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const { width, height } = loaded.bitmap;
  const drag = useRef<{ handle: Handle | 'move'; x: number; y: number; from: Rect } | null>(null);
  const start = (handle: Handle | 'move') => (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, from: crop };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !frame.current) return;
    const k = width / frame.current.clientWidth, dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k;
    if (d.handle === 'move') { onCrop(clampCrop({ ...d.from, x: d.from.x + dx, y: d.from.y + dy }, width, height)); return; }
    const r = resizeRect(d.from, d.handle, dx, dy);
    const x = Math.max(0, r.x), y = Math.max(0, r.y);
    onCrop(clampCrop({ x, y, w: Math.min(width, r.x + r.w) - x, h: Math.min(height, r.y + r.h) - y }, width, height));
  };
  const end = () => { drag.current = null; };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className="max-h-[70dvh] overflow-auto rounded-md bg-well p-5">
      <div ref={frame} className="relative mx-auto select-none" style={{ maxWidth: Math.min(width, 900) }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <img src={loaded.url} alt={tr('Screenshot to import')} draggable={false} className="block w-full" />
        <div aria-hidden onPointerDown={start('move')} className="absolute cursor-move touch-none outline outline-cyan"
          style={{ left: pct(crop.x, width), top: pct(crop.y, height), width: pct(crop.w, width), height: pct(crop.h, height), boxShadow: '0 0 0 9999px rgb(15 15 15 / 0.72)', clipPath: undefined }}>
          {HANDLES.map((h) => (
            <span key={h} onPointerDown={start(h)} className="absolute size-3 -translate-1/2 touch-none rounded-xs border border-black bg-cyan"
              style={{ cursor: CURSORS[h], left: h.includes('w') ? 0 : h.includes('e') ? '100%' : '50%', top: h.includes('n') ? 0 : h.includes('s') ? '100%' : '50%' }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ImportPage({ projectId }: { projectId: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [crop, setCrop] = useState<Rect>({ x: 0, y: 0, w: 1, h: 1 });
  const [density, setDensity] = useState<Density>('1');
  const [name, setName] = useState('');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [over, setOver] = useState(false);
  const [targetName, setTargetName] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  const load = useCallback(async (file: File) => {
    setOpening(true);
    setError(null);
    try {
      const { bitmap } = await openImageFile(file);
      setLoaded((previous) => {
        if (previous) { previous.bitmap.close(); URL.revokeObjectURL(previous.url); }
        return { file, bitmap, url: URL.createObjectURL(file) };
      });
      setCrop({ x: 0, y: 0, w: bitmap.width, h: bitmap.height });
      setDensity('1');
      setName(pageNameFrom(file.name));
    } catch (problem) {
      setError(problem instanceof ImageFileError ? problem.message : tr('This image could not be opened.'));
    }
    setOpening(false);
  }, []);

  useEffect(() => {
    const pending = takePendingFile();
    if (pending) void load(pending);
    if (projectId) loadProject(projectId).then((p) => setTargetName(p?.name ?? null)).catch(() => setTargetName(null));
    return () => abort.current?.abort();
  }, [load, projectId]);

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) void load(file);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [load]);

  const scale = 1 / Number(density);
  const output = { width: Math.max(1, Math.round(crop.w * scale)), height: Math.max(1, Math.round(crop.h * scale)) };
  const tooSmall = output.width < MIN_SIDE || output.height < MIN_SIDE;

  const analyse = async () => {
    if (!loaded) return;
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    setProgress({ stage: 'Preparing image', value: 0 });
    try {
      const [canvas, ctx] = makeCanvas(output.width, output.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(loaded.bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas);
      const project = await importScreenshot({ blob, fileName: loaded.file.name, ...output }, { projectId, name: name.trim() || 'Untitled' }, (p) => setProgress((old) => ({ ...p, palette: p.palette ?? old?.palette })), controller.signal);
      navigate(href.project(project.id));
    } catch (problem) {
      setProgress(null);
      if (!(problem instanceof AnalysisCancelled)) setError(problem instanceof Error ? problem.message : tr('The image could not be analysed.'));
    }
  };

  const picker = <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ''; }} />;
  const back = projectId ? href.project(projectId, 'board') : href.home;

  return (
    <Shell>
      {picker}
      <a href={back} className="mb-5 inline-flex items-center gap-1.5 text-xs text-soft hover:text-text"><ArrowLeft size={14} aria-hidden /> {projectId ? tr('Back to the project') : tr('Back to projects')}</a>
      <h1 className="text-2xl font-semibold tracking-tight">{projectId ? targetName ? tr('Add a page to {0}', targetName) : tr('Add a page') : tr('Import a screenshot')}</h1>
      {error && <p role="alert" className="mt-5 max-w-2xl rounded-md border border-red/50 px-4 py-3 text-red">{trStored(error)}</p>}
      {!loaded ? (
        <section aria-label={tr('Choose an image')} onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void load(f); }}
          className={cx('relative mt-6 flex min-h-80 flex-col items-center justify-center gap-4 rounded-lg p-8 text-center transition-colors', over ? 'bg-cyan-dim' : 'bg-panel')}>
          <CropMarks active={over} />
          <p className="text-base font-medium">{opening ? tr('Opening image…') : tr('Drop a screenshot, or paste one')}</p>
          <p className="max-w-sm text-soft">{tr('PNG, JPEG or WebP up to {0} MB. PNG gives the most exact colours and edges.', MAX_FILE_BYTES / 1048576)}</p>
          <Button tone="primary" icon={ImagePlus} busy={opening} onClick={() => input.current?.click()}>{tr('Choose a file')}</Button>
        </section>
      ) : (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <CropStage loaded={loaded} crop={crop} onCrop={setCrop} />
          <div className="flex flex-col gap-6">
            {progress ? (
              <ProgressPanel stage={progress.stage} value={progress.value} onCancel={() => abort.current?.abort()}>
                {progress.palette && (
                  <div>
                    <p className="mb-1.5 text-xs text-faint">{tr('Colours found so far')}</p>
                    <div className="flex h-6 overflow-hidden rounded-sm">{progress.palette.map((c) => <span key={c.hex} title={c.hex} className="flex-1" style={{ background: c.hex }} />)}</div>
                  </div>
                )}
              </ProgressPanel>
            ) : (
              <>
                <TextField label={projectId ? tr('Page name') : tr('Project name')} value={name} onCommit={setName} />
                <fieldset>
                  <legend className="mb-2 flex w-full items-center justify-between text-xs font-semibold">{tr('Crop')}
                    <button type="button" className="inline-flex items-center gap-1 font-normal text-faint hover:text-text" onClick={() => setCrop({ x: 0, y: 0, w: loaded.bitmap.width, h: loaded.bitmap.height })}><RotateCcw size={12} aria-hidden />{' '}{tr('Reset')}</button>
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {([['Left', 'x'], ['Top', 'y'], ['Width', 'w'], ['Height', 'h']] as const).map(([label, key]) => (
                      <NumberField key={key} label={tr(label)} unit="px" value={crop[key]} min={0} onCommit={(v) => setCrop(clampCrop({ ...crop, [key]: v }, loaded.bitmap.width, loaded.bitmap.height))} />
                    ))}
                  </div>
                </fieldset>
                <div>
                  <h2 className="mb-2 text-xs font-semibold">{tr('Screen density')}</h2>
                  <Segmented label={tr('Screen density')} className="flex w-full" value={density} onChange={setDensity} options={(['1', '1.5', '2', '3'] as const).map((v) => ({ value: v, label: `${v}×` }))} />
                  <p className="mt-2 text-xs text-faint">{tr('Phones and high-density laptops capture at 2× or 3×. Choosing the match scales the image down, so sizes read as real CSS pixels.')}</p>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-4 text-xs">
                  <dt className="text-faint">{tr('Original')}</dt><dd>{loaded.bitmap.width} × {loaded.bitmap.height}px, {formatBytes(loaded.file.size)}</dd>
                  <dt className="text-faint">{tr('Result')}</dt><dd>{output.width} × {output.height}px</dd>
                </dl>
                {tooSmall && <p className="text-xs text-yellow">{tr('The result needs at least {0}px on each side.', MIN_SIDE)}</p>}
                <div className="flex gap-2">
                  <Button tone="primary" className="flex-1" disabled={tooSmall} onClick={() => void analyse()}>{tr('Analyse screenshot')}</Button>
                  <Button onClick={() => input.current?.click()}>{tr('Replace')}</Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}
