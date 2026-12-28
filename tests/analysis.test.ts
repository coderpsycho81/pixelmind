import { beforeAll, describe, expect, it } from 'vitest';
import { findBaseUnit, siblingGaps } from '../src/analysis/metrics';
import { analyzeRaster, type AnalysisOutput } from '../src/analysis/pipeline';
import type { DesignElement, ElementKind } from '../src/domain/types';
import { createRaster, fillRect } from '../src/vision/raster';
import { GREEN, INK, PAPER, WHITE, fakeText, roundedRect, samplePage } from './helpers';

describe('page analysis', () => {
  let output: AnalysisOutput;
  let all: DesignElement[];
  const kind = (k: ElementKind) => all.filter((el) => el.kind === k);
  beforeAll(() => {
    output = analyzeRaster(samplePage());
    all = Object.values(output.design.elements);
  });

  it('finds the page background', () => expect(output.design.background).toBe('#f6f4ef'));

  it('finds three outlined cards at their exact boxes', () => {
    const cards = kind('card').sort((a, b) => a.rect.x - b.rect.x);
    expect(cards.map((c) => c.rect)).toEqual([80, 440, 800].map((x) => ({ x, y: 460, w: 336, h: 260 })));
    for (const card of cards) {
      expect(card.style.fill).toBe('#ffffff');
      expect(card.style.borderWidth).toBe(1);
      expect(card.style.borderColor).toBe('#d9d4c8');
      expect(Math.abs(card.style.radius - 12)).toBeLessThanOrEqual(1.5);
      expect(card.children).toHaveLength(2);
    }
  });

  it('finds the button, its colour and its label', () => {
    const [button, ...rest] = kind('button');
    expect(rest).toHaveLength(0);
    expect(button!.rect).toEqual({ x: 80, y: 330, w: 180, h: 48 });
    expect(button!.style.fill).toBe('#1f6b4f');
    expect(Math.abs(button!.style.radius - 8)).toBeLessThanOrEqual(1);
    const label = output.design.elements[button!.children[0]!]!;
    expect(label.text!.color).toBe('#ffffff');
    expect(label.text!.align).toBe('center');
  });

  it('estimates text size, line height and role', () => {
    const heading = kind('text').find((el) => el.text!.fontSize > 40)!;
    expect(Math.abs(heading.text!.fontSize - 48)).toBeLessThanOrEqual(3);
    expect(heading.text!.role).toBe('heading');
    const paragraph = kind('text').find((el) => el.text!.lines.length === 3)!;
    expect(Math.abs(paragraph.text!.fontSize - 16)).toBeLessThanOrEqual(2);
    expect(paragraph.text!.lineHeight).toBe(26);
    expect(paragraph.text!.color).toBe('#5a5e64');
  });

  it('never invents wording or a typeface', () => {
    for (const el of kind('text')) {
      expect(el.text!.content).toBe('');
      expect(el.text!.provenance.fontFamily).toBe('unknown');
    }
  });

  it('infers the header and its navigation', () => {
    expect(kind('header')).toHaveLength(1);
    const [nav] = kind('navigation');
    expect(nav!.children).toHaveLength(3);
    expect(output.design.elements[nav!.parentId!]!.kind).toBe('header');
  });

  it('measures the grid', () => {
    expect(output.analysis.metrics.columns).toMatchObject({ count: 3, width: 336, gutter: 24 });
    expect(output.analysis.metrics.contentLeft).toBe(80);
    expect(kind('divider')).toHaveLength(1);
  });

  it('keeps the element tree consistent', () => {
    const { design } = output;
    const seen = new Set<string>();
    const visit = (ids: string[], parent: string | null) => ids.forEach((id) => {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
      expect(design.elements[id]!.parentId).toBe(parent);
      visit(design.elements[id]!.children, id);
    });
    visit(design.rootIds, null);
    expect(seen.size).toBe(all.length);
    for (const el of all) {
      expect(el.evidence.confidence).toBeGreaterThan(0);
      expect(el.evidence.confidence).toBeLessThan(1);
    }
  });
});

describe('special surfaces', () => {
  it('measures a linear gradient', () => {
    const raster = createRaster(400, 300, WHITE);
    for (let x = 50; x < 350; x++) fillRect(raster, { x, y: 60, w: 1, h: 160 }, [Math.round(20 + (x - 50) * 0.5), 80, 160]);
    const box = Object.values(analyzeRaster(raster).design.elements).find((el) => el.style.gradient)!;
    expect(box.rect).toEqual({ x: 50, y: 60, w: 300, h: 160 });
    expect(box.style.gradient!.angle).toBe(90);
    expect(box.style.gradient!.stops[0]!.color).toMatch(/^#1[3-5]50a0$/);
  });

  it('treats a pill as fully rounded', () => {
    const raster = createRaster(400, 200, WHITE);
    roundedRect(raster, { x: 100, y: 60, w: 160, h: 40 }, 20, GREEN);
    fakeText(raster, 146, 85, 15, 8, WHITE, 1);
    const button = Object.values(analyzeRaster(raster).design.elements).find((el) => el.kind === 'button')!;
    expect(button.style.radius).toBeGreaterThanOrEqual(18);
  });

  it('recognises noisy picture areas as images', () => {
    const raster = createRaster(500, 400, PAPER);
    for (let y = 80; y < 280; y++) for (let x = 100; x < 400; x++) fillRect(raster, { x, y, w: 1, h: 1 }, [(x * 37 + y * 11) % 200, (x * 5 + y * 71) % 220, (x * y) % 240]);
    const images = Object.values(analyzeRaster(raster).design.elements).filter((el) => el.kind === 'image');
    expect(images).toHaveLength(1);
    expect(images[0]!.rect.w).toBeGreaterThan(290);
  });

  it('reports an empty result honestly', () => {
    const { design, analysis } = analyzeRaster(createRaster(200, 200, WHITE));
    expect(design.rootIds).toEqual([]);
    expect(analysis.warnings.join(' ')).toContain('No clear regions');
    expect(analysis.metrics.baseUnit).toBeNull();
  });

  it('separates two adjacent paragraphs of different size', () => {
    const raster = createRaster(600, 300, WHITE);
    fakeText(raster, 40, 80, 32, 10, INK, 4);
    fakeText(raster, 40, 116, 16, 30, INK, 1);
    expect(Object.values(analyzeRaster(raster).design.elements).filter((el) => el.kind === 'text')).toHaveLength(2);
  });
});

describe('spacing statistics', () => {
  it('finds an 8px rhythm', () => expect(findBaseUnit([8, 16, 24, 32, 24, 16, 48, 40, 24])?.unit).toBe(8));
  it('refuses to report a rhythm for arbitrary gaps', () => {
    expect(findBaseUnit([7, 13, 18, 29, 37, 11, 23, 45, 51, 3])).toBeNull();
    expect(findBaseUnit([8, 16, 24])).toBeNull();
  });
  it('measures nearest-neighbour gaps', () => {
    expect(siblingGaps([{ x: 0, y: 0, w: 10, h: 10 }, { x: 30, y: 0, w: 10, h: 10 }, { x: 0, y: 25, w: 10, h: 10 }]))
      .toEqual([{ value: 20, axis: 'x' }, { value: 15, axis: 'y' }]);
  });
});
