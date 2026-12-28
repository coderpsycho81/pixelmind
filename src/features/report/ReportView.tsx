import { FileText, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { downloadBlob, downloadText } from '../../app/download';
import { slug } from '../../domain/tokens';
import type { Page, Project, SpacingStat } from '../../domain/types';
import { buildPageReport, reportToHtml, reportToPdf, type PageReport, type ReportImage } from '../../export/report';
import { getBitmap, makeCanvas, toBlob } from '../../render/images';
import { Button } from '../../ui/controls';
import { toast, toastError } from '../../ui/toast';
import { tr, useLang } from '../../i18n';

async function reportImage(page: Page): Promise<ReportImage | null> {
  const bitmap = await getBitmap(page.screenshot.imageId);
  if (!bitmap) return null;
  const scale = Math.min(1, 1200 / bitmap.width, 2400 / bitmap.height);
  const [canvas, ctx] = makeCanvas(bitmap.width * scale, bitmap.height * scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await toBlob(canvas, 'image/jpeg', 0.86);
  return { data: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height, url: canvas.toDataURL('image/jpeg', 0.86) };
}

function Bars({ title, note, items, unit }: { title: string; note: string; items: SpacingStat[]; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-0.5 mb-3 text-xs text-faint">{note}</p>
      {items.length === 0 ? <p className="text-soft">{tr('Nothing measured.')}</p> : (
        <ul className="flex flex-col gap-1.5 text-xs">{items.map((i) => (
          <li key={i.value} className="grid grid-cols-[3.5rem_1fr_2rem] items-center gap-2"><span className="text-right">{i.value}{unit}</span><span className="h-2.5 rounded-xs bg-magenta" style={{ width: `${(i.count / max) * 100}%` }} /><span className="text-faint">{i.count}</span></li>
        ))}</ul>
      )}
    </section>
  );
}

export function ReportView({ project, page }: { project: Project; page: Page }) {
  const [busy, setBusy] = useState(false);
  const lang = useLang((s) => s.lang);
  // The summary sentences are written in the current language.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const report = useMemo(() => buildPageReport(page), [page, lang]);
  const download = async (kind: 'html' | 'pdf') => {
    setBusy(true);
    try {
      const reports = project.pages.map(buildPageReport).filter((r): r is PageReport => r !== null);
      const images = new Map<string, ReportImage>();
      for (const r of reports) { const image = await reportImage(r.page); if (image) images.set(r.page.id, image); }
      const name = `${slug(project.name)}-report`;
      if (kind === 'html') downloadText(reportToHtml(project, reports, images), `${name}.html`, 'text/html');
      else downloadBlob(new Blob([reportToPdf(project, reports, images)], { type: 'application/pdf' }), `${name}.pdf`);
      toast(tr('Report downloaded'));
    } catch (error) { toastError(error); }
    setBusy(false);
  };
  if (!report) return <p className="p-8 text-soft">{tr('This page has no analysis yet. Use “Analyse again” on the canvas first.')}</p>;
  const { metrics } = report;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <article className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 className="text-2xl font-semibold tracking-tight">{tr('Design DNA of {0}', page.name)}</h2><p className="mt-1 text-soft">{tr('Follows your edits: move or correct elements and these numbers update.')}</p></div>
          <div className="flex gap-2"><Button icon={FileText} busy={busy} onClick={() => void download('html')}>{tr('HTML report')}</Button><Button tone="primary" icon={Printer} busy={busy} onClick={() => void download('pdf')}>{tr('PDF report')}</Button></div>
        </div>
        <div aria-hidden className="mt-7 flex h-3 overflow-hidden rounded-xs">{report.palette.map((c) => <span key={c.hex} style={{ background: c.hex, flexGrow: Math.max(0.012, c.share) }} />)}</div>
        <dl className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {report.dna.map((f) => <div key={f.title}><dt className="text-xs text-faint">{f.title}</dt><dd><p className="mt-1 text-lg leading-snug font-semibold">{f.value}</p><p className="mt-1.5 text-soft">{f.detail}</p></dd></div>)}
        </dl>
        <div className="mt-12 grid gap-10 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-3">
          <Bars title={tr('Gaps')} note={tr('Most common distances between neighbours')} items={metrics.spacing.slice(0, 10)} unit="px" />
          <Bars title={tr('Corner radii')} note={tr('How many boxes use each')} items={metrics.radii.slice(0, 10)} unit="px" />
          <section>
            <h3 className="font-semibold">{tr('Text sizes')}</h3><p className="mt-0.5 mb-3 text-xs text-faint">{tr('Estimated, largest first')}</p>
            <ul className="flex flex-col gap-1">{metrics.typeSizes.slice(0, 10).map((t) => <li key={t.size} className="flex items-baseline gap-3 overflow-hidden"><span className="w-10 shrink-0 text-right text-xs text-faint">{t.size}px</span><span className="font-semibold" style={{ fontSize: Math.min(t.size, 56), lineHeight: 1.15 }}>{tr('Ag')}</span><span className="text-xs text-faint">× {t.count}</span></li>)}</ul>
          </section>
        </div>
        <section className="mt-12 border-t border-line pt-8"><h3 className="font-semibold">{tr('Limits of this analysis')}</h3><ul className="mt-3 flex max-w-prose list-disc flex-col gap-1.5 pl-4 text-soft">{report.cautions.map((c) => <li key={c}>{c}</li>)}</ul></section>
      </article>
    </div>
  );
}
