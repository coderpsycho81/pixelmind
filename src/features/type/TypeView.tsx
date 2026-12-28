import { useMemo, useState } from 'react';
import { href, navigate } from '../../app/router';
import { walk } from '../../domain/tree';
import type { DesignElement, Page } from '../../domain/types';
import { actions, useEditor } from '../../editor/store';
import { EstimateTag, NumberField, SelectField } from '../../ui/controls';
import { TypeTokens } from '../color/ColorView';
import { SourceCrop } from '../panels/SourceCrop';
import { useBitmap } from '../usePage';
import { FontField } from './FontField';
import { WEIGHTS } from './fonts';
import { tr, trStored } from '../../i18n';

function TextRow({ el, bitmap }: { el: DesignElement; bitmap: ImageBitmap | null }) {
  const text = el.text!, { provenance } = text;
  const set = (patch: Parameters<typeof actions.text>[1], key?: string) => actions.text([el.id], patch, key);
  const single = text.lines.length <= 1;
  return (
    <li className="grid gap-4 border-b border-line py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <button type="button" className="mb-2 text-xs font-medium hover:underline" onClick={() => { useEditor.getState().select([el.id]); navigate(href.project(useEditor.getState().project!.id)); }}>{trStored(el.name)}</button>
        {el.evidence.origin === 'detected' ? <SourceCrop bitmap={bitmap} rect={el.evidence.rect} maxHeight={150} label={tr('Source pixels of {0}', trStored(el.name))} /> : <p className="text-xs text-faint">{tr('Added by hand, so there are no source pixels.')}</p>}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        <textarea aria-label={tr('Wording of {0}', trStored(el.name))} rows={single ? 1 : Math.min(5, text.lines.length)} value={text.content} onChange={(e) => set({ content: e.target.value }, 'content')} placeholder={tr('Type the words you see')}
          className="w-full resize-y rounded-sm border border-transparent bg-well px-2 py-1.5 text-sm placeholder:text-faint hover:border-line-strong focus:border-cyan focus:outline-none" />
        <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-4">
          <NumberField label={tr('Size')} unit="px" min={1} max={400} value={text.fontSize} hint={provenance.fontSize === 'estimated' && <EstimateTag />} onCommit={(fontSize) => set({ fontSize, provenance: { ...provenance, fontSize: 'edited' } }, 'size')} />
          <SelectField label={tr('Weight')} value={String(text.fontWeight)} hint={provenance.fontWeight === 'estimated' && <EstimateTag />} options={WEIGHTS.map((w) => ({ value: String(w), label: String(w) }))} onChange={(v) => set({ fontWeight: Number(v), provenance: { ...provenance, fontWeight: 'edited' } })} />
          <div className="col-span-2"><FontField value={text.fontFamily} known={provenance.fontFamily === 'edited'} onChange={(fontFamily) => set({ fontFamily, provenance: { ...provenance, fontFamily: 'edited' } })} /></div>
        </div>
      </div>
    </li>
  );
}

export function TypeView({ page }: { page: Page }) {
  const project = useEditor((s) => s.project)!;
  const { bitmap } = useBitmap(page.screenshot.imageId);
  const [only, setOnly] = useState<'all' | 'unread'>('all');
  const texts = useMemo(() => {
    const list: DesignElement[] = [];
    walk(page.design, (el) => { if (el.text) list.push(el); });
    return list;
  }, [page.design]);
  const unread = texts.filter((el) => !el.text!.content);
  const shown = only === 'all' ? texts : unread;
  const fontless = texts.filter((el) => el.text!.provenance.fontFamily === 'unknown');
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h2 className="text-base font-semibold">{tr('Text on this page')}</h2>
        <p className="mt-1 max-w-prose text-soft">{tr('Size, weight and line height are measured from letter shapes using average font proportions, so sizes are usually within about 10% and weights within a step or two. The typeface and the words cannot be recovered from pixels: choose and type them here.')}</p>
        <div className="mt-6 grid gap-6 rounded-lg border border-line p-5 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold">{tr('Set one font for every text without one')}</h3>
            {fontless.length ? <FontField value="system-ui, sans-serif" known={false} showLabel={false} onChange={(fontFamily) => actions.update(fontless.map((e) => e.id), 'Choose font', (el) => ({ text: { ...el.text!, fontFamily, provenance: { ...el.text!.provenance, fontFamily: 'edited' } } }))} /> : <p className="text-xs text-soft">{tr('Every text element has a font you chose.')}</p>}
          </div>
          <div><h3 className="mb-2 text-xs font-semibold">{tr('Type tokens: size, weight, line height')}</h3><TypeTokens tokens={project.tokens.type} /></div>
        </div>
        <div className="mt-8 flex items-end justify-between gap-4 border-b border-line pb-3">
          <p>{texts.length === 1 ? tr('1 text element, {0} without wording', unread.length) : tr('{0} text elements, {1} without wording', texts.length, unread.length)}</p>
          <label className="flex items-center gap-2 text-xs text-soft"><input type="checkbox" checked={only === 'unread'} onChange={(e) => setOnly(e.target.checked ? 'unread' : 'all')} />{' '}{tr('Only show missing wording')}</label>
        </div>
        <ul>{shown.map((el) => <TextRow key={el.id} el={el} bitmap={bitmap} />)}</ul>
        {shown.length === 0 && <p className="py-8 text-soft">{texts.length ? tr('All wording has been typed in.') : tr('No text was found here. Draw a text element on the canvas to add one.')}</p>}
      </div>
    </div>
  );
}
