import { readFileSync, globSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { GUIDE, TOUR } from '../src/features/guide/content';
import { SHORTCUTS } from '../src/features/canvas/shortcuts';
import { FONT_CHOICES } from '../src/features/type/fonts';
import { KIND_LABELS } from '../src/domain/factory';
import { setLang, tr, trStored } from '../src/i18n';
import { TR, TR_STORED } from '../src/i18n/tr';

const sources = globSync('src/**/*.{ts,tsx}').filter((f) => !/i18n/.test(f)).map((f) => readFileSync(f, 'utf8'));
const unescape = (s: string) => s.replace(/\\(.)/g, '$1');

/** Everything passed to tr() as a literal, plus the lists that are translated where they are shown. */
function usedKeys(): string[] {
  const keys = new Set<string>();
  for (const source of sources) for (const m of source.matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) keys.add(unescape(m[1]!));
  // Labels of `[label, key]` lists that go through tr(label).
  for (const source of sources) for (const list of source.matchAll(/\(\[(\[[^\n]*?\])\] as const\)\.map\(\(\[(\w+)[^\n]*/g)) if (list[2] === 'label' || list[2] === 'title') for (const m of list[1]!.matchAll(/\['([^']{2,})'/g)) keys.add(m[1]!);
  SHORTCUTS.forEach(([group, rows]) => { keys.add(group); rows.forEach(([, does]) => keys.add(does)); });
  Object.values(KIND_LABELS).forEach((k) => keys.add(k));
  FONT_CHOICES.filter((f) => f.label.startsWith('System')).forEach((f) => keys.add(f.label));
  return [...keys];
}

afterEach(() => setLang('en'));

describe('translations', () => {
  it('has Turkish for every interface text', () => expect(usedKeys().filter((k) => !(k in TR))).toEqual([]));
  it('keeps every placeholder', () => {
    const holes = (s: string) => [...new Set(s.match(/\{[\d#]\}/g) ?? [])].sort();
    for (const [en, turkish] of [...Object.entries(TR), ...Object.entries(TR_STORED)]) expect([en, holes(turkish)]).toEqual([en, holes(en)]);
  });
  it('fills values in both languages', () => {
    expect(tr('Delete {0}', 'accent')).toBe('Delete accent');
    setLang('tr');
    expect(tr('Delete {0}', 'accent')).toBe('Sil: accent');
  });
  it('translates saved text by pattern and leaves names people typed', () => {
    setLang('tr');
    expect(trStored('Button 12')).toBe('Düğme 12');
    expect(trStored('Home: Extracting colours')).toBe('Home: Renkler çıkarılıyor');
    expect(trStored('My hero area')).toBe('My hero area');
  });
  it('has both languages throughout the tour and guide', () => {
    const texts = [...TOUR.flatMap((s) => [s.title, s.body]), ...GUIDE.flatMap((s) => [s.title, s.intro, ...(s.steps ?? []), ...(s.notes ?? []).flat()])];
    texts.forEach((t) => { expect(t.en.trim()).not.toBe(''); expect(t.tr.trim()).not.toBe(''); expect(t.tr).not.toBe(t.en); });
  });
});
