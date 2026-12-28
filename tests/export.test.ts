import { describe, expect, it } from 'vitest';
import { analyzeRaster } from '../src/analysis/pipeline';
import { createPage } from '../src/domain/factory';
import { updateElement } from '../src/domain/tree';
import { deriveTokens, recolor, restyleType } from '../src/domain/tokens';
import type { Page, TokenSet } from '../src/domain/types';
import { exportPage, exportSite, safeFontFamily, tokensToCss, tokensToJson } from '../src/export/html';
import { arrange, type Box } from '../src/export/layout';
import { fixtureProject } from './fixtures';
import { samplePage } from './helpers';

const page = fixtureProject().pages[0]!;
const tokens: TokenSet = {
  colors: [{ id: '1', name: 'Accent', value: '#1f6b4f' }], spacing: [{ id: '2', name: 'space-3', value: 24 }],
  radii: [{ id: '3', name: 'lg', value: 12 }], type: [{ id: '4', name: 'type-1', size: 24, weight: 700, lineHeight: 32, family: 'Inter, sans-serif' }],
};
const box = (x: number, y: number, w: number, h: number) => ({ type: 'element', rect: { x, y, w, h }, el: null!, content: null }) as Box;

/** Checks nesting without a browser: every opened tag is closed in order. */
function balanced(html: string): boolean {
  const open: string[] = [];
  for (const [, close, tag] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/g)) {
    if (['img', 'hr', 'br', 'input', 'meta', 'link'].includes(tag!)) continue;
    if (!close) open.push(tag!);
    else if (open.pop() !== tag) return false;
  }
  return open.length === 0;
}

describe('layout inference', () => {
  it('reads rows before columns', () => {
    const tree = arrange([box(0, 0, 100, 20), box(0, 40, 40, 40), box(60, 40, 40, 40)])!;
    expect(tree.type).toBe('column');
    expect('items' in tree && tree.items.map((i) => i.type)).toEqual(['element', 'row']);
  });
  it('falls back to layers when boxes interlock', () => expect(arrange([box(0, 0, 60, 60), box(30, 30, 60, 60)])!.type).toBe('layer'));
});

describe('html export', () => {
  const { html, css, assets, unreadCount } = exportPage(page, tokens, { unreadText: 'bars' });
  it('writes balanced, semantic markup', () => {
    expect(balanced(html)).toBe(true);
    expect(html).toContain('<article class="card"');
    expect(html).toMatch(/<button class="button" type="button"><span/);
    expect(html).toContain('<h1');
    expect(assets).toHaveLength(1);
  });
  it('uses token variables and breakpoints', () => {
    expect(css).toContain('background: var(--color-accent)');
    expect(css).toContain('border-radius: var(--radius-lg)');
    expect(css).toContain('@media (max-width: 640px)');
  });
  it('marks unread text instead of inventing words', () => {
    expect(unreadCount).toBe(2);
    expect(html).toContain('data-transcribe="title"');
  });
  it('escapes names, wording and fonts', () => {
    const doc = updateElement(page.design, 'title', { name: '"><script>', text: { ...page.design.elements.title!.text!, content: '<b>&', fontFamily: 'x;} body{display:none', provenance: { fontSize: 'edited', fontWeight: 'edited', fontFamily: 'edited' } } });
    const out = exportPage({ ...page, design: doc }, tokens, { unreadText: 'names' });
    expect(out.html).not.toContain('<script>');
    expect(out.html).toContain('&lt;b&gt;&amp;');
    expect(out.css).not.toContain('display:none');
    expect(safeFontFamily('"IBM Plex Sans", sans-serif')).toBe('"IBM Plex Sans", sans-serif');
  });
  it('honours responsive rules', () => {
    const doc = updateElement(page.design, 'card', { responsive: { stackAt: 'never', hideOnTablet: false, hideOnMobile: true } });
    expect(exportPage({ ...page, design: doc }, tokens, { unreadText: 'bars' }).css).toMatch(/640px\) \{[\s\S]*\.card \{\s*display: none/);
  });
  it('hides on tablet without touching phones', () => {
    const doc = updateElement(page.design, 'card', { responsive: { stackAt: 'auto', hideOnTablet: true, hideOnMobile: false } });
    const { css: out } = exportPage({ ...page, design: doc }, tokens, { unreadText: 'bars' });
    expect(out).toMatch(/min-width: 641px\) and \(max-width: 1024px\) \{\s*\.card \{\s*display: none/);
  });
  it('treats typed line breaks as soft wraps', () => {
    const doc = updateElement(page.design, 'title', { text: { ...page.design.elements.title!.text!, content: 'One\ntwo\n\nthree' } });
    expect(exportPage({ ...page, design: doc }, tokens, { unreadText: 'bars' }).html).toContain('One two<br>three');
  });
  it('skips hidden elements', () => {
    const doc = updateElement(page.design, 'photo', { visible: false });
    expect(exportPage({ ...page, design: doc }, tokens, { unreadText: 'bars' }).assets).toHaveLength(0);
  });
});

describe('full analysis to site', () => {
  const { design, analysis } = analyzeRaster(samplePage());
  const analysed: Page = { ...createPage('Home', page.screenshot), design, analysis };
  const derived = deriveTokens([analysed]);
  it('derives named tokens', () => {
    expect(derived.colors.slice(0, 3).map((c) => [c.name, c.value])).toEqual([['background', '#f6f4ef'], ['text', expect.any(String)], ['accent', '#1f6b4f']]);
    expect(new Set(derived.colors.map((c) => c.name)).size).toBe(derived.colors.length);
    expect(derived.type[0]!.size).toBeGreaterThan(40);
  });
  it('exports a three-column grid and shared card class', () => {
    const { files } = exportSite([analysed], derived, { unreadText: 'bars' });
    const html = files.find((f) => f.path === 'index.html')!.content, css = files.find((f) => f.path === 'css/index.css')!.content;
    expect(balanced(html)).toBe(true);
    expect(css).toContain('repeat(3, minmax(0, 1fr))');
    expect(html.match(/<article class="card"/g)).toHaveLength(3);
    expect(html).toContain('<nav');
    expect(files.map((f) => f.path)).toEqual(['index.html', 'css/tokens.css', 'css/base.css', 'css/index.css', 'tokens.json']);
  });
  it('gives several pages distinct files', () => {
    const paths = exportSite([analysed, { ...analysed, name: 'Index' }], derived, { unreadText: 'bars' }).files.map((f) => f.path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe('tokens', () => {
  it('serialises to css and json', () => {
    expect(tokensToCss(tokens)).toContain('--color-accent: #1f6b4f;');
    expect(tokensToCss(tokens)).toContain('--type-1-size: 1.5rem;');
    expect(JSON.parse(tokensToJson(tokens)).spacing['space-3'].$value).toEqual({ value: 24, unit: 'px' });
  });
  it('propagates token edits to matching elements only', () => {
    const recoloured = recolor(page.design, '#1f6b4f', '#0000ff');
    expect(recoloured.elements.button!.style.fill).toBe('#0000ff');
    expect(recoloured.elements.card!.style.fill).toBe('#ffffff');
    const before = { id: 't', name: 't', size: 24, weight: 700, lineHeight: 32, family: 'system-ui, sans-serif' };
    const restyled = restyleType(page.design, before, { ...before, size: 28 });
    expect(restyled.elements.title!.text).toMatchObject({ fontSize: 28, provenance: { fontSize: 'edited' } });
    expect(restyled.elements.label!.text!.fontSize).toBe(16);
  });
});
