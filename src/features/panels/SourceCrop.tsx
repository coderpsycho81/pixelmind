import { useEffect, useRef } from 'react';
import type { Rect } from '../../domain/types';

/** Shows a piece of the original screenshot, scaled to fit without enlarging past 2×. */
export function SourceCrop({ bitmap, rect, maxHeight = 96, label }: { bitmap: ImageBitmap | null; rect: Rect; maxHeight?: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pad = 4;
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !bitmap) return;
    const w = Math.max(1, rect.w + pad * 2), h = Math.max(1, rect.h + pad * 2), k = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * k;
    canvas.height = h * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, rect.x - pad, rect.y - pad, w, h, 0, 0, canvas.width, canvas.height);
  }, [bitmap, rect]);
  return <canvas ref={ref} role="img" aria-label={label} className="block max-w-full rounded-sm border border-line" style={{ maxHeight, aspectRatio: `${rect.w + pad * 2} / ${rect.h + pad * 2}`, width: Math.min(rect.w + pad * 2, 420), objectFit: 'contain' }} />;
}
