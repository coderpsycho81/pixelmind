import { useEffect } from 'react';
import { topLevel } from '../../domain/tree';
import { actions, activePage, currentDesign, useEditor } from '../../editor/store';
import { fitPage, useView, zoomAt } from '../../editor/view';

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = mac ? '⌘' : 'Ctrl';

export const SHORTCUTS: [string, [string, string][]][] = [
  ['Tools', [['V', 'Select'], ['H, or hold Space', 'Pan'], ['R', 'Draw an element'], ['W', 'Smart pick from pixels'], ['M', 'Pixel ruler']]],
  ['View', [[`${MOD} + wheel`, 'Zoom'], ['0', 'Fit page width'], ['1', 'Zoom to 100%'], ['+ / −', 'Zoom in or out'], ['O', 'Show or hide outlines'], ['S', 'Next view: source, blend, design']]],
  ['Edit', [[`${MOD} Z`, 'Undo'], [`${MOD} Shift Z`, 'Redo'], ['Arrows', 'Move by 1px, with Shift by 10px'], [`${MOD} D`, 'Duplicate'], [`${MOD} G`, 'Group'], [`${MOD} Shift G`, 'Ungroup'], ['[ and ]', 'Send backward, bring forward'], ['Delete', 'Delete'], [`${MOD} A`, 'Select everything'], ['Esc', 'Clear selection or cancel a drag']]],
  ['While dragging', [['Alt', 'Turn snapping off'], ['Shift', 'Keep to one axis, or keep proportions']]],
];

/** `canvas` limits element and view keys to the canvas; undo works in every view. */
export function useShortcuts(canvas: boolean, openHelp: () => void): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (document.querySelector('dialog[open]') || target.closest('input, textarea, select, [contenteditable]')) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
      const editor = useEditor.getState(), view = useView.getState();
      const run = (work: () => void) => { e.preventDefault(); work(); };
      if (mod && key === 'z') return run(e.shiftKey ? editor.redo : editor.undo);
      if (mod && key === 'y') return run(editor.redo);
      if (e.key === '?') return run(openHelp);
      if (!canvas) return;
      if (mod) {
        if (key === 'd') run(actions.duplicate);
        else if (key === 'g') run(e.shiftKey ? actions.ungroup : actions.group);
        else if (key === 'a') run(() => { const doc = currentDesign(); if (doc) editor.select(topLevel(doc, doc.rootIds)); });
        return;
      }
      if (e.altKey) return;
      const onButton = Boolean(target.closest('button, a'));
      const step = e.shiftKey ? 10 : 1;
      switch (e.key) {
        case 'ArrowLeft': return run(() => actions.nudge(-step, 0));
        case 'ArrowRight': return run(() => actions.nudge(step, 0));
        case 'ArrowUp': return run(() => actions.nudge(0, -step));
        case 'ArrowDown': return run(() => actions.nudge(0, step));
        case 'Delete': case 'Backspace': return run(actions.remove);
        case 'Escape': if (view.tool !== 'select') view.set({ tool: 'select' }); else editor.select([]); return;
        case '[': return run(() => actions.restack('backward'));
        case ']': return run(() => actions.restack('forward'));
        case '+': case '=': return run(() => zoomAt(1.25));
        case '-': return run(() => zoomAt(0.8));
        case '0': return run(() => { const page = activePage(editor.project); if (page) fitPage(page.design.width, page.design.height); });
        case '1': return run(() => zoomAt(1 / view.zoom));
      }
      if (onButton && e.key === ' ') return;
      const tool = ({ v: 'select', h: 'pan', r: 'draw', w: 'pick', m: 'measure' } as const)[key];
      if (tool) run(() => view.set({ tool }));
      else if (key === 's') run(() => view.set({ layer: ({ source: 'blend', blend: 'design', design: 'source' } as const)[view.layer] }));
      else if (key === 'o') run(() => view.set({ outlines: !view.outlines }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canvas, openHelp]);
}
