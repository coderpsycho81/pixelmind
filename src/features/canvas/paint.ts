import type { DesignDocument, HeatGrid, LayoutMetrics, Rect } from '../../domain/types';
import type { Heatmap, Layer } from '../../editor/view';
import { drawDesign } from '../../render/draw';
import { heatRamp } from '../../render/ramp';

export interface PaintInput {
  doc: DesignDocument;
  bitmap: ImageBitmap | null;
  layer: Layer;
  blend: number;
  heatmap: Heatmap;
  heat: HeatGrid | null;
  /** Working resolution of the heat grid relative to the page. */
  heatScale: number;
  metrics: LayoutMetrics | null;
  zoom: number;
  panX: number;
  panY: number;
  width: number;
  height: number;
  dpr: number;
}

const heatColor = (t: number) => `rgb(${heatRamp(t).join(' ')})`;

function paintHeat(ctx: CanvasRenderingContext2D, input: PaintInput): void {
  const { heatmap, heat, heatScale, doc, metrics, zoom } = input;
  if (heatmap === 'off' || !heat || !metrics) return;
  ctx.fillStyle = heatmap === 'alignment' ? 'rgb(15 15 15 / 0.45)' : 'rgb(15 15 15 / 0.62)';
  ctx.fillRect(0, 0, doc.width, doc.height);
  const size = heat.cell / heatScale;
  if (heatmap === 'alignment') {
    const strongest = metrics.alignments[0]?.count ?? 1;
    for (const line of metrics.alignments) {
      ctx.strokeStyle = heatColor(0.35 + 0.65 * (line.count / strongest));
      ctx.lineWidth = (1 + 2 * (line.count / strongest)) / zoom;
      ctx.beginPath();
      if (line.axis === 'x') { ctx.moveTo(line.position, 0); ctx.lineTo(line.position, doc.height); } else { ctx.moveTo(0, line.position); ctx.lineTo(doc.width, line.position); }
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `${11 / zoom}px system-ui`;
      ctx.textAlign = 'left';
      if (line.axis === 'x') ctx.fillText(`${line.count}`, line.position + 4 / zoom, 14 / zoom);
      else ctx.fillText(`${line.count}`, 4 / zoom, line.position - 4 / zoom);
    }
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, doc.width, doc.height);
  ctx.clip();
  const values = heatmap === 'balance' ? heat.mass : heat.detail;
  values.forEach((v, i) => {
    const filled = v > 4;
    if (heatmap === 'space' ? filled : !filled) return;
    ctx.fillStyle = heatmap === 'space' ? '#38bdd8' : heatColor(v / 100);
    ctx.globalAlpha = heatmap === 'space' ? 0.45 : 0.75;
    ctx.fillRect((i % heat.cols) * size, Math.floor(i / heat.cols) * size, size + 0.5, size + 0.5);
  });
  ctx.restore();
  if (heatmap === 'balance') {
    const x = metrics.balance.x * heat.cols * size, y = metrics.balance.y * heat.rows * size, arm = 18 / zoom;
    ctx.lineWidth = 1 / zoom;
    ctx.strokeStyle = 'rgb(255 255 255 / 0.5)';
    ctx.beginPath();
    ctx.moveTo(doc.width / 2, 0);
    ctx.lineTo(doc.width / 2, doc.height);
    ctx.stroke();
    ctx.lineWidth = 2.5 / zoom;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, arm * 0.6, 0, Math.PI * 2);
    ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
    ctx.stroke();
  }
}

let sheetCache: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;

/** One reusable off-screen surface, cleared for every frame. */
function blendSheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  if (!sheetCache) {
    const canvas = document.createElement('canvas');
    sheetCache = [canvas, canvas.getContext('2d')!];
  }
  sheetCache[0].width = Math.max(1, width);
  sheetCache[0].height = Math.max(1, height);
  return sheetCache;
}

export function paintCanvas(ctx: CanvasRenderingContext2D, input: PaintInput): void {
  const { doc, bitmap, layer, blend, zoom, panX, panY, width, height, dpr } = input;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, panX * dpr, panY * dpr);
  ctx.imageSmoothingEnabled = zoom < 3;
  ctx.imageSmoothingQuality = 'high';
  if (layer !== 'design') {
    if (bitmap) ctx.drawImage(bitmap, 0, 0, doc.width, doc.height);
    else { ctx.fillStyle = '#2a2a2a'; ctx.fillRect(0, 0, doc.width, doc.height); }
  }
  if (layer !== 'source' && !(layer === 'blend' && blend === 0)) {
    const clip: Rect = { x: -panX / zoom, y: -panY / zoom, w: width / zoom, h: height / zoom };
    if (layer === 'design' || blend === 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, doc.width, doc.height);
      ctx.clip();
      drawDesign(ctx, doc, { source: bitmap, clip, scale: zoom * dpr });
      ctx.restore();
    } else {
      // Blend the finished design as one sheet, so overlapping boxes do not add up.
      const [sheet, sctx] = blendSheet(ctx.canvas.width, ctx.canvas.height);
      sctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, panX * dpr, panY * dpr);
      sctx.save();
      sctx.beginPath();
      sctx.rect(0, 0, doc.width, doc.height);
      sctx.clip();
      drawDesign(sctx, doc, { source: bitmap, clip, scale: zoom * dpr });
      sctx.restore();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = blend;
      ctx.drawImage(sheet, 0, 0);
      ctx.restore();
    }
  }
  paintHeat(ctx, input);
}

/** Tick distance in page pixels that keeps labels readable at this zoom. */
export function tickStep(zoom: number): number {
  return [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find((s) => s * zoom >= 56) ?? 5000;
}

export const RULER = 20;

export function paintRuler(ctx: CanvasRenderingContext2D, axis: 'x' | 'y', length: number, zoom: number, pan: number, selection: [number, number] | null, dpr: number): void {
  const horizontal = axis === 'x';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, horizontal ? length : RULER, horizontal ? RULER : length);
  if (selection) {
    ctx.fillStyle = 'rgb(56 189 216 / 0.28)';
    const from = selection[0] * zoom + pan, size = (selection[1] - selection[0]) * zoom;
    if (horizontal) ctx.fillRect(from, 0, size, RULER); else ctx.fillRect(0, from, RULER, size);
  }
  const step = tickStep(zoom);
  ctx.fillStyle = '#8f8f8f';
  ctx.strokeStyle = '#434343';
  ctx.font = '9.5px "Instrument Sans Variable", system-ui';
  ctx.beginPath();
  for (let v = Math.floor(-pan / zoom / step) * step; v * zoom + pan < length; v += step / 5) {
    const at = Math.round(v * zoom + pan) + 0.5, major = Math.abs(v / step - Math.round(v / step)) < 0.01;
    const size = major ? 8 : 4;
    if (horizontal) { ctx.moveTo(at, RULER); ctx.lineTo(at, RULER - size); } else { ctx.moveTo(RULER, at); ctx.lineTo(RULER - size, at); }
    if (!major) continue;
    if (horizontal) ctx.fillText(String(Math.round(v)), at + 3, 10);
    else { ctx.save(); ctx.translate(10, at + 3); ctx.rotate(Math.PI / 2); ctx.fillText(String(Math.round(v)), 0, 0); ctx.restore(); }
  }
  ctx.stroke();
}
