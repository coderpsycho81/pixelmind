import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { href, navigate } from '../../app/router';
import { tr } from '../../i18n';
import { Button } from '../../ui/controls';
import { TOUR, useBoth } from './content';
import { stopTour, useTour } from './tourState';

interface Box { x: number; y: number; w: number; h: number }
const GAP = 12, EDGE = 12;

/** On narrow screens the side panels are closed, so their buttons are pointed at instead. */
function findTarget(name: string | undefined): Box | null {
  if (!name) return null;
  for (const key of [name, `${name}-toggle`]) {
    const element = document.querySelector(`[data-tour="${key}"]`);
    if (!element?.getClientRects().length) continue;
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  }
  return null;
}

/** Puts the card on the side of the target with room for it, and in the middle when there is none. */
export function placeCard(target: Box | null, card: { w: number; h: number }, screen: { w: number; h: number }): { x: number; y: number } {
  const clampX = (x: number) => Math.max(EDGE, Math.min(screen.w - card.w - EDGE, x));
  const clampY = (y: number) => Math.max(EDGE, Math.min(screen.h - card.h - EDGE, y));
  if (!target) return { x: clampX((screen.w - card.w) / 2), y: clampY((screen.h - card.h) / 2) };
  const midX = clampX(target.x + target.w / 2 - card.w / 2);
  if (target.y + target.h + GAP + card.h + EDGE <= screen.h) return { x: midX, y: target.y + target.h + GAP };
  if (target.y - GAP - card.h >= EDGE) return { x: midX, y: target.y - GAP - card.h };
  const y = clampY(target.y + 48);
  if (target.x + target.w + GAP + card.w + EDGE <= screen.w) return { x: target.x + target.w + GAP, y };
  if (target.x - GAP - card.w >= EDGE) return { x: target.x - GAP - card.w, y };
  return { x: midX, y: clampY(target.y + target.h - card.h - 24) };
}

/** Walks through the open project. A native dialog keeps focus inside and the page behind it still. */
export function Tour({ projectId }: { projectId: string }) {
  const step = useTour((s) => s.step);
  const both = useBoth();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [target, setTarget] = useState<Box | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const current = step === null ? null : TOUR[step]!;

  const go = useCallback((to: number) => {
    if (to >= TOUR.length) stopTour();
    else if (to >= 0) useTour.setState({ step: to });
  }, []);

  // Opens before the card is measured below.
  useLayoutEffect(() => {
    const element = dialog.current!;
    if (step !== null && !element.open) element.showModal();
    if (step === null && element.open) element.close();
    if (step !== null) next.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!current) return;
    navigate(href.project(projectId, current.view));
    // Views draw and scroll into place shortly after the address changes.
    const look = () => setTarget(findTarget(current.target));
    const timers = [0, 80, 250, 600].map((delay) => setTimeout(look, delay));
    window.addEventListener('resize', look);
    return () => { timers.forEach(clearTimeout); window.removeEventListener('resize', look); };
  }, [current, projectId]);

  const text = current ? both(current.body) : '';
  useLayoutEffect(() => {
    if (!card.current) return;
    setPosition(placeCard(target, { w: card.current.offsetWidth, h: card.current.offsetHeight }, { w: window.innerWidth, h: window.innerHeight }));
  }, [target, text]);

  return (
    <dialog ref={dialog} aria-labelledby="tour-title" aria-describedby="tour-body" onClose={stopTour}
      onKeyDown={(e) => { if (step === null) return; if (e.key === 'ArrowRight') go(step + 1); if (e.key === 'ArrowLeft') go(step - 1); }}
      className="m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent text-text backdrop:bg-transparent">
      {current && step !== null && (
        <>
          <div aria-hidden className={target ? 'absolute rounded-md outline-2 outline-cyan transition-all duration-200' : 'absolute inset-0 bg-black/70'}
            style={target ? { left: target.x - 3, top: target.y - 3, width: target.w + 6, height: target.h + 6, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.66)' } : undefined} />
          <div ref={card} className="absolute w-88 max-w-[calc(100vw-1.5rem)] rounded-lg border border-line-strong bg-raised p-5 shadow-pop" style={{ left: position?.x ?? 0, top: position?.y ?? 0, visibility: position ? undefined : 'hidden' }}>
            <p className="text-xs text-faint">{tr('Step {0} of {1}', step + 1, TOUR.length)}</p>
            <h2 id="tour-title" className="mt-1 text-base font-semibold">{both(current.title)}</h2>
            <p id="tour-body" aria-live="polite" className="mt-2 leading-relaxed text-soft">{text}</p>
            <div aria-hidden className="mt-4 h-0.5 bg-line"><div className="h-full bg-cyan transition-[width] duration-200" style={{ width: `${((step + 1) / TOUR.length) * 100}%` }} /></div>
            <div className="mt-4 flex items-center gap-2">
              {step < TOUR.length - 1 && <button type="button" onClick={stopTour} className="mr-auto text-xs text-faint underline underline-offset-4 hover:text-text">{tr('End tour')}</button>}
              {step > 0 && <Button tone="quiet" className="ml-auto" onClick={() => go(step - 1)}>{tr('Back')}</Button>}
              <button ref={next} type="button" onClick={() => go(step + 1)} className="h-8 rounded-md bg-cyan px-3 font-semibold text-black hover:bg-[#5dcde3]">{step === TOUR.length - 1 ? tr('Start working') : tr('Next')}</button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
