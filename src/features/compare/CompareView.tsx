import { useEffect, useMemo, useRef, useState, type PointerEvent, type UIEvent } from 'react';
import type { Page } from '../../domain/types';
import { compareRasters } from '../../render/difference';
import { makeCanvas, renderDesign } from '../../render/images';
import { Segmented, Slider } from '../../ui/controls';
import { useBitmap } from '../usePage';
import { tr } from '../../i18n';

type Mode = 'side' | 'overlay' | 'swipe' | 'difference';

function Bitmap({ canvas, label, className, style }: { canvas: HTMLCanvasElement; label: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current!;
    target.width = canvas.width;
    target.height = canvas.height;
    target.getContext('2d')!.drawImage(canvas, 0, 0);
  }, [canvas]);
  return <canvas ref={ref} role="img" aria-label={label} className={`block w-full ${className ?? ''}`} style={style} />;
}

export function CompareView({ page }: { page: Page }) {
  const { bitmap, missing } = useBitmap(page.screenshot.imageId);
  const [mode, setMode] = useState<Mode>('side');
  const [opacity, setOpacity] = useState(0.5);
  const [split, setSplit] = useState(0.5);
  const left = useRef<HTMLDivElement>(null), right = useRef<HTMLDivElement>(null);
  const { design } = page;

  const rendered = useMemo(() => {
    if (!bitmap) return null;
    const scale = Math.min(1, Math.sqrt(10_000_000 / (design.width * design.height)));
    const [source, ctx] = makeCanvas(design.width * scale, design.height * scale);
    ctx.drawImage(bitmap, 0, 0, source.width, source.height);
    return { source, result: renderDesign(design, bitmap, scale) };
  }, [bitmap, design]);
  const difference = useMemo(() => {
    if (!rendered || mode !== 'difference') return null;
    const { source, result } = rendered, { width, height } = source;
    const [canvas, ctx] = makeCanvas(width, height);
    const out = ctx.createImageData(width, height);
    const stats = compareRasters(source.getContext('2d')!.getImageData(0, 0, width, height).data, result.getContext('2d')!.getImageData(0, 0, width, height).data, out.data);
    ctx.putImageData(out, 0, 0);
    return { canvas, ...stats };
  }, [mode, rendered]);

  const follow = (other: React.RefObject<HTMLDivElement | null>) => (e: UIEvent<HTMLDivElement>) => {
    if (other.current && Math.abs(other.current.scrollTop - e.currentTarget.scrollTop) > 1) other.current.scrollTop = e.currentTarget.scrollTop;
  };
  const swipe = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    setSplit(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
  };
  const unread = Object.values(design.elements).filter((el) => el.text && !el.text.content).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-panel px-4 py-1.5">
        <Segmented<Mode> label={tr('Comparison mode')} value={mode} onChange={setMode} options={[{ value: 'side', label: tr('Side by side') }, { value: 'overlay', label: tr('Overlay') }, { value: 'swipe', label: tr('Swipe') }, { value: 'difference', label: tr('Difference') }]} />
        {mode === 'overlay' && <Slider label={tr('Reconstruction')} className="w-64" value={opacity} onChange={setOpacity} />}
        {mode === 'swipe' && <Slider label={tr('Divider')} className="w-56" value={split} onChange={setSplit} />}
        {difference && <p className="text-xs text-soft">{tr('{0}% of pixels differ visibly. Average difference {1}%.', (difference.changed * 100).toFixed(1), (difference.mean * 100).toFixed(1))}</p>}
        {unread > 0 && <p className="text-xs text-yellow">{unread === 1 ? tr('1 text element has no wording yet and shows as bars.') : tr('{0} text elements have no wording yet and show as bars.', unread)}</p>}
      </div>
      {!rendered ? <p className="p-6 text-faint">{missing ? tr('The stored screenshot is missing, so there is nothing to compare with.') : tr('Rendering…')}</p> : mode === 'side' ? (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-px bg-line">
          {([['Screenshot', left, right, rendered.source], ['Reconstruction', right, left, rendered.result]] as const).map(([title, own, other, canvas]) => (
            <section key={title} aria-label={tr(title)} className="flex min-h-0 min-w-0 flex-col bg-well">
              <h2 className="px-4 py-2 text-xs font-medium text-soft">{tr(title)}</h2>
              <div ref={own} tabIndex={0} onScroll={follow(other)} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"><Bitmap canvas={canvas} label={tr(title)} /></div>
            </section>
          ))}
        </div>
      ) : (
        <div tabIndex={0} aria-label={tr('Comparison')} className="min-h-0 flex-1 overflow-auto bg-well p-6">
          <div className="relative mx-auto touch-pan-y select-none" style={{ maxWidth: design.width, cursor: mode === 'swipe' ? 'ew-resize' : undefined }} {...(mode === 'swipe' ? { onPointerDown: swipe, onPointerMove: swipe } : {})}>
            {mode === 'difference' ? difference && <Bitmap canvas={difference.canvas} label={tr('Difference map. Warmer colours differ more.')} /> : (
              <>
                <Bitmap canvas={rendered.source} label={tr('Screenshot')} />
                <Bitmap canvas={rendered.result} label={tr('Reconstruction')} className="absolute inset-0" style={mode === 'overlay' ? { opacity } : { clipPath: `inset(0 0 0 ${split * 100}%)` }} />
                {mode === 'swipe' && <span aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-cyan" style={{ left: `${split * 100}%` }} />}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
