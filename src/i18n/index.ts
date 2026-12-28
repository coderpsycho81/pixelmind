import { create } from 'zustand';
import { TR, TR_STORED } from './tr';

export type Lang = 'en' | 'tr';
export const LANGUAGES: { value: Lang; label: string }[] = [{ value: 'en', label: 'English' }, { value: 'tr', label: 'Türkçe' }];

const KEY = 'pixelmind.lang';

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'tr') return saved;
  } catch { /* Fall through to the browser language. */ }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export const useLang = create<{ lang: Lang }>()(() => ({ lang: initial() }));

const applyToDocument = (lang: Lang) => { if (typeof document !== 'undefined') document.documentElement.lang = lang; };
applyToDocument(useLang.getState().lang);

export function setLang(lang: Lang): void {
  useLang.setState({ lang });
  applyToDocument(lang);
  try { localStorage.setItem(KEY, lang); } catch { /* The choice still holds until the tab closes. */ }
}

type Arg = string | number;
const fill = (template: string, args: readonly Arg[]) => template.replace(/\{(\d)\}/g, (_, i: string) => String(args[Number(i)] ?? ''));

/** Interface text. The English sentence is the key; `{0}`, `{1}` stand for values. */
export function tr(text: string, ...args: Arg[]): string {
  return fill(useLang.getState().lang === 'tr' ? (TR[text] ?? text) : text, args);
}

const patterns = Object.entries(TR_STORED).filter(([key]) => key.includes('{')).map(([key, value]) => {
  const source = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)').replace(/\{#\}/g, '(\\d+)');
  return { match: new RegExp(`^${source}$`), value: value.replace('{#}', '{0}') };
});

/**
 * Text that is saved with a project or thrown as an error is always English.
 * This shows it in the current language and leaves unknown text, such as names
 * people typed, as it is.
 */
export function trStored(text: string): string {
  if (useLang.getState().lang !== 'tr') return text;
  const exact = TR_STORED[text];
  if (exact) return exact;
  for (const { match, value } of patterns) {
    const found = match.exec(text);
    if (found) return fill(value, found.slice(1).map((part) => TR_STORED[part] ?? part));
  }
  return text;
}

export const locale = () => useLang.getState().lang;
