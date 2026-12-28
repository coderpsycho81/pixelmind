import type { Hex } from '../domain/types';

export interface Rgb { r: number; g: number; b: number }
export interface Hsl { h: number; s: number; l: number }

const clamp8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export const toHex = (r: number, g: number, b: number): Hex =>
  `#${((clamp8(r) << 16) | (clamp8(g) << 8) | clamp8(b)).toString(16).padStart(6, '0')}`;

/** Accepts #rgb and #rrggbb, with or without the hash. */
export function parseHex(input: string): Rgb | null {
  let value = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(value)) value = [...value].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  const n = Number.parseInt(value, 16);
  return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
}

export function normalizeHex(input: string): Hex | null {
  const rgb = parseHex(input);
  return rgb && toHex(rgb.r, rgb.g, rgb.b);
}

const rgbOf = (hex: Hex): Rgb => parseHex(hex) ?? { r: 0, g: 0, b: 0 };

export function toHsl(hex: Hex): Hsl {
  const { r, g, b } = rgbOf(hex);
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2, d = max - min;
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rn ? ((gn - bn) / d + 6) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: Math.round(h * 60) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

export const formatRgb = (hex: Hex) => { const c = rgbOf(hex); return `rgb(${c.r}, ${c.g}, ${c.b})`; };
export const formatHsl = (hex: Hex) => { const c = toHsl(hex); return `hsl(${c.h}, ${c.s}%, ${c.l}%)`; };

const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** WCAG 2 relative luminance. */
export function luminance(hex: Hex): number {
  const { r, g, b } = rgbOf(hex);
  return 0.2126 * LINEAR[r]! + 0.7152 * LINEAR[g]! + 0.0722 * LINEAR[b]!;
}

export function contrastRatio(a: Hex, b: Hex): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface WcagVerdict { ratio: number; large: boolean; aa: boolean; aaa: boolean }

/** Large text is 24px and up, or 18.66px and up when bold (WCAG 2.2, 1.4.3). */
export function wcag(foreground: Hex, background: Hex, fontSize: number, fontWeight: number): WcagVerdict {
  const ratio = contrastRatio(foreground, background);
  const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
  return { ratio, large, aa: ratio >= (large ? 3 : 4.5), aaa: ratio >= (large ? 4.5 : 7) };
}

export type Lab = [number, number, number];

export function toOklab(r: number, g: number, b: number): Lab {
  const lr = LINEAR[clamp8(r)]!, lg = LINEAR[clamp8(g)]!, lb = LINEAR[clamp8(b)]!;
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export const labDistance = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Perceptual distance in OKLab; about 0.02 is a just-noticeable step. */
export function colorDistance(a: Hex, b: Hex): number {
  const ca = rgbOf(a), cb = rgbOf(b);
  return labDistance(toOklab(ca.r, ca.g, ca.b), toOklab(cb.r, cb.g, cb.b));
}

const HUES: [number, string][] = [
  [15, 'red'], [40, 'orange'], [68, 'yellow'], [160, 'green'], [195, 'teal'], [250, 'blue'], [290, 'violet'], [335, 'pink'], [361, 'red'],
];

/** Plain-language colour name used for token names. */
export function describeColor(hex: Hex): string {
  const { h, l } = toHsl(hex);
  const { r, g, b } = rgbOf(hex);
  const [, ca, cb] = toOklab(r, g, b);
  // HSL saturation exaggerates near-white and near-black tints, so greyness uses perceptual chroma.
  const grey = Math.hypot(ca, cb) < 0.022;
  if (l >= 97) return 'white';
  if (l <= 6) return 'black';
  if (grey && l >= 90) return 'off-white';
  const tone = l >= 82 ? 'pale' : l >= 62 ? 'light' : l <= 28 ? 'dark' : '';
  const hue = grey ? 'grey' : HUES.find(([limit]) => h < limit)![1];
  return tone ? `${tone}-${hue}` : hue;
}
