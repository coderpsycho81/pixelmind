import type { Project } from '../domain/types';
import { useEditor } from '../editor/store';
import { toStorageError } from './errors';
import { createSnapshot, saveProject } from './repository';

const SAVE_DELAY = 500;
export const AUTO_SNAPSHOT_INTERVAL = 5 * 60_000;

/**
 * Saves the open project shortly after each change and at once when the page
 * is hidden. Every few minutes of editing it also keeps an automatic snapshot.
 */
export function startAutosave(onSaved?: (project: Project) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let written: Project | null = useEditor.getState().project;
  let lastSnapshot = Date.now();

  const flush = async (): Promise<void> => {
    if (timer) { clearTimeout(timer); timer = null; }
    // Read before waiting, so a project closed meanwhile still gets its last edit saved.
    const { project, gesture, saveState } = useEditor.getState();
    if (running) await running;
    if (!project || gesture || project === written || saveState !== 'pending') return;
    if (useEditor.getState().project === project) useEditor.getState().setSave('saving');
    running = (async () => {
      try {
        await saveProject(project);
        written = project;
        if (Date.now() - lastSnapshot > AUTO_SNAPSHOT_INTERVAL) {
          lastSnapshot = Date.now();
          await createSnapshot(project, 'Automatic snapshot', 'automatic');
        }
        // Edits made while writing leave the state pending for the next pass.
        if (useEditor.getState().project === project) useEditor.getState().setSave('saved');
        onSaved?.(project);
      } catch (error) {
        useEditor.getState().setSave('error', toStorageError(error).message);
      }
    })();
    await running;
    running = null;
  };

  const unsubscribe = useEditor.subscribe((state, previous) => {
    if (state.project?.id !== previous.project?.id) { written = state.project; lastSnapshot = Date.now(); return; }
    if (state.project !== written && state.saveState === 'pending' && !state.gesture) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), SAVE_DELAY);
    }
  });
  const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
  const onLeave = () => void flush();
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
  }
  return () => {
    unsubscribe();
    void flush();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onLeave);
    }
  };
}
