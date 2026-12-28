import { useEffect, useMemo, useRef, useState } from 'react';
import { walk } from '../../domain/tree';
import type { DesignElement, Page } from '../../domain/types';
import { actions, useEditor } from '../../editor/store';
import { MOBILE_MAX, TABLET_MAX } from '../../export/html';
import { SelectField, Slider } from '../../ui/controls';
import { usePreviewDocument } from '../preview';
import { tr, trStored } from '../../i18n';

function Artboard({ title, width, scale, srcDoc }: { title: string; width: number; scale: number; srcDoc: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);
  const observer = useRef<ResizeObserver | null>(null);
  // The frame has no scripts but shares this origin, so its real height can be followed from here.
  const measure = () => {
    const body = frame.current?.contentDocument?.body;
    observer.current?.disconnect();
    if (!body) return;
    observer.current = new ResizeObserver(() => setHeight(Math.max(200, Math.ceil(body.getBoundingClientRect().height))));
    observer.current.observe(body);
  };
  useEffect(() => () => observer.current?.disconnect(), []);
  return (
    <figure className="shrink-0">
      <figcaption className="mb-2 flex justify-between gap-3 text-xs"><span className="font-medium">{title}</span><span className="text-faint">{width}px</span></figcaption>
      <div className="overflow-hidden rounded-sm border border-line-strong bg-white" style={{ width: width * scale, height: height * scale }}>
        <iframe ref={frame} title={tr('{0} preview, {1}px wide', title, width)} srcDoc={srcDoc} sandbox="allow-same-origin" scrolling="no" tabIndex={-1} onLoad={measure}
          style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }} />
      </div>
    </figure>
  );
}

export function ResponsiveView({ page }: { page: Page }) {
  const tokens = useEditor((s) => s.project!.tokens);
  const srcDoc = usePreviewDocument(page, tokens, 'bars');
  const [scale, setScale] = useState<number | null>(null);
  const [room, setRoom] = useState(1000);
  const host = useRef<HTMLDivElement>(null);
  const desktop = Math.max(TABLET_MAX + 1, page.design.width);
  const boards: [string, number][] = [['Desktop', desktop], ['Tablet', 768], ['Mobile', 390]];
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry!.contentRect.width));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  const fit = Math.max(0.2, Math.min(1, (room - 24 * (boards.length + 1)) / boards.reduce((n, [, w]) => n + w, 0)));
  const shown = scale ?? fit;
  const groups = useMemo(() => {
    const list: DesignElement[] = [];
    walk(page.design, (el) => { if (el.visible && !el.text && el.kind !== 'icon' && el.kind !== 'divider' && el.kind !== 'button') list.push(el); });
    return list;
  }, [page.design]);
  const rule = (id: string, patch: Partial<DesignElement['responsive']>) => actions.update([id], 'Change responsive rule', (el) => ({ responsive: { ...el.responsive, ...patch } }));

  return (
    <div className="flex min-h-0 flex-1 max-lg:flex-col">
      <div ref={host} className="min-h-0 min-w-0 flex-1 overflow-auto bg-well">
        <div className="sticky top-0 left-0 z-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-panel px-4 py-2.5">
          <p className="max-w-xl text-xs text-soft">{tr('Approximate layouts worked out from your design. A single screenshot cannot show how the original site adapts.')}</p>
          <Slider label={tr('Scale')} className="ml-auto w-48" min={0.2} max={1} value={shown} onChange={setScale} />
        </div>
        {srcDoc ? <div className="flex w-max items-start gap-6 p-6">{boards.map(([title, width]) => <Artboard key={title} title={tr(title)} width={width} scale={shown} srcDoc={srcDoc} />)}</div> : <p className="p-6 text-faint">{tr('Building previews…')}</p>}
      </div>
      <aside aria-label={tr('Responsive rules')} className="w-72 shrink-0 overflow-y-auto border-l border-line bg-panel max-lg:max-h-64 max-lg:w-full max-lg:border-t max-lg:border-l-0">
        <div className="border-b border-line p-3"><h2 className="text-xs font-semibold">{tr('Rules per element')}</h2><p className="mt-1 text-2xs text-faint">{tr('Tablet rules apply up to {0}px, mobile rules up to {1}px. Automatic puts wide rows into two columns, then one.', TABLET_MAX, MOBILE_MAX)}</p></div>
        <ul>
          {groups.map((el) => (
            <li key={el.id} className="flex flex-col gap-2 border-b border-line p-3">
              <p className="truncate text-xs font-medium">{trStored(el.name)}</p>
              {el.children.length > 1 && <SelectField label={tr('Stack children')} showLabel={false} value={el.responsive.stackAt} onChange={(stackAt) => rule(el.id, { stackAt })} options={[{ value: 'auto', label: tr('Stack automatically') }, { value: 'tablet', label: tr('Stack from tablet down') }, { value: 'mobile', label: tr('Stack on mobile') }, { value: 'never', label: tr('Never stack') }]} />}
              <div className="flex gap-4 text-xs text-soft">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={el.responsive.hideOnTablet} onChange={(e) => rule(el.id, { hideOnTablet: e.target.checked })} />{' '}{tr('Hide on tablet')}</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={el.responsive.hideOnMobile} onChange={(e) => rule(el.id, { hideOnMobile: e.target.checked })} />{' '}{tr('Hide on mobile')}</label>
              </div>
            </li>
          ))}
          {groups.length === 0 && <li className="p-3 text-xs text-faint">{tr('This page has no boxes or pictures to set rules for.')}</li>}
        </ul>
      </aside>
    </div>
  );
}
