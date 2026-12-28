import { useSyncExternalStore } from 'react';

export const VIEWS = ['canvas', 'color', 'type', 'responsive', 'compare', 'board', 'code', 'report'] as const;
export type View = (typeof VIEWS)[number];

export type Route =
  | { name: 'home' }
  | { name: 'privacy' }
  | { name: 'guide' }
  | { name: 'import'; projectId: string | null }
  | { name: 'project'; id: string; view: View }
  | { name: 'missing' };

/** Hash routes work offline and from any folder without server rewrites. */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'privacy') return { name: 'privacy' };
  if (parts[0] === 'guide') return { name: 'guide' };
  if (parts[0] === 'import') return { name: 'import', projectId: parts[1] ?? null };
  if (parts[0] === 'project' && parts[1]) {
    const view = (parts[2] ?? 'canvas') as View;
    return VIEWS.includes(view) ? { name: 'project', id: parts[1], view } : { name: 'missing' };
  }
  return { name: 'missing' };
}

export const href = {
  home: '#/',
  privacy: '#/privacy',
  guide: '#/guide',
  import: (projectId?: string) => (projectId ? `#/import/${projectId}` : '#/import'),
  project: (id: string, view: View = 'canvas') => `#/project/${id}/${view}`,
};

export const navigate = (to: string) => { window.location.hash = to; };

const subscribe = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};

export const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);
