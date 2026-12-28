import type { LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { normalizeHex } from '../vision/color';
import { tr } from '../i18n';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

type Tone = 'primary' | 'default' | 'quiet' | 'danger';
const TONES: Record<Tone, string> = {
  primary: 'bg-cyan text-black font-semibold hover:bg-[#5dcde3] active:bg-[#2ea6bf]',
  default: 'bg-raised text-text border border-line-strong hover:bg-hover active:bg-raised',
  quiet: 'text-soft hover:bg-hover hover:text-text',
  danger: 'border border-red/50 text-red hover:bg-red/10',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { tone?: Tone; icon?: LucideIcon; busy?: boolean }

export function Button({ tone = 'default', icon: Icon, busy, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" disabled={disabled || busy} aria-busy={busy || undefined} {...rest}
      className={cx('inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-md px-3 whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45', TONES[tone], className)}>
      {Icon && <Icon size={15} strokeWidth={1.75} aria-hidden />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { icon: LucideIcon; label: string; shortcut?: string; 'data-tour'?: string; pressed?: boolean; size?: 'sm' | 'md' }

export function IconButton({ icon: Icon, label, shortcut, pressed, size = 'md', className, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} title={shortcut ? `${label} (${shortcut})` : label} {...rest}
      className={cx('inline-flex shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-35',
        size === 'md' ? 'size-8' : 'size-6', pressed ? 'bg-cyan-dim text-cyan' : 'text-soft hover:bg-hover hover:text-text', className)}>
      <Icon size={size === 'md' ? 16 : 14} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange, className, tour }: {
  label: string; value: T; options: { value: T; label: string; icon?: LucideIcon; hideLabel?: boolean }[]; onChange: (value: T) => void; className?: string; tour?: string;
}) {
  return (
    <div role="group" data-tour={tour} aria-label={label} className={cx('inline-flex h-8 items-center rounded-md bg-well p-0.5', className)}>
      {options.map(({ value: v, label: text, icon: Icon, hideLabel }) => (
        <button key={v} type="button" aria-pressed={v === value} title={hideLabel ? text : undefined} aria-label={hideLabel ? text : undefined} onClick={() => onChange(v)}
          className={cx('inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-sm px-2.5 text-xs whitespace-nowrap transition-colors', v === value ? 'bg-hover text-text' : 'text-faint hover:text-text')}>
          {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden />}
          {!hideLabel && text}
        </button>
      ))}
    </div>
  );
}

const FIELD = 'h-7 w-full min-w-0 rounded-sm border border-transparent bg-well text-xs text-text transition-colors hover:border-line-strong focus:border-cyan focus:outline-none disabled:opacity-45';

/** Number input that commits on Enter or blur and steps with the arrow keys. */
export function NumberField({ label, value, onCommit, min = -99999, max = 99999, step = 1, unit, hint, disabled, showLabel = true }: {
  label: string; value: number; onCommit: (value: number) => void; min?: number; max?: number; step?: number; unit?: string; hint?: ReactNode; disabled?: boolean; showLabel?: boolean;
}) {
  const id = useId();
  const shown = String(Math.round(value * 100) / 100);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (raw: string | null) => {
    setDraft(null);
    if (raw === null) return;
    const parsed = Number(raw.replace(',', '.'));
    if (raw.trim() && Number.isFinite(parsed) && String(parsed) !== shown) onCommit(Math.min(max, Math.max(min, parsed)));
  };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={showLabel ? 'flex items-center justify-between gap-1 text-2xs text-faint' : 'sr-only'}>{label}{hint}</label>
      <div className="relative">
        <input id={id} inputMode="decimal" disabled={disabled} value={draft ?? shown} className={cx(FIELD, 'px-2', unit && 'pr-6')}
          onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value)} onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(draft);
            else if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); }
            else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const next = (Number(draft ?? shown) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
              setDraft(null);
              onCommit(Math.min(max, Math.max(min, Math.round(next * 1000) / 1000)));
            }
          }} />
        {unit && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-2xs text-faint">{unit}</span>}
      </div>
    </div>
  );
}

export function TextField({ label, value, onCommit, placeholder, showLabel = true, className, list }: {
  label: string; value: string; onCommit: (value: string) => void; placeholder?: string; showLabel?: boolean; className?: string; list?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  return (
    <div className={cx('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className={showLabel ? 'text-2xs text-faint' : 'sr-only'}>{label}</label>
      <input id={id} value={draft ?? value} placeholder={placeholder} list={list} className={cx(FIELD, 'px-2')} onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (!cancelled.current && draft !== null && draft !== value) onCommit(draft); cancelled.current = false; setDraft(null); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); }
        }} />
    </div>
  );
}

export function SelectField<T extends string>({ label, value, options, onChange, showLabel = true, disabled, hint }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; showLabel?: boolean; disabled?: boolean; hint?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={showLabel ? 'flex items-center justify-between text-2xs text-faint' : 'sr-only'}>{label}{hint}</label>
      <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} className={cx(FIELD, 'px-1.5 [&>option]:bg-raised')}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

/** Hex input with a native picker. `null` means the property is off. */
export function ColorField({ label, value, onChange, onClear, showLabel = true }: { label: string; value: string | null; onChange: (hex: string) => void; onClear?: () => void; showLabel?: boolean }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && !normalizeHex(draft);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={showLabel ? 'text-2xs text-faint' : 'sr-only'}>{label}</label>
      <div className="flex items-center gap-1.5">
        <span className={cx('relative size-7 shrink-0 overflow-hidden rounded-sm border border-line-strong', !value && 'checker')} style={value ? { background: value } : undefined}>
          <input type="color" aria-label={tr('{0} picker', label)} value={value ?? '#808080'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </span>
        <input id={id} value={draft ?? value ?? ''} placeholder={tr('None')} spellCheck={false} aria-invalid={invalid || undefined} className={cx(FIELD, 'px-2 font-mono', invalid && 'border-red')}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            const hex = draft === null ? null : normalizeHex(draft);
            if (hex && hex !== value) onChange(hex);
            else if (draft === '' && value) onClear?.();
            setDraft(null);
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </div>
    </div>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, format, className }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; className?: string;
}) {
  return (
    <label className={cx('flex items-center gap-2 text-xs text-soft', className)}>
      <span className="whitespace-nowrap">{label}</span>
      <input type="range" className="h-1 min-w-16 flex-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output className="w-9 text-right text-2xs text-faint">{format ? format(value) : tr('{0}%', Math.round(value * 100))}</output>
    </label>
  );
}

export function Modal({ open, title, onClose, children, width = 'max-w-lg' }: { open: boolean; title: string; onClose: () => void; children: ReactNode; width?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx('m-auto w-[calc(100%-2rem)] rounded-lg border border-line-strong bg-panel text-text shadow-pop open:animate-enter', width)}>
      {open && (
        <div className="flex max-h-[85dvh] flex-col">
          <h2 id={titleId} className="border-b border-line px-5 py-3.5 text-base font-semibold">{title}</h2>
          <div className="min-h-0 overflow-y-auto p-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Labelled group used by side panels. */
export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-b border-line px-3 py-3">
      <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-text">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function EstimateTag({ children }: { children?: ReactNode }) {
  return <span className="text-2xs text-yellow" title={tr('Measured from pixels, so it can be off')}>{children ?? tr('Estimate')}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-6">
      <h3 className="font-semibold">{title}</h3>
      <p className="max-w-prose text-soft">{children}</p>
      {action}
    </div>
  );
}
