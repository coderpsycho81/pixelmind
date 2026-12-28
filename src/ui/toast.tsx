import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { create } from 'zustand';
import { IconButton } from './controls';
import { tr, trStored } from '../i18n';

interface Toast { id: number; text: string; tone: 'info' | 'error' }

const useToasts = create<{ items: Toast[] }>()(() => ({ items: [] }));
let nextId = 1;

const dismiss = (id: number) => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) }));

export function toast(text: string, tone: Toast['tone'] = 'info'): void {
  const id = nextId++;
  useToasts.setState((s) => ({ items: [...s.items.slice(-3), { id, text, tone }] }));
  setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 3500);
}

export const toastError = (error: unknown) => toast(error instanceof Error ? trStored(error.message) : tr('Something went wrong.'), 'error');

export async function copyText(text: string, what = tr('Copied')): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(what);
  } catch {
    toast(tr('The browser blocked clipboard access. Select the text and copy it by hand.'), 'error');
  }
}

export function Toasts() {
  const items = useToasts((s) => s.items);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-10 z-50 flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-md animate-enter items-start gap-2.5 rounded-md border border-line-strong bg-raised py-1.5 pr-1.5 pl-3 shadow-pop">
          {t.tone === 'error' ? <CircleAlert size={16} className="mt-1 shrink-0 text-red" aria-hidden /> : <CircleCheck size={16} className="mt-1 shrink-0 text-cyan" aria-hidden />}
          <p className="py-0.5">{t.text}</p>
          <IconButton icon={X} label={tr('Dismiss')} size="sm" onClick={() => dismiss(t.id)} />
        </div>
      ))}
    </div>
  );
}
