import { BookOpen, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { href, navigate } from '../app/router';
import { GitHubMark, LinkedInMark, Wordmark } from './brand';
import { IconButton, Segmented } from './controls';
import { LANGUAGES, setLang, tr, trStored, useLang } from '../i18n';

export function LocalBadge({ compact = false }: { compact?: boolean }) {
  return (
    <a href={href.privacy} title={tr('Screenshots and projects stay in this browser. Open privacy details.')} aria-label={tr('Local only: see privacy details')}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-soft transition-colors hover:bg-hover hover:text-text">
      <ShieldCheck size={14} strokeWidth={1.75} className="text-green" aria-hidden />
      <span className={compact ? 'hidden xl:inline' : undefined}>{tr('Local only')}</span>
    </a>
  );
}

const PROFILES = [
  { name: 'GitHub', url: 'https://github.com/coderpsycho81', Mark: GitHubMark },
  { name: 'LinkedIn', url: 'https://www.linkedin.com/in/coderpsycho/', Mark: LinkedInMark },
];

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const lang = useLang((s) => s.lang);
  return <Segmented label={tr('Language')} className="shrink-0" value={lang} onChange={setLang} options={LANGUAGES.map(({ value, label }) => ({ value, label: compact ? value.toUpperCase() : label }))} />;
}

/** Bottom bar on every screen. */
export function CreditBar({ children }: { children?: ReactNode }) {
  return (
    <footer className="z-20 shrink-0 border-t border-line bg-ground">
      <div className="flex min-h-9 items-center gap-x-4 px-3 text-xs text-soft sm:px-4">
        <p>{tr('coderpsycho presents')}</p>
        <nav aria-label={tr('Social links')} className="flex items-center gap-1">
          {PROFILES.map(({ name, url, Mark }) => (
            <a key={name} href={url} target="_blank" rel="noopener noreferrer" title={name} className="inline-flex h-7 items-center gap-1.5 rounded-sm px-1.5 transition-colors hover:bg-hover hover:text-text"><Mark /> <span className="max-sm:sr-only">{name}</span></a>
          ))}
        </nav>
        {children && <div className="ml-auto">{children}</div>}
      </div>
    </footer>
  );
}

/** Frame for everything outside the project workspace. */
export function Shell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-ground">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1.5 px-4 sm:gap-3 sm:px-6">
          <a href={href.home} aria-label={tr('PIXELMIND, go to projects')} className="mr-auto rounded-sm"><Wordmark /></a>
          {actions}
          <IconButton icon={BookOpen} label={tr('Guide')} onClick={() => navigate(href.guide)} />
          <LanguageSwitch compact />
          <LocalBadge compact />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <div className="sticky bottom-0 z-20"><CreditBar /></div>
    </div>
  );
}

/** Printer's crop marks. They close in on the frame while a file is held over it. */
export function CropMarks({ active }: { active: boolean }) {
  const corner = 'absolute size-5 transition-transform duration-200 ease-out';
  const line = active ? 'border-cyan' : 'border-line-strong';
  const shift = (x: number, y: number) => ({ transform: active ? `translate(${x * 10}px, ${y * 10}px)` : undefined });
  return (
    <span aria-hidden className="pointer-events-none absolute inset-3">
      <span className={`${corner} ${line} top-0 left-0 border-t border-l`} style={shift(1, 1)} />
      <span className={`${corner} ${line} top-0 right-0 border-t border-r`} style={shift(-1, 1)} />
      <span className={`${corner} ${line} bottom-0 left-0 border-b border-l`} style={shift(1, -1)} />
      <span className={`${corner} ${line} right-0 bottom-0 border-r border-b`} style={shift(-1, -1)} />
    </span>
  );
}

export function ProgressPanel({ stage, value, onCancel, children }: { stage: string; value: number; onCancel?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <p aria-live="polite" className="font-medium">{trStored(stage)}</p>
        <span className="text-xs text-faint">{Math.round(value * 100)}%</span>
      </div>
      <div role="progressbar" aria-label={tr('Analysis progress')} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1 overflow-hidden rounded-xs bg-well">
        <div className="h-full bg-cyan transition-[width] duration-150" style={{ width: `${value * 100}%` }} />
      </div>
      {children}
      {onCancel && <button type="button" onClick={onCancel} className="self-start text-xs text-soft underline underline-offset-4 hover:text-text">{tr('Cancel')}</button>}
    </div>
  );
}
