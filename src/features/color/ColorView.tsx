import { Copy, Download, Pipette, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { downloadText } from '../../app/download';
import { navigate, href } from '../../app/router';
import { auditContrast } from '../../domain/contrast';
import { createId } from '../../domain/factory';
import { deriveTokens, recolor, rescaleRadius, restyleType, slug } from '../../domain/tokens';
import type { Page, Project, SizeToken, TokenSet } from '../../domain/types';
import { useEditor } from '../../editor/store';
import { gradientCss, tokensToCss, tokensToJson } from '../../export/html';
import { Button, ColorField, IconButton, NumberField, Segmented, SelectField, TextField, cx } from '../../ui/controls';
import { copyText } from '../../ui/toast';
import { formatHsl, formatRgb, toHex, wcag } from '../../vision/color';
import { ContrastLine } from '../panels/Inspector';
import { useBitmap } from '../usePage';
import { tr, trStored } from '../../i18n';

type Format = 'hex' | 'rgb' | 'hsl';
const FORMATS: Record<Format, (hex: string) => string> = { hex: (h) => h, rgb: formatRgb, hsl: formatHsl };

export const commitTokens = (label: string, change: (tokens: TokenSet) => TokenSet, key?: string) =>
  useEditor.getState().commit(label, (p) => ({ ...p, tokens: change(p.tokens) }), key);

function Sampler({ page, onPick }: { page: Page; onPick: (hex: string) => void }) {
  const { bitmap } = useBitmap(page.screenshot.imageId);
  const loupe = useRef<HTMLCanvasElement>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const attach = (canvas: HTMLCanvasElement | null) => {
    if (!canvas || !bitmap || canvas.dataset.image === page.screenshot.imageId) return;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(bitmap, 0, 0);
    canvas.dataset.image = page.screenshot.imageId;
  };
  const read = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget, box = canvas.getBoundingClientRect();
    const x = Math.min(canvas.width - 1, Math.floor(((e.clientX - box.left) / box.width) * canvas.width)), y = Math.min(canvas.height - 1, Math.floor(((e.clientY - box.top) / box.height) * canvas.height));
    const [r, g, b] = canvas.getContext('2d')!.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data;
    const hex = toHex(r!, g!, b!);
    setCurrent(hex);
    const ctx = loupe.current?.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 99, 99);
      ctx.drawImage(canvas, x - 5, y - 5, 11, 11, 0, 0, 99, 99);
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(45, 45, 9, 9);
    }
    return hex;
  };
  return (
    <div className="flex gap-4">
      <div className="max-h-96 min-w-0 flex-1 overflow-auto rounded-md bg-well"><canvas key={page.id} ref={attach} role="img" aria-label={tr('Screenshot. Click a point to sample its colour.')} className="block w-full cursor-crosshair" onPointerMove={read} onPointerDown={(e) => onPick(read(e))} /></div>
      <div className="w-[99px] shrink-0">
        <canvas ref={loupe} width={99} height={99} aria-hidden className="rounded-sm bg-well" />
        <p className="mt-2 font-mono text-xs">{current ?? tr('Point at the image')}</p>
      </div>
    </div>
  );
}

function ContrastChecker({ colors }: { colors: string[] }) {
  const [text, setText] = useState(colors[1] ?? '#111111');
  const [background, setBackground] = useState(colors[0] ?? '#ffffff');
  const [size, setSize] = useState(16);
  const [weight, setWeight] = useState('400');
  const verdict = wcag(text, background, size, Number(weight));
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.2fr]">
      <div className="grid grid-cols-2 content-start gap-3">
        <ColorField label={tr('Text')} value={text} onChange={setText} />
        <ColorField label={tr('Background')} value={background} onChange={setBackground} />
        <NumberField label={tr('Size')} unit="px" min={6} max={200} value={size} onCommit={setSize} />
        <SelectField label={tr('Weight')} value={weight} options={['400', '500', '600', '700'].map((v) => ({ value: v, label: v }))} onChange={setWeight} />
      </div>
      <div className="flex min-h-32 flex-col justify-between gap-4 rounded-md border border-line p-4" style={{ background, color: text }}>
        <p style={{ fontSize: Math.min(size, 48), fontWeight: Number(weight), lineHeight: 1.25 }}>{tr('Readable at a glance?')}</p>
        <div className="self-start rounded-sm bg-panel px-2.5 py-1.5 text-text"><ContrastLine {...verdict} note={tr('{0} text needs {1}:1 for AA', verdict.large ? tr('Large') : tr('Normal'), verdict.large ? '3' : '4.5')} /></div>
      </div>
    </div>
  );
}

function SizeTokens({ kind, tokens }: { kind: 'spacing' | 'radii'; tokens: SizeToken[] }) {
  const title = kind === 'spacing' ? 'Spacing' : 'Corner radius';
  const update = (id: string, patch: Partial<SizeToken>) => useEditor.getState().commit(`Edit ${title.toLowerCase()} token`, (p) => {
    const before = p.tokens[kind].find((t) => t.id === id)!;
    const next: Project = { ...p, tokens: { ...p.tokens, [kind]: p.tokens[kind].map((t) => (t.id === id ? { ...t, ...patch } : t)) } };
    if (kind === 'radii' && patch.value !== undefined) next.pages = p.pages.map((page) => ({ ...page, design: rescaleRadius(page.design, before.value, patch.value!) }));
    return next;
  }, `token:${id}`);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold">{tr(title)}</h3><IconButton size="sm" icon={Plus} label={kind === 'spacing' ? tr('Add spacing token') : tr('Add corner radius token')} onClick={() => commitTokens('Add token', (t) => ({ ...t, [kind]: [...t[kind], { id: createId(), name: `${kind === 'spacing' ? 'space' : 'radius'}-${t[kind].length + 1}`, value: 8 }] }))} /></div>
      {tokens.length === 0 && <p className="text-xs text-faint">{tr('None found.')}</p>}
      <ul className="flex flex-col gap-1.5">
        {tokens.map((t) => (
          <li key={t.id} className="grid grid-cols-[1fr_5rem_3rem_auto] items-center gap-2">
            <TextField showLabel={false} label={tr('Token name')} value={t.name} onCommit={(name) => update(t.id, { name: slug(name) })} />
            <NumberField showLabel={false} label={tr('{0} value', t.name)} unit="px" min={0} max={500} value={t.value} onCommit={(value) => update(t.id, { value })} />
            {kind === 'spacing' ? <span aria-hidden className="h-2 max-w-full bg-magenta" style={{ width: Math.min(48, t.value) }} /> : <span aria-hidden className="size-6 border-t border-l border-soft" style={{ borderTopLeftRadius: Math.min(24, t.value) }} />}
            <IconButton size="sm" icon={Trash2} label={tr('Delete {0}', t.name)} onClick={() => commitTokens('Delete token', (s) => ({ ...s, [kind]: s[kind].filter((x) => x.id !== t.id) }))} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TypeTokens({ tokens }: { tokens: TokenSet['type'] }) {
  const update = (id: string, patch: Partial<TokenSet['type'][number]>) => useEditor.getState().commit('Edit type token', (p) => {
    const before = p.tokens.type.find((t) => t.id === id)!, after = { ...before, ...patch };
    return { ...p, tokens: { ...p.tokens, type: p.tokens.type.map((t) => (t.id === id ? after : t)) }, pages: p.pages.map((page) => ({ ...page, design: restyleType(page.design, before, after) })) };
  }, `token:${id}`);
  return (
    <ul className="flex flex-col gap-1.5">
      {tokens.map((t) => (
        <li key={t.id} className="grid grid-cols-[1fr_4.5rem_4.5rem_4.5rem_auto] items-end gap-2">
          <TextField showLabel={false} label={tr('Token name')} value={t.name} onCommit={(name) => update(t.id, { name: slug(name) })} />
          <NumberField showLabel={false} label={tr('{0} size', t.name)} unit="px" min={1} max={400} value={t.size} onCommit={(size) => update(t.id, { size })} />
          <NumberField showLabel={false} label={tr('{0} weight', t.name)} min={100} max={900} step={100} value={t.weight} onCommit={(weight) => update(t.id, { weight })} />
          <NumberField showLabel={false} label={tr('{0} line height', t.name)} unit="px" min={1} max={600} value={t.lineHeight} onCommit={(lineHeight) => update(t.id, { lineHeight })} />
          <IconButton size="sm" icon={Trash2} label={tr('Delete {0}', t.name)} onClick={() => commitTokens('Delete token', (s) => ({ ...s, type: s.type.filter((x) => x.id !== t.id) }))} />
        </li>
      ))}
      {tokens.length === 0 && <li className="text-xs text-faint">{tr('None found.')}</li>}
    </ul>
  );
}

const Block = ({ title, note, children, aside }: { title: string; note?: string; children: React.ReactNode; aside?: React.ReactNode }) => (
  <section className="border-b border-line py-8 first:pt-0 last:border-0">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{title}</h2>{note && <p className="mt-1 max-w-prose text-xs text-faint">{note}</p>}</div>{aside}</div>
    {children}
  </section>
);

export function ColorView({ page }: { page: Page }) {
  const project = useEditor((s) => s.project)!;
  const [format, setFormat] = useState<Format>('hex');
  const [sampled, setSampled] = useState<string[]>([]);
  const [sampling, setSampling] = useState(false);
  const { tokens } = project;
  const palette = page.analysis?.palette ?? [];
  const audit = useMemo(() => auditContrast(page.design), [page.design]);
  const failing = audit.filter((a) => !a.aa);
  const gradients = Object.values(page.design.elements).filter((el) => el.style.gradient);
  const show = FORMATS[format];
  const addColor = (value: string) => commitTokens('Add colour token', (t) => ({ ...t, colors: [...t.colors, { id: createId(), name: `color-${t.colors.length + 1}`, value }] }));
  const updateColor = (id: string, patch: { name?: string; value?: string }) => useEditor.getState().commit('Edit colour token', (p) => {
    const before = p.tokens.colors.find((t) => t.id === id)!;
    return {
      ...p, tokens: { ...p.tokens, colors: p.tokens.colors.map((t) => (t.id === id ? { ...t, ...patch } : t)) },
      pages: patch.value ? p.pages.map((q) => ({ ...q, design: recolor(q.design, before.value, patch.value!) })) : p.pages,
    };
  }, `token:${id}`);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Block title={tr('Palette')} note={tr('Main colours of the screenshot by area. “Average” marks groups with no single dominant pixel value, such as photos.')}
          aside={<Segmented<Format> label={tr('Colour format')} value={format} onChange={setFormat} options={[{ value: 'hex', label: 'HEX' }, { value: 'rgb', label: 'RGB' }, { value: 'hsl', label: 'HSL' }]} />}>
          {palette.length === 0 ? <p className="text-soft">{tr('This page has no analysis yet. Use “Analyse again” on the canvas.')}</p> : (
            <>
              <div aria-hidden className="mb-4 flex h-14 overflow-hidden rounded-md">{palette.map((c) => <span key={c.hex} style={{ background: c.hex, flexGrow: Math.max(0.012, c.share) }} />)}</div>
              <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                {palette.map((c) => (
                  <li key={c.hex} className="flex items-center gap-3 border-b border-line py-2">
                    <span className="size-8 shrink-0 rounded-sm border border-line-strong" style={{ background: c.hex }} />
                    <div className="min-w-0 flex-1"><p className="truncate font-mono text-xs">{show(c.hex)}</p><p className="text-2xs text-faint">{tr('{0}% of the image', (c.share * 100).toFixed(c.share < 0.01 ? 2 : 1))}{!c.exact && <span className="text-yellow">{tr(', average')}</span>}</p></div>
                    <IconButton size="sm" icon={Copy} label={tr('Copy {0}', show(c.hex))} onClick={() => void copyText(show(c.hex), tr('{0} copied', show(c.hex)))} />
                    <IconButton size="sm" icon={Plus} label={tr('Add {0} as a token', c.hex)} onClick={() => addColor(c.hex)} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Block>

        <Block title={tr('Sample a point')} note={tr('Reads the exact pixel under the pointer. Edges of letters and shapes are blended, so sample flat areas.')}
          aside={<Button icon={Pipette} aria-expanded={sampling} onClick={() => setSampling(!sampling)}>{sampling ? tr('Close sampler') : tr('Open sampler')}</Button>}>
          {sampling && <Sampler page={page} onPick={(hex) => setSampled((s) => [hex, ...s.filter((x) => x !== hex)].slice(0, 12))} />}
          {sampled.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">{sampled.map((hex) => (
              <li key={hex} className="flex items-center gap-2 rounded-sm bg-panel py-1 pr-1 pl-1.5"><span className="size-5 rounded-xs border border-line-strong" style={{ background: hex }} /><span className="font-mono text-xs">{show(hex)}</span>
                <IconButton size="sm" icon={Copy} label={tr('Copy {0}', show(hex))} onClick={() => void copyText(show(hex), tr('{0} copied', show(hex)))} /><IconButton size="sm" icon={Plus} label={tr('Add {0} as a token', hex)} onClick={() => addColor(hex)} /></li>
            ))}</ul>
          )}
        </Block>

        <Block title={tr('Gradients')} note={tr('Straight-line gradients fitted to the pixels of each box. Curved, radial and multi-stop gradients are not reconstructed.')}>
          {gradients.length === 0 ? <p className="text-soft">{tr('No box on this page has an even linear gradient.')}</p> : (
            <ul className="grid gap-4 sm:grid-cols-2">{gradients.map((el) => (
              <li key={el.id}><div className="h-16 rounded-md border border-line" style={{ background: gradientCss(el.style.gradient!) }} />
                <div className="mt-2 flex items-center justify-between gap-2"><p className="min-w-0 truncate text-xs"><span className="font-medium">{trStored(el.name)}</span> <span className="font-mono text-faint">{gradientCss(el.style.gradient!)}</span></p><IconButton size="sm" icon={Copy} label={tr('Copy gradient of {0}', trStored(el.name))} onClick={() => void copyText(gradientCss(el.style.gradient!), tr('Gradient copied'))} /></div></li>
            ))}</ul>
          )}
        </Block>

        <Block title={tr('Text contrast on this page')} note={tr('WCAG 2 ratios between each text colour and the filled box behind it. Text over pictures is left out.')}>
          {audit.length === 0 ? <p className="text-soft">{tr('There is no text to check on this page.')}</p> : (
            <>
              <p className="mb-3">{failing.length === 0 ? tr('All {0} text elements pass AA.', audit.length) : tr('{0} of {1} text elements fall short of AA.', failing.length, audit.length)}</p>
              <ul className="max-h-80 overflow-y-auto rounded-md border border-line">
                {audit.map((a) => (
                  <li key={a.element.id} className="border-b border-line last:border-0">
                    <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-hover" onClick={() => { useEditor.getState().select([a.element.id]); navigate(href.project(project.id)); }}>
                      <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-xs text-xs font-bold" style={{ background: a.background, color: a.element.text!.color }}>Aa</span>
                      <span className="min-w-0 flex-1 truncate text-xs">{a.element.text!.content.split('\n')[0] || trStored(a.element.name)}</span>
                      <ContrastLine {...a} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Block>

        <Block title={tr('Check any pair')}><ContrastChecker key={page.id} colors={[page.design.background, tokens.colors.find((t) => t.name === 'text')?.value ?? '#111111']} /></Block>

        <Block title={tr('Design tokens')} note={tr('Shared by all pages. Changing a colour, radius or type token also updates every element that uses exactly that value.')}
          aside={<div className="flex flex-wrap gap-2">
            <Button onClick={() => commitTokens('Rebuild tokens', () => deriveTokens(project.pages))}>{tr('Rebuild from pages')}</Button>
            <Button icon={Copy} onClick={() => void copyText(tokensToCss(tokens), tr('CSS variables copied'))}>{tr('Copy CSS')}</Button>
            <Button icon={Download} onClick={() => downloadText(tokensToJson(tokens), 'tokens.json', 'application/json')}>{tr('Tokens JSON')}</Button>
          </div>}>
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold">{tr('Colours')}</h3><IconButton size="sm" icon={Plus} label={tr('Add colour token')} onClick={() => addColor('#808080')} /></div>
              <ul className="flex flex-col gap-1.5">{tokens.colors.map((t) => (
                <li key={t.id} className="grid grid-cols-[1fr_8rem_auto] items-center gap-2">
                  <TextField showLabel={false} label={tr('Token name')} value={t.name} onCommit={(name) => updateColor(t.id, { name: slug(name) })} />
                  <ColorField showLabel={false} label={tr('{0} value', t.name)} value={t.value} onChange={(value) => updateColor(t.id, { value })} />
                  <IconButton size="sm" icon={Trash2} label={tr('Delete {0}', t.name)} onClick={() => commitTokens('Delete token', (s) => ({ ...s, colors: s.colors.filter((c) => c.id !== t.id) }))} />
                </li>
              ))}</ul>
            </div>
            <div className={cx('flex flex-col gap-8')}>
              <SizeTokens kind="spacing" tokens={tokens.spacing} />
              <SizeTokens kind="radii" tokens={tokens.radii} />
              <div><h3 className="mb-2 text-xs font-semibold">{tr('Type: size, weight, line height')}</h3><TypeTokens tokens={tokens.type} /></div>
            </div>
          </div>
        </Block>
      </div>
    </div>
  );
}
