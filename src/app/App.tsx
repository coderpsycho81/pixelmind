import { Component, type ReactNode } from 'react';
import { Dashboard } from '../features/dashboard/Dashboard';
import { Privacy } from '../features/dashboard/Privacy';
import { GuidePage } from '../features/guide/GuidePage';
import { ImportPage } from '../features/import/ImportPage';
import { Workspace } from '../features/Workspace';
import { Button, EmptyState } from '../ui/controls';
import { Shell } from '../ui/shell';
import { Toasts } from '../ui/toast';
import { href, parseRoute, useHash } from './router';
import { tr, useLang } from '../i18n';

/** Keeps a rendering fault from blanking the page. Saved work is unaffected. */
class Boundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };
  static getDerivedStateFromError(error: unknown) { return { message: error instanceof Error ? error.message : 'Unknown error' }; }
  render() {
    if (this.state.message === null) return this.props.children;
    return <Shell><EmptyState title={tr('This screen stopped working')} action={<Button onClick={() => window.location.reload()}>{tr('Reload')}</Button>}>{tr('Your saved projects are safe. Reload to carry on from the last save. Details: {0}', this.state.message)}</EmptyState></Shell>;
  }
}

function Screen() {
  const route = parseRoute(useHash());
  switch (route.name) {
    case 'home': return <Dashboard />;
    case 'privacy': return <Privacy />;
    case 'guide': return <GuidePage />;
    case 'import': return <ImportPage key={route.projectId} projectId={route.projectId} />;
    case 'project': return <Workspace key={route.id} id={route.id} view={route.view} />;
    default: return <Shell><EmptyState title={tr('There is nothing at this address')} action={<a href={href.home} className="text-cyan underline underline-offset-4">{tr('Go to projects')}</a>}>{tr('The link may be incomplete.')}</EmptyState></Shell>;
  }
}

export function App() {
  // Reading the language here redraws every screen when it changes, without losing their state.
  useLang();
  return <Boundary><Screen /><Toasts /></Boundary>;
}
