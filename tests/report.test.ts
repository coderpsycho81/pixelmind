import { describe, expect, it } from 'vitest';
import { analyzeRaster } from '../src/analysis/pipeline';
import { parseRoute } from '../src/app/router';
import { auditContrast, textContrast } from '../src/domain/contrast';
import { createPage, createProject } from '../src/domain/factory';
import { checkDimensions, openImageFile, sniffImage } from '../src/domain/imageFile';
import { updateElement } from '../src/domain/tree';
import { PdfDocument, textWidth, toLatin } from '../src/export/pdf';
import { buildPageReport, reportToHtml, reportToPdf } from '../src/export/report';
import { wrapText } from '../src/render/draw';
import { compareRasters } from '../src/render/difference';
import { createRaster, fillRect } from '../src/vision/raster';
import { pickRegion } from '../src/vision/pick';
import { commonSize } from '../src/vision/text';
import { fixtureProject } from './fixtures';
import { samplePage } from './helpers';

const decode = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');

describe('report', () => {
  const page = { ...createPage('Home <1>', fixtureProject().pages[0]!.screenshot), ...analyzeRaster(samplePage()) };
  const report = buildPageReport(page)!;
  const project = { ...createProject('A & B'), pages: [page] };
  it('backs every statement with a measured number', () => {
    expect(report.dna.map((f) => f.title)).toEqual(['Palette', 'Spacing rhythm', 'Corners', 'Density', 'Alignment', 'Hierarchy']);
    expect(report.dna.find((f) => f.title === 'Alignment')!.detail).toContain('3 columns of 336px with 24px');
    expect(report.cautions.join(' ')).toContain('cannot be read from a screenshot');
  });
  it('is skipped for pages without analysis', () => expect(buildPageReport({ ...page, analysis: null })).toBeNull());
  it('writes escaped html with no outside references', () => {
    const html = reportToHtml(project, [report], new Map());
    expect(html).toContain('Home &lt;1&gt;');
    expect(html).not.toMatch(/(?:src|href)="http|url\(|@import/);
  });
  it('writes a well-formed pdf', () => {
    const text = decode(reportToPdf(project, [report], new Map()));
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    offsets.forEach((offset, i) => expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
});

describe('pdf text', () => {
  it('escapes delimiters and keeps text encodable', () => {
    const pdf = new PdfDocument('x');
    pdf.text('a (b) \\ c', 10, 10);
    expect(decode(pdf.toBytes())).toContain('(a \\(b\\) \\\\ c) Tj');
    expect(toLatin('ł é 漢')).toBe('l é ?');
    // Turkish letters take fixed codes.
    expect(toLatin('ĞİŞğış')).toBe('\xd0\xdd\xde\xf0\xfd\xfe');
    pdf.text('Beğeni', 10, 30);
    // The plain letter is shown, its mark drawn, and the real wording kept for search.
    expect(decode(pdf.toBytes())).toMatch(/ActualText <FEFF004200650\w+> >> BDC[\s\S]*\(Begeni\) Tj ET[\s\S]* c S\nEMC/);
    expect(textWidth('ğüşİ', 10)).toBeCloseTo(textWidth('gusI', 10));
  });
  it('wraps to the given width', () => {
    const lines = new PdfDocument('x').wrap('one two three four five six', 60);
    expect(lines.length).toBeGreaterThan(1);
    lines.forEach((l) => expect(textWidth(l, 10)).toBeLessThanOrEqual(60));
  });
});

describe('contrast in context', () => {
  const doc = fixtureProject().pages[0]!.design;
  it('uses the nearest filled box', () => {
    expect(textContrast(doc, 'label')).toMatchObject({ background: '#1f6b4f', behind: 'button' });
    expect(textContrast(doc, 'title')).toMatchObject({ background: '#ffffff', aaa: true });
    expect(auditContrast(doc)).toHaveLength(2);
  });
  it('judges gradients at the worst stop', () => {
    const next = updateElement(doc, 'button', { style: { ...doc.elements.button!.style, gradient: { angle: 90, stops: [{ color: '#1f6b4f', at: 0 }, { color: '#dddddd', at: 1 }] } } });
    expect(textContrast(next, 'label')).toMatchObject({ basis: 'gradient', background: '#dddddd', aa: false });
  });
});

describe('image files', () => {
  it('recognises formats by content', () => {
    expect(sniffImage(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImage(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImage(new TextEncoder().encode('RIFF0000WEBPVP8 '))).toBe('image/webp');
    expect(sniffImage(new TextEncoder().encode('GIF89a'))).toBeNull();
  });
  it('explains unusable dimensions', () => {
    expect(checkDimensions(1440, 9000)).toBeNull();
    expect(checkDimensions(20, 900)).toContain('at least');
    expect(checkDimensions(1000, 20000)).toContain('longest side');
    expect(checkDimensions(12000, 12000)).toContain('megapixels');
  });
  it('rejects empty and unsupported files', async () => {
    await expect(openImageFile(new Blob([]))).rejects.toThrow('empty');
    await expect(openImageFile(new Blob(['hello there']))).rejects.toThrow('not a PNG');
  });
});

describe('smaller algorithms', () => {
  it('picks a region by flood fill', () => {
    const raster = createRaster(100, 80);
    fillRect(raster, { x: 20, y: 10, w: 40, h: 30 }, [30, 120, 200]);
    expect(pickRegion(raster, 25, 15)).toMatchObject({ rect: { x: 20, y: 10, w: 40, h: 30 }, fill: '#1e78c8', solidity: 1 });
    expect(pickRegion(raster, 500, 5)).toBeNull();
  });
  it('prefers common sizes only in near ties', () => expect([13.3, 14.7, 16.1, 22.3, 27.2, 40.6].map(commonSize)).toEqual([14, 15, 16, 22, 28, 41]));
  it('wraps text at word boundaries', () => expect(wrapText('aa bb cc\ndd', 5, (t) => t.length)).toEqual(['aa bb', 'cc', 'dd']));
  it('measures visible difference', () => {
    const a = createRaster(10, 10), b = createRaster(10, 10);
    fillRect(b, { x: 0, y: 0, w: 5, h: 10 }, [0, 0, 0]);
    expect(compareRasters(a.data, a.data)).toEqual({ mean: 0, changed: 0 });
    expect(compareRasters(a.data, b.data)).toEqual({ mean: 0.5, changed: 0.5 });
  });
  it('parses routes', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/project/abc')).toEqual({ name: 'project', id: 'abc', view: 'canvas' });
    expect(parseRoute('#/project/abc/nope')).toEqual({ name: 'missing' });
  });
});
