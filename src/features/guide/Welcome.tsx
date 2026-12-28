import { useState } from 'react';
import { href, navigate } from '../../app/router';
import { tr } from '../../i18n';
import { Button, Modal } from '../../ui/controls';
import { LanguageSwitch } from '../../ui/shell';
import { introSeen, markIntroSeen, requestTour } from './tourState';

/** Shown once, on the first visit. */
export function Welcome() {
  const [open, setOpen] = useState(() => !introSeen());
  const close = () => { markIntroSeen(); setOpen(false); };
  const steps = [
    [tr('Add a screenshot'), tr('Any website page as PNG, JPEG or WebP. It stays on your device.')],
    [tr('Correct what was found'), tr('Boxes, colours, text and spacing become elements you can edit.')],
    [tr('Download the result'), tr('HTML, CSS, design tokens and a report.')],
  ];
  return (
    <Modal open={open} onClose={close} title={tr('Welcome to PIXELMIND')}>
      <LanguageSwitch />
      <ol className="mt-5 flex flex-col gap-4">
        {steps.map(([title, body], i) => (
          <li key={i} className="flex gap-3.5">
            <span aria-hidden className="w-4 shrink-0 text-base font-semibold text-cyan">{i + 1}</span>
            <div><p className="font-semibold">{title}</p><p className="mt-0.5 text-soft">{body}</p></div>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-soft">{tr('The tour opens a sample project and shows every part in about two minutes.')}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button tone="quiet" onClick={close}>{tr('Skip')}</Button>
        <Button onClick={() => { close(); navigate(href.guide); }}>{tr('Read the guide')}</Button>
        <Button tone="primary" onClick={() => { close(); requestTour(); }}>{tr('Start the tour')}</Button>
      </div>
    </Modal>
  );
}
