import { beforeEach, describe, expect, it } from 'vitest';
import { actions, currentDesign, useEditor } from '../src/editor/store';
import { fixtureProject } from './fixtures';

const store = () => useEditor.getState();
const el = (id: string) => currentDesign()!.elements[id]!;

describe('editor store', () => {
  beforeEach(() => store().open(fixtureProject()));

  it('undoes and redoes edits', () => {
    actions.style(['card'], { radius: 20 });
    actions.rename('card', 'Offer');
    store().undo();
    expect(el('card')).toMatchObject({ name: 'card', style: { radius: 20 } });
    store().undo();
    expect(el('card').style.radius).toBe(12);
    store().redo();
    store().redo();
    expect(el('card').name).toBe('Offer');
  });
  it('drops the redo branch after a new edit', () => {
    actions.rename('card', 'A');
    store().undo();
    actions.rename('card', 'B');
    expect(store().future).toHaveLength(0);
  });
  it('merges rapid nudges into one step', () => {
    store().select(['card']);
    actions.nudge(1, 0);
    actions.nudge(1, 0);
    actions.nudge(10, 0);
    expect(el('card').rect.x).toBe(52);
    expect(store().past).toHaveLength(1);
  });
  it('records a drag as one step and can cancel it', () => {
    store().beginGesture();
    store().previewGesture((doc) => ({ ...doc, background: '#000000' }));
    store().previewGesture((doc) => ({ ...doc, background: '#111111' }));
    store().endGesture('Drag');
    expect(store().past).toHaveLength(1);
    store().beginGesture();
    store().previewGesture((doc) => ({ ...doc, background: '#222222' }));
    store().cancelGesture();
    expect(currentDesign()!.background).toBe('#111111');
    expect(store().past).toHaveLength(1);
  });
  it('leaves locked elements alone', () => {
    actions.toggleLocked('card');
    store().select(['title']);
    actions.nudge(5, 5);
    actions.remove();
    expect(el('title').rect.x).toBe(64);
  });
  it('clears deleted elements from the selection', () => {
    store().select(['photo']);
    actions.remove();
    expect(store().selection).toEqual([]);
    store().undo();
    expect(el('photo')).toBeDefined();
  });
  it('files drawn elements under the box that holds them', () => {
    actions.draw('text', { x: 70, y: 110, w: 100, h: 20 });
    const id = store().selection[0]!;
    expect(el(id).parentId).toBe('card');
    expect(el(id).evidence.origin).toBe('manual');
  });
  it('moves children when geometry is typed in', () => {
    actions.setRect('card', { x: 0, w: 500 });
    expect(el('card').rect).toMatchObject({ x: 0, w: 500 });
    expect(el('title').rect.x).toBe(24);
  });
  it('distributes evenly', () => {
    for (const x of [0, 30, 200]) actions.draw('icon', { x, y: 400, w: 20, h: 20 });
    const ids = Object.values(currentDesign()!.elements).filter((e) => e.kind === 'icon').map((e) => e.id);
    store().select(ids);
    actions.distribute('x');
    expect(ids.map((id) => el(id).rect.x)).toEqual([0, 100, 200]);
  });
});
