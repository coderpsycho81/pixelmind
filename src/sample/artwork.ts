import { iou } from '../domain/rect';
import type { DesignDocument, Rect } from '../domain/types';
import { makeCanvas } from '../render/images';

/**
 * Two pages for a fictional timber workshop, drawn locally. The analysis runs on
 * the resulting pixels exactly as it does on an uploaded screenshot.
 */
export interface SamplePage {
  name: string;
  canvas: HTMLCanvasElement;
  /** Wording as drawn. Stands in for the transcription a person would type. */
  wording: { content: string; rect: Rect }[];
}

const FONT = 'Arial, Helvetica, sans-serif';
const PAPER = '#f5f3ee', INK = '#1c211d', MUTED = '#5f665f', PINE = '#24523f', LINE = '#dcd8cd', CLAY = '#c2643a';
const WIDTH = 1280;

interface TextOptions { size: number; weight?: number; color?: string; line?: number; align?: CanvasTextAlign }

function random(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

class Artist {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly wording: SamplePage['wording'] = [];
  constructor(height: number) {
    [this.canvas, this.ctx] = makeCanvas(WIDTH, height);
    this.box({ x: 0, y: 0, w: WIDTH, h: height }, PAPER);
  }

  box(r: Rect, fill: string, radius = 0, border?: string): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    ctx.fillStyle = border ?? fill;
    ctx.fill();
    if (border) {
      ctx.beginPath();
      ctx.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, Math.max(0, radius - 1));
      ctx.fillStyle = fill;
      ctx.fill();
    }
  }

  text(content: string, x: number, baseline: number, { size, weight = 400, color = INK, line = Math.round(size * 1.5), align = 'left' }: TextOptions): void {
    const { ctx } = this;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    const lines = content.split('\n');
    lines.forEach((l, i) => ctx.fillText(l, x, baseline + i * line));
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
    this.wording.push({ content, rect: { x: align === 'center' ? x - w / 2 : x, y: baseline - size * 0.8, w, h: line * (lines.length - 1) + size } });
  }

  button(label: string, r: Rect, outlined = false): void {
    this.box(r, outlined ? PAPER : PINE, 6, outlined ? PINE : undefined);
    this.text(label, r.x + r.w / 2, r.y + r.h / 2 + 6, { size: 16, weight: 700, color: outlined ? PINE : '#ffffff', align: 'center' });
  }

  /** Procedural landscape: sky, sun and textured ridges. */
  picture(r: Rect, seed: number, tones: [string, string, string, string]): void {
    const { ctx } = this, next = random(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    const sky = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    sky.addColorStop(0, tones[0]);
    sky.addColorStop(1, tones[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = 'rgba(255, 236, 200, 0.85)';
    ctx.beginPath();
    ctx.arc(r.x + r.w * (0.25 + next() * 0.5), r.y + r.h * 0.3, r.h * 0.09, 0, Math.PI * 2);
    ctx.fill();
    for (let layer = 0; layer < 4; layer++) {
      const base = r.y + r.h * (0.45 + layer * 0.14), a = next() * 6, b = next() * 6;
      ctx.fillStyle = tones[2 + (layer % 2)]!;
      ctx.globalAlpha = 0.55 + layer * 0.13;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y + r.h);
      for (let x = 0; x <= r.w; x += 4) ctx.lineTo(r.x + x, base + Math.sin(x / 70 + a) * r.h * 0.07 + Math.sin(x / 23 + b) * r.h * 0.025);
      ctx.lineTo(r.x + r.w, r.y + r.h);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const pixels = ctx.getImageData(r.x, r.y, r.w, r.h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = (next() - 0.5) * 26;
      for (let c = 0; c < 3; c++) pixels.data[i + c]! += grain;
    }
    ctx.restore();
    ctx.putImageData(pixels, r.x, r.y);
  }

  header(current: string): void {
    this.box({ x: 0, y: 0, w: WIDTH, h: 72 }, '#ffffff');
    this.box({ x: 0, y: 72, w: WIDTH, h: 1 }, LINE);
    this.text('Harrow & Pine', 96, 43, { size: 22, weight: 700, color: PINE });
    [['Furniture', 720], ['Workshops', 824], ['Journal', 938], ['Contact', 1026]].forEach(([label, x]) =>
      this.text(label as string, x as number, 42, { size: 16, color: label === current ? PINE : INK }));
    this.button('Visit', { x: 1112, y: 16, w: 72, h: 40 });
  }

  footer(y: number): void {
    this.box({ x: 96, y, w: 1088, h: 1 }, LINE);
    this.text('Harrow & Pine, 14 Mill Lane', 96, y + 46, { size: 14, color: MUTED });
    this.text('Open Tuesday to Saturday', 1012, y + 46, { size: 14, color: MUTED });
  }

  finish(name: string): SamplePage {
    return { name, canvas: this.canvas, wording: this.wording };
  }
}

function home(): SamplePage {
  const a = new Artist(1480);
  a.header('Furniture');
  a.text('Furniture built\nfrom local timber', 96, 208, { size: 56, weight: 700, line: 64 });
  a.text('We season, cut and join every piece in our own\nworkshop, using oak and ash felled within thirty\nmiles of the bench it is made on.', 96, 328, { size: 18, color: MUTED, line: 28 });
  a.button('See the collection', { x: 96, y: 424, w: 192, h: 52 });
  a.button('Book a visit', { x: 304, y: 424, w: 144, h: 52 }, true);
  a.picture({ x: 672, y: 136, w: 512, h: 384 }, 11, ['#9fc0c4', '#f0d9b5', '#3f6f5b', '#1f4435']);

  a.text('Made this season', 96, 640, { size: 32, weight: 700 });
  const cards: [string, string, [string, string, string, string]][] = [
    ['Long table', 'Seats ten, with a top cut\nfrom a single ash tree.', ['#e9cfa9', '#f6e7cc', '#a8693f', '#6d3f25']],
    ['Reading chair', 'Steam-bent oak arms and\na woven paper cord seat.', ['#b9c9d6', '#e6ebee', '#5a7486', '#2f4756']],
    ['Hall bench', 'A narrow seat with room\nfor boots underneath.', ['#d8d3b4', '#f1eeda', '#7d8a4c', '#465226']],
  ];
  cards.forEach(([title, body, tones], i) => {
    const x = 96 + i * 368;
    a.box({ x, y: 680, w: 352, h: 392 }, '#ffffff', 0);
    a.picture({ x, y: 680, w: 352, h: 224 }, 20 + i, tones);
    a.text(title, x + 24, 948, { size: 22, weight: 700 });
    a.text(body, x + 24, 984, { size: 16, color: MUTED, line: 24 });
  });

  a.box({ x: 0, y: 1144, w: WIDTH, h: 208 }, PINE);
  a.text('Commission a piece', 96, 1228, { size: 36, weight: 700, color: '#ffffff' });
  a.text('Send us a sketch and we will reply with timber options and a price.', 96, 1272, { size: 18, color: '#d5e3da' });
  a.box({ x: 1000, y: 1222, w: 184, h: 52 }, '#ffffff', 6);
  a.text('Start a request', 1092, 1254, { size: 16, weight: 700, color: PINE, align: 'center' });
  a.footer(1400);
  return a.finish('Home');
}

function workshops(): SamplePage {
  const a = new Artist(1100);
  a.header('Workshops');
  a.text('Weekend workshops', 96, 184, { size: 48, weight: 700 });
  a.text('Small groups, sharp tools and something finished to take home on Sunday.', 96, 232, { size: 18, color: MUTED });
  const courses: [string, string, string][] = [
    ['Spoon carving', 'Green birch, an axe and two\nknives. No experience needed.', '£95'],
    ['Three-legged stool', 'Turn the legs, shape the seat\nand cut wedged joints.', '£240'],
    ['Dovetail box', 'Learn to mark, saw and pare\na joint that needs no glue.', '£220'],
  ];
  courses.forEach(([title, body, price], i) => {
    const x = 96 + i * 368;
    a.box({ x, y: 296, w: 352, h: 312 }, '#ffffff', 12, LINE);
    a.box({ x: x + 24, y: 320, w: 304, h: 4 }, i === 1 ? CLAY : PINE);
    a.text(title, x + 24, 372, { size: 22, weight: 700 });
    a.text(body, x + 24, 408, { size: 16, color: MUTED, line: 24 });
    a.text(price, x + 24, 500, { size: 32, weight: 700, color: i === 1 ? CLAY : PINE });
    a.button('Reserve a place', { x: x + 24, y: 536, w: 304, h: 48 });
  });
  a.box({ x: 96, y: 688, w: 1088, h: 224 }, '#e6ece3', 12);
  a.text('Hear about new dates first', 136, 768, { size: 28, weight: 700 });
  a.text('One letter a month, with course dates and offcuts for sale.', 136, 808, { size: 16, color: MUTED });
  a.box({ x: 720, y: 772, w: 280, h: 48 }, '#ffffff', 6, LINE);
  a.text('Email address', 736, 802, { size: 16, color: MUTED });
  a.button('Subscribe', { x: 1016, y: 772, w: 128, h: 48 });
  a.footer(992);
  return a.finish('Workshops');
}

export const drawSamplePages = (): SamplePage[] => [home(), workshops()];

/** Copies known wording onto the detected text blocks it was drawn at. */
export function applyWording(doc: DesignDocument, wording: SamplePage['wording']): DesignDocument {
  const elements = { ...doc.elements };
  for (const { content, rect } of wording) {
    const match = Object.values(elements).filter((el) => el.text && !el.text.content)
      .map((el) => ({ el, score: iou(el.rect, rect) })).sort((x, y) => y.score - x.score)[0];
    if (match && match.score > 0.3) elements[match.el.id] = { ...match.el, text: { ...match.el.text!, content } };
  }
  return { ...doc, elements };
}
