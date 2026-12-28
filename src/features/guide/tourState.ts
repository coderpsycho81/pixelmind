import { create } from 'zustand';
import { navigate } from '../../app/router';

const KEY = 'pixelmind.intro';

/** `requested` asks the dashboard to open the sample; `step` is the running tour inside a project. */
export const useTour = create<{ requested: boolean; step: number | null }>()(() => ({ requested: false, step: null }));

export function introSeen(): boolean {
  // Without storage the welcome would come back on every visit, so it stays away.
  try { return localStorage.getItem(KEY) !== null; } catch { return true; }
}

export function markIntroSeen(): void {
  try { localStorage.setItem(KEY, '1'); } catch { /* Nothing to remember it with. */ }
}

export function requestTour(): void {
  markIntroSeen();
  useTour.setState({ requested: true });
  navigate('#/');
}

export const startTour = () => { markIntroSeen(); useTour.setState({ requested: false, step: 0 }); };
export const stopTour = () => useTour.setState({ requested: false, step: null });
