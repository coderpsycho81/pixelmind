import { bottom, right } from '../domain/rect';
import { slug } from '../domain/tokens';
import { ancestors } from '../domain/tree';
import type { DesignElement, ElementStyle, Gradient, Page, Rect, TokenSet } from '../domain/types';
import { arrange, pageSections, type Box } from './layout';

export const TABLET_MAX = 1024;
export const MOBILE_MAX = 640;

export interface ExportOptions {
  /** What to output for text nobody has transcribed yet. */
  unreadText: 'bars' | 'names';
}

export interface ExportAsset { path: string; elementId: string }
export interface PageExport { html: string; css: string; assets: ExportAsset[]; unreadCount: number }

type Declarations = Record<string, string>;
/** `tablet` also covers phones, as max-width queries do; `tabletOnly` does not. */
interface Rule { base: Declarations; tablet?: Declarations; tabletOnly?: Declarations; mobile?: Declarations }

export const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Font names are free text, so anything that could end a declaration is removed. */
export const safeFontFamily = (family: string): string => family.replace(/[^\p{L}\p{N}\s,'"_-]/gu, '').trim() || 'sans-serif';

const px = (value: number) => (Math.round(value) === 0 ? '0' : `${Math.round(value * 100) / 100}px`);

export const gradientCss = (g: Gradient) => `linear-gradient(${g.angle}deg, ${g.stops.map((s) => `${s.color} ${Math.round(s.at * 100)}%`).join(', ')})`;

const alphaHex = (hex: string, alpha: number) => `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;

/** Resolves raw values to token variables when they match exactly. */
class TokenLookup {
  private readonly colors: Map<string, string>;
  private readonly spacing: Map<number, string>;
  private readonly radii: Map<number, string>;
  constructor(tokens: TokenSet) {
    this.colors = new Map([...tokens.colors].reverse().map((t) => [t.value, `var(--color-${slug(t.name)})`]));
    this.spacing = new Map([...tokens.spacing].reverse().map((t) => [t.value, `var(--${slug(t.name)})`]));
    this.radii = new Map([...tokens.radii].reverse().map((t) => [t.value, `var(--radius-${slug(t.name)})`]));
  }
  color(hex: string) { return this.colors.get(hex) ?? hex; }
  space(value: number) { return this.spacing.get(Math.round(value)) ?? px(value); }
  radius(value: number) { return this.radii.get(value) ?? px(value); }
}

export function tokensToCss(tokens: TokenSet): string {
  const lines = [
    ...tokens.colors.map((t) => `--color-${slug(t.name)}: ${t.value};`),
    ...tokens.spacing.map((t) => `--${slug(t.name)}: ${px(t.value)};`),
    ...tokens.radii.map((t) => `--radius-${slug(t.name)}: ${px(t.value)};`),
    ...tokens.type.flatMap((t) => [
      `--${slug(t.name)}-size: ${t.size / 16}rem;`, `--${slug(t.name)}-weight: ${t.weight};`,
      `--${slug(t.name)}-line: ${Math.round((t.lineHeight / t.size) * 100) / 100};`, `--${slug(t.name)}-family: ${safeFontFamily(t.family)};`,
    ]),
  ];
  return `:root {\n${lines.map((l) => `  ${l}`).join('\n')}\n}\n`;
}

/** Design token file in the W3C community group format. */
export function tokensToJson(tokens: TokenSet): string {
  const group = <T extends { name: string }>(items: T[], value: (item: T) => unknown) => Object.fromEntries(items.map((t) => [slug(t.name), value(t)]));
  const dimension = (value: number) => ({ $type: 'dimension', $value: { value, unit: 'px' } });
  return JSON.stringify({
    color: group(tokens.colors, (t) => ({ $type: 'color', $value: t.value })),
    spacing: group(tokens.spacing, (t) => dimension(t.value)),
    radius: group(tokens.radii, (t) => dimension(t.value)),
    typography: group(tokens.type, (t) => ({
      $type: 'typography',
      $value: { fontFamily: t.family, fontSize: { value: t.size, unit: 'px' }, fontWeight: t.weight, lineHeight: Math.round((t.lineHeight / t.size) * 1000) / 1000 },
    })),
  }, null, 2);
}

/** Shares one class between all elements with identical rules. */
class StyleSheet {
  private readonly names = new Map<string, string>();
  private readonly counts = new Map<string, number>();
  private readonly rules: { name: string; rule: Rule }[] = [];

  add(base: string, rule: Rule): string {
    const key = `${base}|${JSON.stringify(rule)}`;
    const known = this.names.get(key);
    if (known) return known;
    const n = (this.counts.get(base) ?? 0) + 1;
    this.counts.set(base, n);
    const name = n === 1 ? base : `${base}-${n}`;
    this.names.set(key, name);
    this.rules.push({ name, rule });
    return name;
  }

  toCss(): string {
    const block = (name: string, d: Declarations, indent = '') =>
      `${indent}.${name} {\n${Object.entries(d).map(([k, v]) => `${indent}  ${k}: ${v};`).join('\n')}\n${indent}}`;
    const filled = (d?: Declarations): d is Declarations => Boolean(d && Object.keys(d).length);
    const media = (size: 'tablet' | 'tabletOnly' | 'mobile', query: string) => {
      const blocks = this.rules.flatMap(({ name, rule }) => (filled(rule[size]) ? [block(name, rule[size], '  ')] : []));
      return blocks.length ? [`@media ${query} {\n${blocks.join('\n\n')}\n}`] : [];
    };
    return [
      ...this.rules.flatMap(({ name, rule }) => (filled(rule.base) ? [block(name, rule.base)] : [])),
      ...media('tablet', `(max-width: ${TABLET_MAX}px)`), ...media('tabletOnly', `(min-width: ${MOBILE_MAX + 1}px) and (max-width: ${TABLET_MAX}px)`), ...media('mobile', `(max-width: ${MOBILE_MAX}px)`),
    ].join('\n\n');
  }
}

export const BASE_CSS = `*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, p, ul, figure {
  margin: 0;
  padding: 0;
}

ul {
  list-style: none;
}

img {
  display: block;
  max-width: 100%;
}

a {
  color: inherit;
  text-decoration: none;
}

button, input {
  font: inherit;
  color: inherit;
}

button {
  cursor: pointer;
}

:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

.unread {
  display: block;
  width: var(--w, 100%);
  height: 0.62em;
  margin-block: calc((1lh - 0.62em) / 2);
  border-radius: 2px;
  background: currentColor;
  opacity: 0.35;
}
`;

const near = (a: number, b: number, slack = 3) => Math.abs(a - b) <= slack;
const isBlock = (box: Box): boolean => box.type !== 'element'
  ? box.type === 'layer' || box.items.some(isBlock) || box.rect.w > 220
  : ['card', 'container', 'image', 'input'].includes(box.el.kind) || (box.el.kind === 'text' && box.el.text!.lines.length > 1);

class PageWriter {
  readonly sheet = new StyleSheet();
  readonly assets: ExportAsset[] = [];
  unreadCount = 0;
  private readonly lookup: TokenLookup;
  private readonly headings: number[];
  private lastLevel = 0;
  private inHeader = false;
  private readonly content: Rect;

  constructor(private readonly page: Page, tokens: TokenSet, private readonly options: ExportOptions) {
    this.lookup = new TokenLookup(tokens);
    const { design } = page;
    this.headings = [...new Set(Object.values(design.elements).flatMap((el) => (el.visible && el.text?.role === 'heading' && !ancestors(design, el.id).some((id) => design.elements[id]!.kind === 'header') ? [el.text.fontSize] : [])))].sort((a, b) => b - a);
    const inner = Object.values(design.elements).filter((el) => el.visible && el.rect.w < design.width * 0.92);
    const left = inner.length ? Math.max(0, Math.min(...inner.map((el) => el.rect.x))) : 0;
    const end = inner.length ? Math.min(design.width, Math.max(...inner.map((el) => right(el.rect)))) : design.width;
    this.content = { x: left, y: 0, w: Math.max(1, end - left), h: design.height };
  }

  write(): string {
    const { design } = this.page;
    let cursor = 0;
    const sections = pageSections(design);
    const parts = sections.map((section, index) => {
      const tail = index === sections.length - 1 ? design.height - bottom(section.rect) : 0;
      const gap = Math.max(0, section.rect.y - cursor);
      cursor = bottom(section.rect);
      if (section.bleed) return this.element(section.bleed as Extract<Box, { type: 'element' }>, { 'margin-top': this.lookup.space(gap) }, true, 1);
      const box = arrange(section.boxes)!;
      const name = this.sheet.add('section', {
        base: { display: 'flex', 'flex-direction': 'column', 'padding-top': this.lookup.space(gap), ...(tail > 0 ? { 'padding-bottom': this.lookup.space(tail) } : {}), 'padding-inline': this.gutter(this.content.w) },
      });
      return `  <section class="${name}">\n${this.box(box, this.content, 2, null)}\n  </section>`;
    });
    const header = parts[0]?.startsWith('  <header') ? `${parts.shift()}\n` : '';
    return `${header}  <main>\n${parts.map((p) => p.replace(/^/gm, '  ')).join('\n')}\n  </main>`;
  }

  /** Centres content of a known width and keeps a minimum margin on small screens. */
  private gutter(width: number): string {
    return `max(${this.lookup.space(Math.min(24, Math.max(16, this.content.x)))}, calc((100% - ${px(width)}) / 2))`;
  }

  private box(box: Box, parent: Rect, depth: number, owner: DesignElement | null, extra: Declarations = {}): string {
    if (box.type === 'element') return this.element(box, extra, false, depth);
    if (box.type === 'layer') return this.layer(box, depth, extra);
    return box.type === 'row' ? this.row(box, parent, depth, owner, extra) : this.column(box, depth, owner, extra);
  }

  /** Horizontal placement of an item inside a column. */
  private place(item: Rect, column: Rect, box: Box): Declarations {
    if (item.w >= column.w * 0.97) return {};
    const left = item.x - column.x, end = right(column) - right(item);
    const block = isBlock(box) || box.type !== 'element';
    const width: Declarations = block ? { width: '100%', 'max-width': px(box.type === 'element' && box.el.kind === 'text' ? item.w * 1.1 : item.w) } : {};
    if (near(left, end, 4) && left > 4) return { 'align-self': 'center', ...width };
    if (end < 4 && left > column.w * 0.4) return { 'align-self': 'flex-end', ...width };
    return { ...(block ? {} : { 'align-self': 'flex-start' }), ...(left > 3 ? { 'margin-left': `min(${px(left)}, ${Math.round((left / column.w) * 1000) / 10}%)` } : {}), ...width };
  }

  private stack(items: Box[], column: Rect, depth: number, owner: DesignElement | null): { css: Declarations; html: string } {
    const gaps = items.slice(1).map((item, i) => Math.max(0, item.rect.y - bottom(items[i]!.rect)));
    const even = gaps.length > 0 && gaps.every((g) => near(g, gaps[0]!, 1));
    const html = items.map((item, i) => this.box(item, column, depth, owner, {
      ...this.place(item.rect, column, item), ...(i > 0 && !even && gaps[i - 1]! > 0 ? { 'margin-top': this.lookup.space(gaps[i - 1]!) } : {}),
    })).join('\n');
    return { css: { display: 'flex', 'flex-direction': 'column', ...(even && gaps[0]! > 0 ? { gap: this.lookup.space(gaps[0]!) } : {}) }, html };
  }

  private column(box: Extract<Box, { items: Box[] }>, depth: number, owner: DesignElement | null, extra: Declarations): string {
    const { css, html } = this.stack(box.items, box.rect, depth + 1, owner);
    const pad = '  '.repeat(depth);
    return `${pad}<div class="${this.sheet.add('stack', { base: { ...css, 'min-width': '0', ...extra } })}">\n${html}\n${pad}</div>`;
  }

  /** Works out how a row distributes its items and how it collapses on small screens. */
  private rowRule(items: Box[], row: Rect, available: number, owner: DesignElement | null): { rule: Rule; items: Declarations[] } {
    const gaps = items.slice(1).map((item, i) => Math.max(0, item.rect.x - right(items[i]!.rect)));
    const smallest = gaps.length ? Math.min(...gaps) : 0;
    const stackAt = owner?.responsive.stackAt ?? 'auto';
    const blocks = items.every(isBlock);
    // Gaps between columns are too wide once those columns become rows.
    const tight = (limit: number): Declarations => ((gaps[0] ?? 0) > limit ? { gap: this.lookup.space(limit) } : {});
    const stacked: Declarations = { 'grid-template-columns': 'minmax(0, 1fr)', ...tight(32) };
    const equal = blocks && items.every((i) => near(i.rect.w, items[0]!.rect.w, Math.max(3, items[0]!.rect.w * 0.03)));
    const middle = items.every((i) => near(i.rect.y + i.rect.h / 2, row.y + row.h / 2, 4));
    const align = middle ? 'center' : 'start';
    const offsets = items.map((i): Declarations => (!middle && i.rect.y - row.y > 3 ? { 'margin-top': this.lookup.space(i.rect.y - row.y) } : {}));

    if (equal || blocks) {
      // Substitute fonts can run wider, so a text column beside a picture borrows from the gap.
      const borrow = !equal && items.length === 2 ? Math.round(Math.min(gaps[0]! * 0.4, items[0]!.rect.w * 0.12)) : 0;
      const template = equal ? `repeat(${items.length}, minmax(0, 1fr))` : items.map((i, k) => `minmax(0, ${Math.round(i.rect.w) + (k === 0 ? borrow : 0)}fr)`).join(' ');
      const rule: Rule = { base: { display: 'grid', 'grid-template-columns': template, gap: this.lookup.space((gaps[0] ?? 0) - borrow), 'align-items': equal && !middle ? 'start' : align } };
      if (equal && items.every((i) => near(i.rect.h, items[0]!.rect.h))) rule.base['align-items'] = 'stretch';
      if (stackAt === 'tablet') rule.tablet = stacked;
      else if (stackAt === 'auto' && equal && items.length > 2) rule.tablet = { 'grid-template-columns': 'repeat(2, minmax(0, 1fr))' };
      else if ((gaps[0] ?? 0) - borrow > 48) rule.tablet = tight(48);
      if (stackAt === 'auto' || stackAt === 'mobile') rule.mobile = stacked;
      return { rule, items: offsets };
    }
    const spread = Math.max(...gaps) > 72 && row.w > available * 0.85;
    const rule: Rule = {
      base: { display: 'flex', 'align-items': middle ? 'center' : 'flex-start', gap: this.lookup.space(spread ? Math.min(smallest, 24) : smallest || 8), ...(spread ? { 'justify-content': 'space-between' } : {}) },
    };
    const even = gaps.every((g) => near(g, smallest, 2));
    const placed = items.map((item, i): Declarations => ({
      ...offsets[i],
      ...(isBlock(item) ? { flex: `1 1 ${px(item.rect.w)}`, 'min-width': '0' } : { 'flex-shrink': '0', 'max-width': '100%' }),
      ...(!spread && !even && i > 0 && gaps[i - 1]! - smallest > 2 ? { 'margin-left': px(gaps[i - 1]! - smallest) } : {}),
    }));
    const column: Declarations = { 'flex-direction': 'column', 'align-items': 'flex-start' };
    if (stackAt === 'tablet') rule.tablet = column;
    if (stackAt === 'mobile') rule.mobile = column;
    if (stackAt === 'auto') rule.mobile = { 'flex-wrap': 'wrap' };
    return { rule, items: placed };
  }

  private row(box: Extract<Box, { items: Box[] }>, parent: Rect, depth: number, owner: DesignElement | null, extra: Declarations): string {
    const { rule, items } = this.rowRule(box.items, box.rect, parent.w, owner);
    const pad = '  '.repeat(depth);
    const name = this.sheet.add(rule.base.display === 'grid' ? 'grid' : 'row', { ...rule, base: { ...rule.base, ...extra } });
    return `${pad}<div class="${name}">\n${box.items.map((item, i) => this.box(item, item.rect, depth + 1, owner, items[i])).join('\n')}\n${pad}</div>`;
  }

  /** Overlapping boxes keep their relative positions inside a proportional frame. */
  private layer(box: Extract<Box, { items: Box[] }>, depth: number, extra: Declarations): string {
    const pad = '  '.repeat(depth), { rect } = box;
    const pct = (v: number, of: number) => `${Math.round((v / of) * 10000) / 100}%`;
    const frame = this.sheet.add('overlap', { base: { position: 'relative', width: '100%', 'aspect-ratio': `${Math.round(rect.w)} / ${Math.round(rect.h)}`, ...extra } });
    const items = box.items.map((item) => this.box(item, item.rect, depth + 1, null, {
      position: 'absolute', left: pct(item.rect.x - rect.x, rect.w), top: pct(item.rect.y - rect.y, rect.h), width: pct(item.rect.w, rect.w),
      ...(item.type === 'element' && item.el.kind === 'image' ? { height: pct(item.rect.h, rect.h) } : {}),
    }));
    return `${pad}<div class="${frame}">\n${items.join('\n')}\n${pad}</div>`;
  }

  private surface(style: ElementStyle): Declarations {
    return {
      ...(style.gradient ? { background: gradientCss(style.gradient) } : style.fill ? { background: this.lookup.color(style.fill) } : {}),
      ...(style.borderWidth && style.borderColor ? { border: `${px(style.borderWidth)} solid ${this.lookup.color(style.borderColor)}` } : {}),
      ...(style.radius ? { 'border-radius': this.lookup.radius(style.radius) } : {}),
      ...(style.shadow ? { 'box-shadow': `0 ${px(style.shadow.y)} ${px(style.shadow.blur)} ${alphaHex(style.shadow.color, style.shadow.alpha)}` } : {}),
      ...(style.opacity < 1 ? { opacity: String(Math.round(style.opacity * 100) / 100) } : {}),
    };
  }

  private visibility(el: DesignElement): Pick<Rule, 'tabletOnly' | 'mobile'> {
    const { hideOnMobile, hideOnTablet } = el.responsive;
    return { ...(hideOnTablet ? { tabletOnly: { display: 'none' } } : {}), ...(hideOnMobile ? { mobile: { display: 'none' } } : {}) };
  }

  private wording(el: DesignElement): string {
    const text = el.text!;
    // Breaks typed to match the screenshot are soft wraps; a blank line is a deliberate break.
    if (text.content) return escapeHtml(text.content.trim()).replace(/\n\s*\n/g, '<br>').replace(/\s*\n\s*/g, ' ');
    this.unreadCount++;
    if (this.options.unreadText === 'names') return escapeHtml(el.name);
    const width = Math.max(1, el.evidence.rect.w);
    const lines = text.lines.length ? text.lines : [{ x: 0, y: 0, w: width, h: 1 }];
    return lines.map((l) => {
      const size = lines.length === 1 ? px(l.w) : `${Math.min(100, Math.round((l.w / width) * 100))}%`;
      return `<span class="unread" style="--w: ${size}"></span>`;
    }).join('');
  }

  private text(el: DesignElement, extra: Declarations, pad: string, tag?: string, attributes = ''): string {
    const text = el.text!;
    const large = text.fontSize > 28;
    const min = Math.max(26, Math.round(text.fontSize * 0.62));
    const name = this.sheet.add(text.role === 'heading' ? 'heading' : text.role === 'label' ? 'label' : 'text', {
      base: {
        color: this.lookup.color(text.color),
        ...(text.provenance.fontFamily === 'edited' ? { 'font-family': safeFontFamily(text.fontFamily) } : {}),
        'font-size': large ? `clamp(${min / 16}rem, ${Math.round((text.fontSize / this.page.design.width) * 1000) / 10}vw + 0.5rem, ${text.fontSize / 16}rem)` : `${text.fontSize / 16}rem`,
        'font-weight': String(text.fontWeight), 'line-height': String(Math.round((text.lineHeight / text.fontSize) * 100) / 100),
        ...(text.letterSpacing ? { 'letter-spacing': px(text.letterSpacing) } : {}), ...(text.align !== 'left' ? { 'text-align': text.align } : {}),
        ...(el.style.opacity < 1 ? { opacity: String(el.style.opacity) } : {}), ...(el.style.fill ? { background: this.lookup.color(el.style.fill) } : {}), ...extra,
      },
      ...this.visibility(el),
    });
    let element = tag;
    if (!element) {
      if (text.role === 'heading' && !this.inHeader) {
        const rank = this.headings.indexOf(text.fontSize);
        // One h1, then levels by size, never skipping one on the way down.
        const level = rank === 0 && this.lastLevel === 0 ? 1 : Math.max(2, Math.min(rank + 1, 3, this.lastLevel + 1));
        element = `h${level}`;
        this.lastLevel = level;
      } else element = 'p';
    }
    const hint = text.content ? '' : ` data-transcribe="${escapeHtml(el.name)}"`;
    return `${pad}<${element} class="${name}"${attributes}${hint}>${this.wording(el)}</${element}>`;
  }

  private element(box: Extract<Box, { type: 'element' }>, extra: Declarations, bleed: boolean, depth: number): string {
    const { el, content } = box;
    const pad = '  '.repeat(depth);
    const { rect } = el;
    const hidden = this.visibility(el);
    if (el.kind === 'text') return this.text(el, extra, pad);
    if (el.kind === 'divider') {
      const vertical = rect.h > rect.w;
      const color = this.lookup.color(el.style.fill ?? '#cccccc');
      return `${pad}<hr class="${this.sheet.add('divider', { base: { margin: '0', border: '0', background: color, ...(vertical ? { width: px(rect.w), 'align-self': 'stretch' } : { width: '100%', height: px(rect.h) }), ...extra }, ...hidden })}">`;
    }
    if (el.kind === 'image' || el.kind === 'icon') {
      const path = `assets/${slug(this.page.name)}-${slug(el.name)}.png`;
      const unique = this.assets.some((a) => a.path === path) ? path.replace('.png', `-${this.assets.length + 1}.png`) : path;
      this.assets.push({ path: unique, elementId: el.id });
      const size: Declarations = el.kind === 'icon' ? { width: px(rect.w), height: px(rect.h) }
        : { width: '100%', 'aspect-ratio': `${Math.round(rect.w)} / ${Math.round(rect.h)}`, 'object-fit': 'cover' };
      return `${pad}<img class="${this.sheet.add(el.kind, { base: { ...size, ...this.surface(el.style), ...extra }, ...hidden })}" src="${unique}" alt="${el.kind === 'image' ? escapeHtml(el.name) : ''}">`;
    }

    const base: Declarations = { ...this.surface(el.style) };
    if (!content) {
      Object.assign(base, { 'min-height': px(rect.h) }, el.kind === 'button' || el.kind === 'input' ? { width: px(rect.w), 'max-width': '100%' } : {});
      if (el.kind === 'input') return `${pad}<input class="${this.sheet.add('input', { base: { ...base, ...extra }, ...hidden })}" type="text" aria-label="${escapeHtml(el.name)}">`;
      const tag = el.kind === 'button' ? 'button' : 'div';
      return `${pad}<${tag} class="${this.sheet.add(el.kind, { base: { ...base, ...extra }, ...hidden })}"${tag === 'button' ? ` type="button" aria-label="${escapeHtml(el.name)}"` : ''}></${tag}>`;
    }
    const border = el.style.borderWidth;
    const inset = {
      top: Math.max(0, content.rect.y - rect.y - border), right: Math.max(0, right(rect) - right(content.rect) - border),
      bottom: Math.max(0, bottom(rect) - bottom(content.rect) - border), left: Math.max(0, content.rect.x - rect.x - border),
    };
    const s = (v: number) => this.lookup.space(v);

    if (el.kind === 'button') {
      const side = Math.round((inset.left + inset.right) / 2), end = Math.round((inset.top + inset.bottom) / 2);
      const { rule } = content.type === 'row' ? this.rowRule(content.items, content.rect, rect.w, null) : { rule: { base: {} as Declarations } };
      const name = this.sheet.add('button', {
        base: { display: 'inline-flex', 'align-items': 'center', 'justify-content': 'center', ...(rule.base.gap ? { gap: rule.base.gap } : {}), padding: `${s(end)} ${s(side)}`, ...(el.style.borderWidth ? {} : { border: '0' }), ...(el.style.fill || el.style.gradient ? {} : { background: 'none' }), ...base, ...extra },
        ...hidden,
      });
      const items = content.type === 'element' ? [content] : 'items' in content ? content.items : [];
      const inner = items.map((i) => (i.type === 'element' && i.el.text ? this.text(i.el, {}, '', 'span') : this.box(i, i.rect, 0, el))).join('');
      return `${pad}<button class="${name}" type="button">${inner}</button>`;
    }
    if (el.kind === 'input') {
      const label = content.type === 'element' && content.el.text ? content.el : null;
      const name = this.sheet.add('input', { base: { width: '100%', 'max-width': px(rect.w), padding: `${s(inset.top)} ${s(inset.left)}`, 'font-size': `${(label?.text!.fontSize ?? 16) / 16}rem`, ...base, ...extra }, ...hidden });
      const hint = label?.text!.content || label?.name || el.name;
      return `${pad}<input class="${name}" type="text" placeholder="${escapeHtml(hint)}" aria-label="${escapeHtml(hint)}">`;
    }

    if (el.kind === 'navigation' && (content.type === 'row' || content.type === 'column')) {
      const { rule } = content.type === 'row' ? this.rowRule(content.items, content.rect, rect.w, el) : { rule: { base: this.stack(content.items, content.rect, 0, el).css } as Rule };
      const list = this.sheet.add('nav-list', rule);
      const items = content.items.map((item) => `${pad}    <li>${item.type === 'element' && item.el.text ? this.text(item.el, {}, '', 'a', ' href="#"') : `\n${this.box(item, item.rect, depth + 3, el)}\n${pad}    `}</li>`);
      const nav = this.sheet.add('navigation', { base: { ...base, ...extra }, tabletOnly: hidden.tabletOnly,
        // On phones the links take their own line below the logo and actions.
        mobile: { ...(this.inHeader ? { order: '1', width: '100%' } : {}), ...hidden.mobile } });
      return `${pad}<nav class="${nav}" aria-label="${escapeHtml(el.name)}">\n${pad}  <ul class="${list}">\n${items.join('\n')}\n${pad}  </ul>\n${pad}</nav>`;
    }

    // A full-width band centres its content; any other box keeps measured padding.
    const area = bleed ? { ...content.rect, x: this.content.x, w: this.content.w } : content.rect;
    const usesArea = bleed && content.rect.x >= area.x - 1 && right(content.rect) <= right(area) + 1;
    const inner = usesArea ? area : content.rect;
    const sides = bleed ? this.gutter(inner.w) : near(inset.left, inset.right, 2) || inset.right > inset.left ? s(inset.left) : `${s(inset.right)} ${s(inset.left)}`;
    const vertical = near(inset.top, inset.bottom, 2) ? s(inset.top) : `${s(inset.top)} ${s(inset.bottom)}`;
    const wide: Rect = bleed ? inner : { ...content.rect, w: Math.max(1, rect.w - 2 * border - inset.left - Math.min(inset.left, inset.right)) };
    const outer = this.inHeader;
    if (el.kind === 'header') this.inHeader = true;
    let rule: Rule, html: string;
    if (content.type === 'row') {
      const layout = this.rowRule(content.items, content.rect, wide.w, el);
      rule = layout.rule;
      html = content.items.map((item, i) => this.box(item, item.rect, depth + 1, el, layout.items[i])).join('\n');
    } else {
      const stack = this.stack(content.type === 'column' ? content.items : [content], wide, depth + 1, el);
      rule = { base: stack.css };
      html = stack.html;
    }
    this.inHeader = outer;
    const tag = { header: 'header', card: 'article' }[el.kind as string] ?? (el.kind === 'navigation' ? 'nav' : bleed ? 'section' : 'div');
    const name = this.sheet.add(el.kind === 'container' ? (bleed ? 'band' : 'panel') : el.kind, {
      base: { ...rule.base, 'padding-block': vertical, 'padding-inline': sides, 'min-width': '0', ...base, ...extra },
      tablet: rule.tablet, tabletOnly: hidden.tabletOnly, mobile: { ...rule.mobile, ...hidden.mobile },
    });
    return `${pad}<${tag} class="${name}">\n${html}\n${pad}</${tag}>`;
  }
}

/** Body markup and styles for one page. */
export function exportPage(page: Page, tokens: TokenSet, options: ExportOptions): PageExport {
  const writer = new PageWriter(page, tokens, options);
  const html = writer.write();
  const background = new TokenLookup(tokens).color(page.design.background);
  return { html, css: `body {\n  background: ${background};\n}\n\n${writer.sheet.toCss()}\n`, assets: writer.assets, unreadCount: writer.unreadCount };
}

export function htmlDocument(title: string, body: string, head: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
${head}
</head>
<body>
${body}
</body>
</html>
`;
}

export interface ExportFile { path: string; content: string }

/** Text files for a set of pages. Image crops are listed separately because they need pixels. */
export function exportSite(pages: readonly Page[], tokens: TokenSet, options: ExportOptions): { files: ExportFile[]; assets: { page: Page; asset: ExportAsset }[]; unreadCount: number } {
  const files: ExportFile[] = [
    { path: 'css/tokens.css', content: tokensToCss(tokens) },
    { path: 'css/base.css', content: BASE_CSS },
  ];
  const assets: { page: Page; asset: ExportAsset }[] = [];
  const taken = new Set<string>();
  let unreadCount = 0;
  pages.forEach((page, i) => {
    let name = i === 0 ? 'index' : slug(page.name);
    while (taken.has(name)) name += '-2';
    taken.add(name);
    const result = exportPage({ ...page, name: pages.length > 1 ? `${i + 1}-${page.name}` : page.name }, tokens, options);
    unreadCount += result.unreadCount;
    const links = ['tokens', 'base', name].map((f) => `  <link rel="stylesheet" href="css/${f}.css">`).join('\n');
    files.splice(i, 0, { path: `${name}.html`, content: htmlDocument(page.name, result.html, links) });
    files.push({ path: `css/${name}.css`, content: result.css });
    assets.push(...result.assets.map((asset) => ({ page, asset })));
  });
  files.push({ path: 'tokens.json', content: tokensToJson(tokens) });
  return { files, assets, unreadCount };
}
