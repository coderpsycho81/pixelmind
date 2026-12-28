import { Hand, MousePointer2, Play, Ruler, SquarePen, Wand, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { tr } from '../../i18n';
import { Button } from '../../ui/controls';
import { Shell } from '../../ui/shell';
import { SHORTCUTS } from '../canvas/shortcuts';
import { GUIDE, useBoth } from './content';
import { requestTour } from './tourState';

const TOOLS: [LucideIcon, string, string, string][] = [
  [MousePointer2, 'Select', 'V', 'Select, move and resize elements'],
  [Hand, 'Pan', 'H', 'Move around the page'],
  [SquarePen, 'Draw element', 'R', 'Add a box, button, text or picture by hand'],
  [Wand, 'Smart pick', 'W', 'Click a coloured area to turn it into an element'],
  [Ruler, 'Pixel ruler', 'M', 'Drag between two points to measure'],
];

export function ShortcutTable() {
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {SHORTCUTS.map(([group, keys]) => (
        <section key={group}>
          <h3 className="mb-2 font-semibold">{tr(group)}</h3>
          <dl className="flex flex-col gap-1.5 text-xs">{keys.map(([key, does]) => <div key={key} className="flex justify-between gap-4"><dt className="text-soft">{tr(does)}</dt><dd className="font-medium whitespace-nowrap">{tr(key)}</dd></div>)}</dl>
        </section>
      ))}
    </div>
  );
}

export function GuidePage() {
  const both = useBoth();
  const sections = useRef(new Map<string, HTMLElement>());
  // Addresses after # belong to the router, so the contents list moves focus instead of linking.
  const jump = (id: string) => {
    const section = sections.current.get(id);
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    section?.focus({ preventScroll: true });
  };
  const register = (id: string) => (element: HTMLElement | null) => { if (element) sections.current.set(id, element); else sections.current.delete(id); };
  const contents = [...GUIDE.map((s) => ({ id: s.id, title: both(s.title) })), { id: 'shortcuts', title: tr('Keyboard shortcuts') }];
  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{tr('How to use PIXELMIND')}</h1>
          <p className="mt-3 max-w-xl text-base text-soft">{tr('Everything from the first screenshot to the finished code. If you prefer to be shown, take the tour.')}</p>
        </div>
        <Button tone="primary" icon={Play} onClick={requestTour}>{tr('Start the tour')}</Button>
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label={tr('Contents')} className="self-start lg:sticky lg:top-24">
          <ul className="flex flex-col gap-0.5 max-lg:grid max-lg:grid-cols-2">
            {contents.map((c) => <li key={c.id}><button type="button" onClick={() => jump(c.id)} className="w-full rounded-sm px-2 py-1.5 text-left text-soft hover:bg-hover hover:text-text">{c.title}</button></li>)}
          </ul>
        </nav>
        <div className="flex max-w-2xl flex-col gap-14">
          {GUIDE.map((s) => (
            <section key={s.id} ref={register(s.id)} tabIndex={-1} aria-labelledby={`guide-${s.id}`} className="scroll-mt-24 outline-none">
              <h2 id={`guide-${s.id}`} className="text-xl font-semibold tracking-tight">{both(s.title)}</h2>
              <p className="mt-2 text-base text-soft">{both(s.intro)}</p>
              {s.id === 'canvas' && (
                <ul className="mt-5 rounded-md border border-line">
                  {TOOLS.map(([Icon, name, key, does]) => (
                    <li key={key} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0">
                      <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-cyan" />
                      <span className="w-28 shrink-0 font-medium">{tr(name)}</span><span className="flex-1 text-soft">{tr(does)}</span><kbd className="font-sans text-xs text-faint">{key}</kbd>
                    </li>
                  ))}
                </ul>
              )}
              {s.steps && <ol className="mt-5 flex flex-col gap-3">{s.steps.map((step, i) => <li key={i} className="flex gap-3.5 leading-relaxed"><span aria-hidden className="w-4 shrink-0 text-right font-semibold text-cyan">{i + 1}</span><span>{both(step)}</span></li>)}</ol>}
              {s.notes && <dl className="mt-5 flex flex-col gap-5">{s.notes.map(([q, a]) => <div key={q.en}><dt className="font-semibold">{both(q)}</dt><dd className="mt-1 leading-relaxed text-soft">{both(a)}</dd></div>)}</dl>}
            </section>
          ))}
          <section ref={register('shortcuts')} tabIndex={-1} aria-labelledby="guide-shortcuts" className="scroll-mt-24 outline-none">
            <h2 id="guide-shortcuts" className="mb-5 text-xl font-semibold tracking-tight">{tr('Keyboard shortcuts')}</h2>
            <ShortcutTable />
          </section>
        </div>
      </div>
    </Shell>
  );
}
