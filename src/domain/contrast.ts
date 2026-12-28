import { wcag, type WcagVerdict } from '../vision/color';
import { ancestors, walk } from './tree';
import type { DesignDocument, DesignElement, Hex } from './types';

export interface TextContrast extends WcagVerdict {
  element: DesignElement;
  background: Hex;
  /** Name of the element providing the background. */
  behind: string;
  /** Gradients are judged at their least favourable stop. */
  basis: 'solid' | 'gradient';
}

/** WCAG contrast of a text element against the nearest filled box behind it. Null over pictures. */
export function textContrast(doc: DesignDocument, id: string): TextContrast | null {
  const element = doc.elements[id];
  if (!element?.text) return null;
  const { color, fontSize, fontWeight } = element.text;
  const judge = (background: Hex) => wcag(color, background, fontSize, fontWeight);
  for (const holder of [element, ...ancestors(doc, id).map((a) => doc.elements[a]!)]) {
    if (holder.kind === 'image') return null;
    if (holder.style.gradient) {
      const worst = holder.style.gradient.stops.map((s) => ({ background: s.color, ...judge(s.color) })).sort((a, b) => a.ratio - b.ratio)[0]!;
      return { element, behind: holder.name, basis: 'gradient', ...worst };
    }
    if (holder.style.fill) return { element, behind: holder.name, basis: 'solid', background: holder.style.fill, ...judge(holder.style.fill) };
  }
  return { element, behind: 'Page background', basis: 'solid', background: doc.background, ...judge(doc.background) };
}

export function auditContrast(doc: DesignDocument): TextContrast[] {
  const results: TextContrast[] = [];
  walk(doc, (el) => {
    if (!el.visible) return false;
    const verdict = textContrast(doc, el.id);
    if (verdict) results.push(verdict);
    return undefined;
  });
  return results.sort((a, b) => a.ratio - b.ratio);
}
