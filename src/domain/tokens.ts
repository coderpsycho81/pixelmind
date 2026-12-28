import { colorDistance, describeColor, toHsl } from '../vision/color';
import { DEFAULT_FONT, createId } from './factory';
import type { DesignDocument, DesignElement, Hex, Page, SizeToken, TokenSet, TypeToken } from './types';

const RADIUS_NAMES = ['sm', 'md', 'lg', 'xl', '2xl', '3xl'];

export const slug = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'token';

function uniqueName(name: string, taken: Set<string>): string {
  let candidate = name;
  for (let n = 2; taken.has(candidate); n++) candidate = `${name}-${n}`;
  taken.add(candidate);
  return candidate;
}

/** Collapses near-equal sizes, keeping the most used value of each group. */
function clusterSizes(values: number[], slack: number, limit: number): number[] {
  const counts = new Map<number, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const kept: number[] = [];
  for (const [value] of [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (kept.length < limit && kept.every((k) => Math.abs(k - value) > slack)) kept.push(value);
  }
  return kept.sort((a, b) => a - b);
}

/** Derives an editable starting token set from everything used across the pages. */
export function deriveTokens(pages: readonly Page[]): TokenSet {
  const elements: DesignElement[] = pages.flatMap((p) => Object.values(p.design.elements));
  const taken = new Set<string>();
  const colors: TokenSet['colors'] = [];
  const add = (value: Hex | null | undefined, name?: string) => {
    if (!value || colors.length >= 14 || colors.some((c) => colorDistance(c.value, value) < 0.025)) return;
    colors.push({ id: createId(), name: uniqueName(name ?? describeColor(value), taken), value });
  };
  const ranked = (values: (Hex | null | undefined)[]) => {
    const counts = new Map<Hex, number>();
    values.forEach((v) => { if (v) counts.set(v, (counts.get(v) ?? 0) + 1); });
    return [...counts].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  };
  add(pages[0]?.design.background, 'background');
  add(ranked(elements.map((el) => el.text?.color))[0], 'text');
  const accent = ranked(elements.filter((el) => el.kind === 'button').map((el) => el.style.fill)).find((hex) => toHsl(hex).s >= 25);
  add(accent, 'accent');
  add(ranked(elements.map((el) => el.style.borderColor))[0], 'border');
  ranked(elements.filter((el) => el.kind === 'card' || el.kind === 'container').map((el) => el.style.fill)).slice(0, 4).forEach((hex) => add(hex));
  ranked(elements.map((el) => el.text?.color)).slice(1, 5).forEach((hex) => add(hex));
  pages.flatMap((p) => p.analysis?.palette ?? []).sort((a, b) => b.share - a.share).forEach((c) => add(c.hex));

  const spacingStats = pages.flatMap((p) => p.analysis?.metrics.spacing ?? []);
  const unit = pages.map((p) => p.analysis?.metrics.baseUnit?.unit).find(Boolean);
  const snapped = spacingStats.flatMap(({ value, count }) => {
    const v = unit ? Math.max(unit, Math.round(value / unit) * unit) : value;
    return Array<number>(count).fill(v);
  });
  const spacing: SizeToken[] = clusterSizes(snapped, unit ? 0 : 2, 9).map((value, i) => ({ id: createId(), name: `space-${i + 1}`, value }));

  const radii: SizeToken[] = clusterSizes(elements.filter((el) => el.style.radius > 0).map((el) => el.style.radius), 1, RADIUS_NAMES.length)
    .map((value, i) => ({ id: createId(), name: RADIUS_NAMES[i]!, value }));

  const texts = elements.filter((el) => el.text);
  const sizes = clusterSizes(texts.map((el) => el.text!.fontSize), 1, 10).reverse();
  const type: TypeToken[] = sizes.map((size, i) => {
    const users = texts.filter((el) => Math.abs(el.text!.fontSize - size) <= 1);
    const typical = users.sort((a, b) => a.text!.fontSize === size ? -1 : b.text!.fontSize === size ? 1 : 0)[0]!.text!;
    return { id: createId(), name: `type-${i + 1}`, size, weight: typical.fontWeight, lineHeight: typical.lineHeight, family: typical.fontFamily || DEFAULT_FONT };
  });
  return { colors, spacing, radii, type };
}

/** Replaces a colour everywhere it is used in a design. */
export function recolor(doc: DesignDocument, from: Hex, to: Hex): DesignDocument {
  const swap = (hex: Hex | null) => (hex === from ? to : hex);
  return {
    ...doc,
    background: swap(doc.background)!,
    elements: Object.fromEntries(Object.entries(doc.elements).map(([id, el]) => [id, {
      ...el,
      style: { ...el.style, fill: swap(el.style.fill), borderColor: swap(el.style.borderColor) },
      text: el.text && { ...el.text, color: swap(el.text.color)! },
    }])),
  };
}

export function rescaleRadius(doc: DesignDocument, from: number, to: number): DesignDocument {
  return { ...doc, elements: Object.fromEntries(Object.entries(doc.elements).map(([id, el]) => [id, el.style.radius === from ? { ...el, style: { ...el.style, radius: to } } : el])) };
}

export function restyleType(doc: DesignDocument, before: TypeToken, after: TypeToken): DesignDocument {
  return {
    ...doc,
    elements: Object.fromEntries(Object.entries(doc.elements).map(([id, el]) => {
      const t = el.text;
      if (!t || t.fontSize !== before.size || t.fontWeight !== before.weight || t.fontFamily !== before.family) return [id, el];
      return [id, {
        ...el,
        text: {
          ...t, fontSize: after.size, fontWeight: after.weight, fontFamily: after.family,
          lineHeight: t.lineHeight === before.lineHeight ? after.lineHeight : t.lineHeight,
          provenance: {
            fontSize: after.size !== before.size ? 'edited' as const : t.provenance.fontSize,
            fontWeight: after.weight !== before.weight ? 'edited' as const : t.provenance.fontWeight,
            fontFamily: after.family !== before.family ? 'edited' as const : t.provenance.fontFamily,
          },
        },
      }];
    })),
  };
}
