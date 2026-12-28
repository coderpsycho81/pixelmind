import { Copy, Download, FileCode2, FileJson2, Image as ImageIcon } from 'lucide-react';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { useMemo, useState } from 'react';
import { downloadBlob, downloadText } from '../../app/download';
import { slug } from '../../domain/tokens';
import type { Page, Project } from '../../domain/types';
import { exportSite, type ExportOptions } from '../../export/html';
import { cropToBlob, getBitmap } from '../../render/images';
import { Button, Segmented, cx } from '../../ui/controls';
import { copyText, toast, toastError } from '../../ui/toast';
import { SourceCrop } from '../panels/SourceCrop';
import { projectFile } from '../projects';
import { useBitmap } from '../usePage';
import { tr, trStored } from '../../i18n';

const TOKEN = /(<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/)|("[^"]*")|(<\/?[a-z][\w-]*|\/?>)|(--[\w-]+|#[0-9a-f]{3,8}\b)|(@media|\b[a-z-]+(?=:\s))/gi;
const CLASSES = ['text-faint', 'text-[#9fd3a8]', 'text-cyan', 'text-yellow', 'text-[#c7b5e8]'];

/** Light syntax colouring; output is React text, never injected markup. */
function Highlighted({ code }: { code: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of code.matchAll(TOKEN)) {
    if (match.index > last) parts.push(code.slice(last, match.index));
    const kind = match.slice(1).findIndex((g) => g !== undefined);
    parts.push(<span key={match.index} className={CLASSES[kind]}>{match[0]}</span>);
    last = match.index + match[0].length;
  }
  parts.push(code.slice(last));
  return <>{parts}</>;
}

function AssetPreview({ page, elementId }: { page: Page; elementId: string }) {
  const { bitmap } = useBitmap(page.screenshot.imageId);
  const el = page.design.elements[elementId];
  return el ? <div className="p-6"><SourceCrop bitmap={bitmap} rect={el.evidence.rect} maxHeight={480} label={trStored(el.name)} /><p className="mt-3 text-xs text-faint">{tr('Cropped from the screenshot, {0} × {1}px.', Math.round(el.evidence.rect.w), Math.round(el.evidence.rect.h))}</p></div> : null;
}

export function CodeView({ project, page }: { project: Project; page: Page }) {
  const [scope, setScope] = useState<'page' | 'all'>('page');
  const [unreadText, setUnreadText] = useState<ExportOptions['unreadText']>('bars');
  const [path, setPath] = useState('index.html');
  const [busy, setBusy] = useState(false);
  const pages = useMemo(() => (scope === 'all' ? project.pages : [page]), [scope, project.pages, page]);
  const site = useMemo(() => exportSite(pages, project.tokens, { unreadText }), [pages, project.tokens, unreadText]);
  const asset = site.assets.find((a) => a.asset.path === path);
  const file = asset ? null : (site.files.find((f) => f.path === path) ?? site.files[0]!);
  const name = slug(project.name);

  const downloadZip = async () => {
    setBusy(true);
    try {
      const entries: Zippable = Object.fromEntries(site.files.map((f) => [f.path, strToU8(f.content)]));
      for (const { page: owner, asset: a } of site.assets) {
        const bitmap = await getBitmap(owner.screenshot.imageId), el = owner.design.elements[a.elementId];
        if (bitmap && el) entries[a.path] = [new Uint8Array(await (await cropToBlob(bitmap, el.evidence.rect)).arrayBuffer()), { level: 0 }];
      }
      downloadBlob(new Blob([zipSync(entries)], { type: 'application/zip' }), `${name}-html.zip`);
      toast(tr('HTML and CSS downloaded'));
    } catch (error) { toastError(error); }
    setBusy(false);
  };
  const downloadProject = async () => {
    setBusy(true);
    try { downloadText(await projectFile(project), `${name}.pixelmind.json`, 'application/json'); toast(tr('Project file downloaded')); } catch (error) { toastError(error); }
    setBusy(false);
  };

  const item = (p: string, Icon: typeof FileCode2) => (
    <li key={p}><button type="button" aria-current={(asset?.asset.path ?? file?.path) === p || undefined} onClick={() => setPath(p)} className={cx('flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs', (asset?.asset.path ?? file?.path) === p ? 'bg-cyan-dim text-text' : 'text-soft hover:bg-hover')}><Icon size={13} aria-hidden className="shrink-0" /><span className="truncate">{p}</span></button></li>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-3 py-1.5">
        {project.pages.length > 1 && <Segmented label={tr('Pages to export')} value={scope} onChange={setScope} options={[{ value: 'page', label: page.name }, { value: 'all', label: tr('All {0} pages', project.pages.length) }]} />}
        <Segmented<ExportOptions['unreadText']> label={tr('Text without wording')} value={unreadText} onChange={setUnreadText} options={[{ value: 'bars', label: tr('Missing text as bars') }, { value: 'names', label: tr('as layer names') }]} />
        <div className="ml-auto flex flex-wrap gap-2">
          <Button icon={FileJson2} busy={busy} onClick={() => void downloadProject()}>{tr('Project file')}</Button>
          <Button tone="primary" icon={Download} busy={busy} onClick={() => void downloadZip()}>{tr('Download HTML and CSS')}</Button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <nav aria-label={tr('Exported files')} className="w-60 shrink-0 overflow-y-auto border-r border-line bg-panel py-2 max-md:max-h-40 max-md:w-full max-md:border-r-0 max-md:border-b">
          <ul>{site.files.map((f) => item(f.path, f.path.endsWith('.json') ? FileJson2 : FileCode2))}{site.assets.map((a) => item(a.asset.path, ImageIcon))}</ul>
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-well">
          {asset ? <AssetPreview page={asset.page} elementId={asset.asset.elementId} /> : file && (
            <>
              <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-1.5">
                <p className="text-xs text-faint">{site.unreadCount > 0 ? site.unreadCount === 1 ? tr('1 text element still needs wording. Look for data-transcribe in the HTML.') : tr('{0} text elements still need wording. Look for data-transcribe in the HTML.', site.unreadCount) : tr('All wording is filled in.')}</p>
                <Button tone="quiet" icon={Copy} onClick={() => void copyText(file.content, tr('{0} copied', file.path))}>{tr('Copy file')}</Button>
              </div>
              <pre tabIndex={0} aria-label={tr('Contents of {0}', file.path)} className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-soft"><code><Highlighted code={file.content} /></code></pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
