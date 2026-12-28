import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, Group, Plus, TextAlignCenter, TextAlignEnd, TextAlignStart, Trash2, Ungroup, X, type LucideIcon,
} from 'lucide-react';
import { useId } from 'react';
import { textContrast } from '../../domain/contrast';
import { CONTAINER_KINDS, KIND_LABELS } from '../../domain/factory';
import { isLocked, paddingOf } from '../../domain/tree';
import type { DesignElement, ElementKind, Page } from '../../domain/types';
import { measureBetween, type AlignMode } from '../../editor/geometry';
import { actions, useEditor, withDesign } from '../../editor/store';
import { Button, ColorField, EstimateTag, IconButton, NumberField, Section, SelectField, Segmented, Slider, TextField, cx } from '../../ui/controls';
import { FontField } from '../type/FontField';
import { WEIGHTS } from '../type/fonts';
import { useBitmap } from '../usePage';
import { SourceCrop } from './SourceCrop';
import { tr, trStored } from '../../i18n';

const kindOptions = () => (Object.keys(KIND_LABELS) as ElementKind[]).map((value) => ({ value, label: tr(KIND_LABELS[value]) }));
const ALIGNMENTS: [AlignMode, string, LucideIcon][] = [
  ['left', 'Align left edges', AlignStartVertical], ['center', 'Align horizontal centres', AlignCenterVertical], ['right', 'Align right edges', AlignEndVertical],
  ['top', 'Align top edges', AlignStartHorizontal], ['middle', 'Align vertical centres', AlignCenterHorizontal], ['bottom', 'Align bottom edges', AlignEndHorizontal],
];

function AlignTools({ count }: { count: number }) {
  return (
    <div className="flex flex-wrap items-center gap-0.5">
      {ALIGNMENTS.map(([mode, label, icon]) => <IconButton key={mode} icon={icon} label={count > 1 ? tr(label) : tr('{0} with parent', tr(label))} size="sm" onClick={() => actions.align(mode)} />)}
      {count > 2 && <><IconButton icon={AlignHorizontalSpaceAround} label={tr('Even out horizontal gaps')} size="sm" onClick={() => actions.distribute('x')} /><IconButton icon={AlignVerticalSpaceAround} label={tr('Even out vertical gaps')} size="sm" onClick={() => actions.distribute('y')} /></>}
    </div>
  );
}

export function ContrastLine({ ratio, aa, aaa, note }: { ratio: number; aa: boolean; aaa: boolean; note?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
      <span className="font-semibold">{ratio.toFixed(2)}:1</span>
      <span className={aa ? 'text-green' : 'text-red'}>{aaa ? tr('Passes AAA') : aa ? tr('Passes AA') : tr('Fails AA')}</span>
      {note && <span className="text-faint">{note}</span>}
    </p>
  );
}

function TextSection({ page, el }: { page: Page; el: DesignElement }) {
  const text = el.text!;
  const { bitmap } = useBitmap(page.screenshot.imageId);
  const id = useId();
  const contrast = textContrast(page.design, el.id);
  const set = (patch: Parameters<typeof actions.text>[1], key?: string) => actions.text([el.id], patch, key);
  const provenance = text.provenance;
  return (
    <>
      <Section title={tr('Wording')}>
        {el.evidence.origin === 'detected' && <div className="mb-2"><SourceCrop bitmap={bitmap} rect={el.evidence.rect} label={tr('Source pixels of this text')} /></div>}
        <label htmlFor={id} className="sr-only">{tr('Wording')}</label>
        <textarea id={id} rows={Math.min(6, Math.max(2, text.lines.length))} value={text.content} onChange={(e) => set({ content: e.target.value }, 'content')} placeholder={tr('Type the words you see')}
          className="w-full resize-y rounded-sm border border-transparent bg-well px-2 py-1.5 text-xs placeholder:text-faint hover:border-line-strong focus:border-cyan focus:outline-none" />
        {!text.content && <p className="mt-1.5 text-2xs text-faint">{tr('Wording is not read from the image. Until you type it, the design shows bars at the measured line widths.')}</p>}
      </Section>
      <Section title={tr('Type')}>
        <div className="flex flex-col gap-2.5">
          <FontField key={el.id} value={text.fontFamily} known={provenance.fontFamily === 'edited'} onChange={(fontFamily) => set({ fontFamily, provenance: { ...provenance, fontFamily: 'edited' } })} />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={tr('Size')} unit="px" min={1} max={400} value={text.fontSize} hint={provenance.fontSize === 'estimated' && <EstimateTag />} onCommit={(fontSize) => set({ fontSize, provenance: { ...provenance, fontSize: 'edited' } }, 'size')} />
            <SelectField label={tr('Weight')} value={String(text.fontWeight)} hint={provenance.fontWeight === 'estimated' && <EstimateTag />} options={WEIGHTS.map((w) => ({ value: String(w), label: String(w) }))} onChange={(v) => set({ fontWeight: Number(v), provenance: { ...provenance, fontWeight: 'edited' } })} />
            <NumberField label={tr('Line height')} unit="px" min={1} max={600} value={text.lineHeight} onCommit={(lineHeight) => set({ lineHeight }, 'line')} />
            <NumberField label={tr('Letter spacing')} unit="px" min={-20} max={50} step={0.1} value={text.letterSpacing} onCommit={(letterSpacing) => set({ letterSpacing }, 'spacing')} />
          </div>
          <div className="flex gap-2">
            <Segmented label={tr('Text alignment')} className="flex-1" value={text.align} onChange={(align) => set({ align })} options={[{ value: 'left', label: tr('Left'), icon: TextAlignStart, hideLabel: true }, { value: 'center', label: tr('Centre'), icon: TextAlignCenter, hideLabel: true }, { value: 'right', label: tr('Right'), icon: TextAlignEnd, hideLabel: true }]} />
          </div>
          <SelectField label={tr('Role')} value={text.role} options={[{ value: 'heading', label: tr('Heading') }, { value: 'body', label: tr('Body text') }, { value: 'label', label: tr('Label') }]} onChange={(role) => set({ role })} />
          <ColorField label={tr('Text colour')} value={text.color} onChange={(color) => set({ color }, 'color')} />
          {contrast ? <ContrastLine {...contrast} note={contrast.basis === 'gradient' ? tr('on {0}, worst stop', trStored(contrast.behind)) : tr('on {0}', trStored(contrast.behind))} /> : <p className="text-2xs text-faint">{tr('Contrast is not reported over pictures.')}</p>}
        </div>
      </Section>
    </>
  );
}

function SurfaceSection({ el }: { el: DesignElement }) {
  const { style } = el;
  const set = (patch: Parameters<typeof actions.style>[1], key?: string) => actions.style([el.id], patch, key);
  const picture = el.kind === 'image' || el.kind === 'icon';
  return (
    <Section title={tr('Appearance')}>
      <div className="flex flex-col gap-2.5">
        {!picture && <ColorField label={el.kind === 'text' ? tr('Background') : tr('Fill')} value={style.fill} onChange={(fill) => set({ fill }, 'fill')} onClear={() => set({ fill: null })} />}
        {style.gradient && (
          <div className="rounded-sm bg-well p-2">
            <div className="mb-2 flex items-center justify-between text-2xs text-faint">{tr('Gradient')}{' '}<IconButton icon={X} size="sm" label={tr('Remove gradient')} onClick={() => set({ gradient: null })} /></div>
            <div className="mb-2 h-4 rounded-xs" style={{ background: `linear-gradient(90deg, ${style.gradient.stops.map((s) => s.color).join(', ')})` }} />
            <div className="grid grid-cols-2 gap-2">
              {style.gradient.stops.map((stop, i) => <ColorField key={i} label={i === 0 ? tr('Start') : tr('End')} value={stop.color} onChange={(color) => set({ gradient: { ...style.gradient!, stops: style.gradient!.stops.map((s, k) => (k === i ? { ...s, color } : s)) } }, `stop${i}`)} />)}
              <NumberField label={tr('Angle')} unit="°" min={0} max={360} value={style.gradient.angle} onCommit={(angle) => set({ gradient: { ...style.gradient!, angle } }, 'angle')} />
            </div>
          </div>
        )}
        <Slider label={tr('Opacity')} value={style.opacity} onChange={(opacity) => set({ opacity }, 'opacity')} />
        <div className="grid grid-cols-2 gap-2">
          <NumberField label={tr('Corner radius')} unit="px" min={0} value={style.radius} hint={el.evidence.origin === 'detected' && style.radius > 0 && <EstimateTag />} onCommit={(radius) => set({ radius }, 'radius')} />
          <NumberField label={tr('Border width')} unit="px" min={0} max={40} value={style.borderWidth} onCommit={(borderWidth) => set({ borderWidth, borderColor: style.borderColor ?? '#8a8a8a' }, 'border')} />
        </div>
        {style.borderWidth > 0 && <ColorField label={tr('Border colour')} value={style.borderColor} onChange={(borderColor) => set({ borderColor }, 'borderColor')} />}
        {CONTAINER_KINDS.has(el.kind) && (style.shadow ? (
          <div className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
            <NumberField label={tr('Shadow Y')} value={style.shadow.y} min={-100} max={100} onCommit={(y) => set({ shadow: { ...style.shadow!, y } }, 'sy')} />
            <NumberField label={tr('Blur')} value={style.shadow.blur} min={0} max={200} onCommit={(blur) => set({ shadow: { ...style.shadow!, blur } }, 'sb')} />
            <NumberField label={tr('Strength')} unit="%" value={style.shadow.alpha * 100} min={0} max={100} onCommit={(v) => set({ shadow: { ...style.shadow!, alpha: v / 100 } }, 'sa')} />
            <IconButton icon={Trash2} label={tr('Remove shadow')} size="sm" onClick={() => set({ shadow: null })} />
          </div>
        ) : <button type="button" className="inline-flex items-center gap-1 self-start text-xs text-soft hover:text-text" onClick={() => set({ shadow: { y: 4, blur: 12, color: '#000000', alpha: 0.12 } })}><Plus size={13} aria-hidden />{' '}{tr('Add shadow')}</button>)}
      </div>
    </Section>
  );
}

function ElementInspector({ page, el }: { page: Page; el: DesignElement }) {
  const doc = page.design;
  const locked = isLocked(doc, el.id);
  const padding = CONTAINER_KINDS.has(el.kind) ? paddingOf(doc, el.id) : null;
  const responsive = (patch: Partial<DesignElement['responsive']>) => actions.update([el.id], 'Change responsive rule', (e) => ({ responsive: { ...e.responsive, ...patch } }));
  const { evidence } = el;
  return (
    <>
      <Section title={tr('Element')} aside={<AlignTools count={1} />}>
        <div className="grid grid-cols-2 gap-2">
          <TextField label={tr('Name')} value={trStored(el.name)} onCommit={(name) => actions.rename(el.id, name)} />
          <SelectField label={tr('Component')} value={el.kind} options={kindOptions()} onChange={(kind) => actions.setKind([el.id], kind)} />
        </div>
      </Section>
      <Section title={tr('Position and size')} aside={locked && <span className="text-2xs text-faint">{tr('Locked')}</span>}>
        <div className="grid grid-cols-4 gap-2">
          {([['X', 'x'], ['Y', 'y'], ['W', 'w'], ['H', 'h']] as const).map(([label, key]) => <NumberField key={key} label={label} disabled={locked} value={el.rect[key]} onCommit={(v) => actions.setRect(el.id, { [key]: v })} />)}
        </div>
        {padding && (
          <div className="mt-2.5">
            <p className="mb-1 text-2xs text-faint">{tr('Inner spacing')}</p>
            <div className="grid grid-cols-4 gap-2">
              {(['top', 'right', 'bottom', 'left'] as const).map((side) => <NumberField key={side} label={tr(side[0]!.toUpperCase() + side.slice(1))} disabled={locked} value={padding[side]} onCommit={(v) => actions.setPadding(el.id, side, v)} />)}
            </div>
          </div>
        )}
      </Section>
      {el.text && <TextSection page={page} el={el} />}
      <SurfaceSection el={el} />
      <Section title={tr('Responsive')}>
        <div className="flex flex-col gap-2">
          {el.children.length > 1 && <SelectField label={tr('Stack children')} value={el.responsive.stackAt} onChange={(stackAt) => responsive({ stackAt })} options={[{ value: 'auto', label: tr('Automatic') }, { value: 'tablet', label: tr('From tablet down') }, { value: 'mobile', label: tr('On mobile') }, { value: 'never', label: tr('Never') }]} />}
          {([['hideOnTablet', 'Hide on tablet'], ['hideOnMobile', 'Hide on mobile']] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-xs text-soft"><input type="checkbox" checked={el.responsive[key]} onChange={(e) => responsive({ [key]: e.target.checked })} />{tr(label)}</label>
          ))}
        </div>
      </Section>
      <Section title={tr('Where this came from')}>
        {evidence.origin === 'manual' ? <p className="text-xs text-soft">{tr('Added by hand.')}</p> : (
          <>
            <p className={cx('text-xs', evidence.confidence < 0.6 ? 'text-yellow' : 'text-soft')}>{tr('{0} (score {1} of 100)', evidence.confidence >= 0.8 ? tr('Strong evidence') : evidence.confidence >= 0.6 ? tr('Fair evidence') : tr('Weak evidence, check it'), Math.round(evidence.confidence * 100))}</p>
            <ul className="mt-1.5 list-disc pl-4 text-xs text-faint">{evidence.reasons.map((r) => <li key={r}>{trStored(r)}</li>)}</ul>
            <p className="mt-2 text-2xs text-faint">{tr('The score adds up measured clues. It is not a probability.')}</p>
          </>
        )}
      </Section>
    </>
  );
}

function PageInspector({ page }: { page: Page }) {
  const { analysis, design, screenshot } = page;
  return (
    <>
      <Section title={tr('Page')}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          <dt className="text-faint">{tr('Size')}</dt><dd>{design.width} × {design.height}px</dd>
          <dt className="text-faint">{tr('Source')}</dt><dd className="truncate" title={screenshot.fileName}>{screenshot.fileName}</dd>
          <dt className="text-faint">{tr('Elements')}</dt><dd>{Object.keys(design.elements).length}</dd>
          {analysis && <><dt className="text-faint">{tr('Analysis')}</dt><dd>{tr('{0}s at {1}% resolution', (analysis.durationMs / 1000).toFixed(1), Math.round(analysis.scale * 100))}</dd></>}
        </dl>
        <div className="mt-3"><ColorField label={tr('Page background')} value={design.background} onChange={(background) => useEditor.getState().commit('Change background', (p) => withDesign(p, (d) => ({ ...d, background })), 'background')} /></div>
      </Section>
      {Boolean(analysis?.warnings.length) && (
        <Section title={tr('Worth knowing')}><ul className="flex flex-col gap-2 text-xs text-yellow">{analysis!.warnings.map((w) => <li key={w}>{trStored(w)}</li>)}</ul></Section>
      )}
      <Section title={tr('Getting around')}>
        <ul className="flex flex-col gap-1.5 text-xs text-soft">
          <li>{tr('Click anything in the screenshot to select it. Hold Ctrl to pick its parent.')}</li>
          <li>{tr('Select one element, hold Alt and point at another to measure between them.')}</li>
          <li>{tr('Dashed yellow outlines have weak evidence and need a look.')}</li>
        </ul>
      </Section>
    </>
  );
}

export function Inspector({ page }: { page: Page }) {
  const selection = useEditor((s) => s.selection);
  const elements = selection.flatMap((id) => page.design.elements[id] ?? []);
  if (elements.length === 0) return <PageInspector page={page} />;
  if (elements.length === 1) return <ElementInspector key={elements[0]!.id} page={page} el={elements[0]!} />;
  const gap = elements.length === 2 ? measureBetween(elements[0]!.rect, elements[1]!.rect) : [];
  const ids = elements.map((e) => e.id);
  const same = <T,>(read: (e: DesignElement) => T) => (elements.every((e) => read(e) === read(elements[0]!)) ? read(elements[0]!) : null);
  return (
    <>
      <Section title={tr('{0} elements', elements.length)} aside={<AlignTools count={elements.length} />}>
        <div className="flex gap-2"><Button icon={Group} onClick={actions.group}>{tr('Group')}</Button>{elements.some((e) => e.children.length) && <Button icon={Ungroup} onClick={actions.ungroup}>{tr('Ungroup')}</Button>}</div>
      </Section>
      {gap.length > 0 && (
        <Section title={tr('Distance')}><ul className="flex flex-col gap-1 text-xs">{gap.map((m, i) => <li key={i} className="flex justify-between"><span className="text-faint">{m.axis === 'x' ? tr('Horizontal') : tr('Vertical')}</span><span className="font-semibold text-magenta">{Math.round(m.value * 10) / 10}px</span></li>)}</ul></Section>
      )}
      <Section title={tr('Change all')}>
        <div className="flex flex-col gap-2.5">
          <SelectField label={tr('Component')} value={same((e) => e.kind) ?? ('' as ElementKind)} options={[...(same((e) => e.kind) ? [] : [{ value: '' as ElementKind, label: tr('Mixed') }]), ...kindOptions()]} onChange={(kind) => { if (kind) actions.setKind(ids, kind); }} />
          <ColorField label={tr('Fill')} value={same((e) => e.style.fill)} onChange={(fill) => actions.style(ids, { fill }, 'fill')} />
          {elements.every((e) => e.text) && <ColorField label={tr('Text colour')} value={same((e) => e.text!.color)} onChange={(color) => actions.text(ids, { color }, 'color')} />}
          <NumberField label={tr('Corner radius')} unit="px" min={0} value={same((e) => e.style.radius) ?? 0} onCommit={(radius) => actions.style(ids, { radius }, 'radius')} />
          <Slider label={tr('Opacity')} value={same((e) => e.style.opacity) ?? 1} onChange={(opacity) => actions.style(ids, { opacity }, 'opacity')} />
        </div>
      </Section>
    </>
  );
}
