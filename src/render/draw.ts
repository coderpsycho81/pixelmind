import type { DesignDocument, DesignElement, Gradient, Rect, TextStyle } from '../domain/types';
import { parseHex } from '../vision/color';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface DrawOptions {
  /** Screenshot used for picture crops. Without it pictures draw as plain frames. */
  source: CanvasImageSource | null;
  /** Current device scale; canvas shadows ignore transforms. */
  scale?: number;
  /** Visible part of the page, for skipping off-screen elements. */
  clip?: Rect;
}

export const rgba = (hex: string, alpha: number): string => {
  const c = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
};

export function gradientFill(ctx: Context, gradient: Gradient, r: Rect): CanvasGradient {
  const a = (gradient.angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
  const half = (Math.abs(dx) * r.w + Math.abs(dy) * r.h) / 2, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const fill = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  gradient.stops.forEach((s) => fill.addColorStop(s.at, s.color));
  return fill;
}

function path(ctx: Context, r: Rect, radius: number): void {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, Math.max(0, r.w), Math.max(0, r.h), Math.max(0, Math.min(radius, r.w / 2, r.h / 2)));
}

/** Breaks transcribed text into lines that fit the box, honouring manual breaks. */
export function wrapText(content: string, maxWidth: number, measure: (text: string) => number): string[] {
  return content.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > maxWidth) { lines.push(line); line = word; } else line = next;
    }
    return [...lines, line];
  });
}

function drawText(ctx: Context, el: DesignElement, text: TextStyle): void {
  const { rect } = el;
  if (!text.content) {
    // Unread wording is shown as bars matching the measured line extents.
    ctx.fillStyle = rgba(text.color, 0.42);
    const sx = rect.w / Math.max(1, el.evidence.rect.w), sy = rect.h / Math.max(1, el.evidence.rect.h);
    const bars = text.lines.length ? text.lines : [{ x: 0, y: rect.h / sy / 2 - text.fontSize * 0.36, w: rect.w / sx, h: text.fontSize * 0.72 }];
    for (const l of bars) {
      const h = Math.max(1, Math.min(l.h * sy, text.fontSize * 0.72));
      path(ctx, { x: rect.x + l.x * sx, y: rect.y + l.y * sy, w: l.w * sx, h }, Math.min(2, h / 4));
      ctx.fill();
    }
    return;
  }
  ctx.font = `${text.fontWeight} ${text.fontSize}px ${text.fontFamily}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${text.letterSpacing}px`;
  ctx.textAlign = text.align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = text.color;
  // Substitute fonts run slightly wider or narrower, so allow a little overhang before wrapping.
  const lines = text.lines.length === 1 ? text.content.split('\n') : wrapText(text.content, rect.w * 1.04, (t) => ctx.measureText(t).width);
  const x = text.align === 'center' ? rect.x + rect.w / 2 : text.align === 'right' ? rect.x + rect.w : rect.x;
  lines.forEach((line, i) => ctx.fillText(line, x, rect.y + text.lineHeight * (i + 0.5) + text.fontSize * 0.345));
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function drawElement(ctx: Context, el: DesignElement, options: DrawOptions): void {
  const { rect, style } = el;
  if (style.shadow && (style.fill || style.gradient)) {
    ctx.save();
    ctx.shadowColor = rgba(style.shadow.color, style.shadow.alpha);
    ctx.shadowBlur = style.shadow.blur * (options.scale ?? 1);
    ctx.shadowOffsetY = style.shadow.y * (options.scale ?? 1);
    ctx.fillStyle = style.fill ?? style.gradient!.stops[0]!.color;
    path(ctx, rect, style.radius);
    ctx.fill();
    ctx.restore();
  }
  if (style.gradient || style.fill) {
    ctx.fillStyle = style.gradient ? gradientFill(ctx, style.gradient, rect) : style.fill!;
    path(ctx, rect, style.radius);
    ctx.fill();
  }
  if (el.kind === 'image' || el.kind === 'icon') {
    const from = el.evidence.rect;
    ctx.save();
    path(ctx, rect, style.radius);
    ctx.clip();
    if (options.source) ctx.drawImage(options.source, from.x, from.y, from.w, from.h, rect.x, rect.y, rect.w, rect.h);
    else { ctx.fillStyle = 'rgba(128, 128, 128, 0.3)'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h); }
    ctx.restore();
  }
  if (style.borderWidth > 0 && style.borderColor) {
    const b = style.borderWidth;
    ctx.strokeStyle = style.borderColor;
    ctx.lineWidth = b;
    path(ctx, { x: rect.x + b / 2, y: rect.y + b / 2, w: rect.w - b, h: rect.h - b }, style.radius - b / 2);
    ctx.stroke();
  }
  if (el.text) drawText(ctx, el, el.text);
}

/** Paints the reconstructed design in page coordinates. Every view and export image uses this. */
export function drawDesign(ctx: Context, doc: DesignDocument, options: DrawOptions): void {
  ctx.fillStyle = doc.background;
  ctx.fillRect(0, 0, doc.width, doc.height);
  const { clip } = options;
  const paint = (ids: readonly string[], alpha: number) => {
    for (const id of ids) {
      const el = doc.elements[id];
      if (!el?.visible) continue;
      const opacity = alpha * el.style.opacity;
      const { rect } = el;
      if (!clip || (rect.x < clip.x + clip.w + 60 && rect.y < clip.y + clip.h + 60 && rect.x + rect.w > clip.x - 60 && rect.y + rect.h > clip.y - 60)) {
        ctx.globalAlpha = opacity;
        drawElement(ctx, el, options);
      }
      paint(el.children, opacity);
    }
  };
  paint(doc.rootIds, 1);
  ctx.globalAlpha = 1;
}
