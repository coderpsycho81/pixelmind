import { computeMetrics } from '../analysis/metrics';
import { auditContrast, type TextContrast } from '../domain/contrast';
import type { LayoutMetrics, Page, PaletteColor, Project } from '../domain/types';
import { describeColor, toHsl } from '../vision/color';
import { escapeHtml } from './html';
import { PAGE_HEIGHT, PAGE_WIDTH, PdfDocument, textWidth } from './pdf';
import { locale, tr, trStored } from '../i18n';

export interface DnaFact { title: string; value: string; detail: string }

export interface PageReport {
  page: Page;
  metrics: LayoutMetrics;
  palette: PaletteColor[];
  dna: DnaFact[];
  contrast: TextContrast[];
  cautions: string[];
}

const percent = (v: number) => tr('{0}%', Math.round(v * 100));
const ALIGNED = { left: '{0} of text is left-aligned', center: '{0} of text is centred', right: '{0} of text is right-aligned' };
const strongColours = (n: number) => (n === 1 ? tr('1 strong colour') : tr('{0} strong colours', n));
const textSizes = (n: number) => (n === 1 ? tr('1 text size') : tr('{0} text sizes', n));
const elementCount = (n: number) => (n === 1 ? tr('1 element') : tr('{0} elements', n));
const sentence = (text: string) => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);

function paletteFact(palette: PaletteColor[]): DnaFact {
  const main = palette[0];
  if (!main) return { title: tr('Palette'), value: tr('No colours'), detail: tr('This page has not been analysed.') };
  const strong = palette.filter((c) => { const { s, l } = toHsl(c.hex); return s >= 30 && l > 12 && l < 88 && c.exact; });
  return {
    title: tr('Palette'),
    value: tr('{0} base, {1}', sentence(tr(describeColor(main.hex).replace('-', ' '))), strong.length ? strongColours(strong.length) : tr('no strong colours')),
    detail: tr('{0} covers {1} of the page. {2}', main.hex, percent(main.share), strong.length ? tr('The most used strong colour is {0}, at {1}%.', strong[0]!.hex, (strong[0]!.share * 100).toFixed(1)) : tr('Everything else is neutral or comes from pictures.')),
  };
}

/** Plain-language summary of the measured visual language. Every sentence is backed by a number. */
export function designDna(page: Page, metrics: LayoutMetrics): DnaFact[] {
  const { baseUnit, radii, density, balance, columns, typeSizes, dominantAlignment } = metrics;
  const sizes = typeSizes.map((t) => t.size), common = [...typeSizes].sort((a, b) => b.count - a.count)[0];
  const lean = [Math.abs(balance.x - 0.5) > 0.04 ? (balance.x < 0.5 ? tr('the left') : tr('the right')) : null, Math.abs(balance.y - 0.5) > 0.06 ? (balance.y < 0.5 ? tr('the top') : tr('the bottom')) : null].filter(Boolean);
  const topRadius = radii[0];
  return [
    paletteFact(page.analysis?.palette ?? []),
    baseUnit ? { title: tr('Spacing rhythm'), value: tr('{0}px steps', baseUnit.unit), detail: tr('{0} of {1} measured gaps are within 1px of a multiple of {2}.', percent(baseUnit.fit), baseUnit.samples, baseUnit.unit) }
      : { title: tr('Spacing rhythm'), value: tr('No clear unit'), detail: tr('The measured gaps do not fit one base unit better than chance would.') },
    topRadius ? { title: tr('Corners'), value: radii.length === 1 ? tr('{0}px everywhere', topRadius.value) : tr('Mostly {0}px', topRadius.value), detail: tr('Rounded boxes use {0}. Values are estimated from corner pixels.', radii.map((r) => `${r.value}px`).slice(0, 6).join(', ')) }
      : { title: tr('Corners'), value: tr('Square'), detail: tr('No box on this page has measurable rounding.') },
    { title: tr('Density'), value: density < 0.22 ? tr('Airy') : density < 0.45 ? tr('Balanced') : tr('Dense'), detail: tr('{0} of the page holds visible detail. The rest is flat colour or empty.', percent(density)) },
    { title: tr('Alignment'), value: dominantAlignment ? tr(ALIGNED[dominantAlignment.align], percent(dominantAlignment.share)) : tr('No text found'),
      detail: tr('{0} Visual weight {1}.', columns ? tr('The most repeated row has {0} columns of {1}px with {2}px between them.', columns.count, columns.width, columns.gutter) : tr('No repeating columns were found.'), lean.length ? tr('leans to the {0}', lean.join(' and ')) : tr('sits near the centre')) },
    sizes.length ? { title: tr('Hierarchy'), value: tr('{0}, {1}px to {2}px', textSizes(sizes.length), sizes[sizes.length - 1], sizes[0]), detail: tr('The most common size is {0}px{1}. Sizes are estimates.', common!.size, sizes[0]! > common!.size ? tr(', and the largest is {0} times that', (sizes[0]! / common!.size).toFixed(1)) : '') }
      : { title: tr('Hierarchy'), value: tr('No text found'), detail: tr('Hierarchy is judged from text sizes.') },
  ];
}

export function buildPageReport(page: Page): PageReport | null {
  if (!page.analysis) return null;
  const metrics = computeMetrics(page.design, page.analysis.heat);
  return {
    page, metrics, palette: page.analysis.palette, dna: designDna(page, metrics), contrast: auditContrast(page.design),
    cautions: [
      ...page.analysis.warnings.map(trStored),
      tr('Text sizes, weights and corner radii are measured from pixels and can be off by a step.'),
      tr('The original typeface, wording and responsive behaviour cannot be read from a screenshot.'),
    ],
  };
}

const label = (c: TextContrast) => c.element.text!.content.split('\n')[0]!.slice(0, 48) || trStored(c.element.name);
const verdict = (c: TextContrast) => (c.aaa ? tr('Passes AAA') : c.aa ? tr('Passes AA') : tr('Fails AA'));

export interface ReportImage { data: Uint8Array; width: number; height: number; url: string }

/** Self-contained document: styles and images are embedded, nothing is loaded from elsewhere. */
export function reportToHtml(project: Project, reports: PageReport[], images: Map<string, ReportImage>, date = new Date()): string {
  const pages = reports.map((r) => `
  <section>
    <h2>${escapeHtml(r.page.name)}</h2>
    <p class="meta">${r.page.design.width} × ${r.page.design.height}px, ${elementCount(Object.keys(r.page.design.elements).length)}</p>
    ${images.has(r.page.id) ? `<img src="${images.get(r.page.id)!.url}" alt="${escapeHtml(tr('Screenshot of {0}', r.page.name))}">` : ''}
    <h3>${tr('Design DNA')}</h3>
    <dl>${r.dna.map((f) => `<div><dt>${f.title}</dt><dd><strong>${escapeHtml(f.value)}</strong><br>${escapeHtml(f.detail)}</dd></div>`).join('')}</dl>
    <h3>${tr('Palette')}</h3>
    <ul class="palette">${r.palette.map((c) => `<li><i style="background:${c.hex}"></i><code>${c.hex}</code> ${(c.share * 100).toFixed(1)}%</li>`).join('')}</ul>
    <h3>${tr('Text contrast')}</h3>
    ${r.contrast.length ? `<table><thead><tr><th>${tr('Text')}</th><th>${tr('Colours')}</th><th>${tr('Ratio')}</th><th>${tr('Result')}</th></tr></thead><tbody>${r.contrast.map((c) => `<tr><td>${escapeHtml(label(c))}</td><td><code>${tr('{0} on {1}', c.element.text!.color, c.background)}</code></td><td>${c.ratio.toFixed(2)}:1</td><td class="${c.aa ? 'pass' : 'fail'}">${verdict(c)}</td></tr>`).join('')}</tbody></table>` : `<p>${tr('No text to check.')}</p>`}
    <h3>${tr('Limits of this analysis')}</h3>
    <ul>${r.cautions.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
  </section>`).join('\n');
  return `<!doctype html>
<html lang="${locale()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(tr('{0}: design analysis', project.name))}</title>
<style>
body { max-width: 820px; margin: 0 auto; padding: 48px 24px; font: 15px/1.55 system-ui, sans-serif; color: #1c1c1c; background: #fff; }
h1 { font-size: 32px; line-height: 1.2; margin: 0; } h2 { font-size: 23px; margin: 56px 0 0; } h3 { font-size: 16px; margin: 32px 0 10px; }
.meta { color: #5c5c5c; margin: 4px 0 16px; } img { display: block; max-width: 100%; border: 1px solid #ddd; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px 32px; margin: 0; } dt { color: #5c5c5c; font-size: 13px; } dd { margin: 0; }
.palette { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; } .palette i { display: inline-block; width: 22px; height: 22px; margin-right: 8px; vertical-align: middle; border: 1px solid #ccc; border-radius: 3px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; } th, td { text-align: left; padding: 6px 10px 6px 0; border-bottom: 1px solid #e4e4e4; } .pass { color: #1c6b43; } .fail { color: #b3261e; }
@media print { section { break-before: page; } section:first-of-type { break-before: auto; } }
</style>
</head>
<body>
<h1>${escapeHtml(project.name)}</h1>
<p class="meta">${tr('Design analysis, {0}. Made locally with PIXELMIND.', date.toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric' }))}</p>
${pages}
</body>
</html>
`;
}

export function reportToPdf(project: Project, reports: PageReport[], images: Map<string, ReportImage>, date = new Date()): Uint8Array<ArrayBuffer> {
  const pdf = new PdfDocument(tr('{0}: design analysis', project.name));
  const left = 48, width = PAGE_WIDTH - left * 2, floor = PAGE_HEIGHT - 56, grey = '#666666';
  let y = 72;
  const need = (space: number) => { if (y + space > floor) { pdf.addPage(); y = 64; } };
  const paragraph = (text: string, x: number, w: number, options: { size?: number; bold?: boolean; color?: string } = {}) => {
    const size = options.size ?? 10;
    for (const line of pdf.wrap(text, w, options)) { need(size * 1.45); pdf.text(line, x, y, options); y += size * 1.45; }
  };
  const heading = (text: string) => { need(64); y += 18; pdf.text(text, left, y, { size: 13, bold: true }); y += 18; };

  paragraph(project.name, left, width, { size: 24, bold: true });
  paragraph(`${tr('Design analysis, {0}. Made locally with PIXELMIND.', date.toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric' }))}`, left, width, { color: grey });

  reports.forEach((r, i) => {
    if (i > 0) { pdf.addPage(); y = 72; } else y += 20;
    paragraph(r.page.name, left, width, { size: 18, bold: true });
    paragraph(`${r.page.design.width} x ${r.page.design.height}px, ${elementCount(Object.keys(r.page.design.elements).length)}`, left, width, { color: grey });
    const image = images.get(r.page.id);
    if (image) {
      const scale = Math.min(width / image.width, 380 / image.height), w = image.width * scale, h = image.height * scale;
      y += 4;
      need(h + 8);
      pdf.image(pdf.addImage(image.data, image.width, image.height), left, y, w, h);
      pdf.outline(left, y, w, h, '#cccccc');
      y += h + 8;
    }
    heading(tr('Design DNA'));
    for (const fact of r.dna) {
      const lines = pdf.wrap(fact.detail, width - 120);
      need(18 + lines.length * 14.5);
      pdf.text(fact.title, left, y, { color: grey });
      pdf.text(fact.value, left + 120, y, { bold: true });
      y += 14.5;
      lines.forEach((line) => { pdf.text(line, left + 120, y); y += 14.5; });
      y += 6;
    }
    heading(tr('Palette'));
    r.palette.forEach((c, k) => {
      const column = k % 3;
      if (column === 0) need(28);
      const x = left + column * (width / 3);
      pdf.rect(x, y - 12, 18, 18, c.hex);
      pdf.outline(x, y - 12, 18, 18, '#cccccc');
      pdf.text(c.hex, x + 26, y - 3, { size: 9, bold: true });
      pdf.text(tr('{0}% of page', (c.share * 100).toFixed(1)), x + 26, y + 7, { size: 8, color: grey });
      if (column === 2 || k === r.palette.length - 1) y += 30;
    });
    heading(tr('Text contrast'));
    if (!r.contrast.length) paragraph(tr('No text to check.'), left, width);
    for (const c of r.contrast) {
      need(16);
      let name = label(c);
      while (name.length > 4 && textWidth(name, 9) > 210) name = `${name.slice(0, -4)}...`;
      pdf.text(name, left, y, { size: 9 });
      pdf.text(`${tr('{0} on {1}', c.element.text!.color, c.background)}`, left + 225, y, { size: 9, color: grey });
      pdf.text(`${c.ratio.toFixed(2)}:1`, left + 365, y, { size: 9 });
      pdf.text(verdict(c), left + 425, y, { size: 9, color: c.aa ? '#1c6b43' : '#b3261e' });
      y += 15;
    }
    heading(tr('Limits of this analysis'));
    r.cautions.forEach((c) => { paragraph(c, left, width); y += 3; });
  });
  return pdf.toBytes();
}
