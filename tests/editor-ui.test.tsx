// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasView } from '../src/features/canvas/CanvasView';
import { useShortcuts } from '../src/features/canvas/shortcuts';
import { useActivePage } from '../src/features/usePage';
import { currentDesign, useEditor } from '../src/editor/store';
import { useView } from '../src/editor/view';
import { fixtureProject } from './fixtures';

function Editor() {
  useShortcuts(true, () => {});
  const page = useActivePage();
  return page && <CanvasView page={page} />;
}

const element = (id: string) => currentDesign()!.elements[id];
const selection = () => useEditor.getState().selection;
const surface = () => screen.getByRole('application');
const layer = (name: RegExp | string) => screen.getByRole('treeitem', { name });

/** Presses, moves in two steps and releases, in page coordinates (zoom is 1, pan is 0). */
function drag(from: [number, number], to: [number, number], options: { target?: Element; altKey?: boolean; shiftKey?: boolean; release?: boolean } = {}) {
  const { target = surface(), release = true, ...keys } = options;
  const at = ([clientX, clientY]: [number, number]) => ({ clientX, clientY, pointerId: 1, button: 0, ...keys });
  fireEvent.pointerDown(target, at(from));
  fireEvent.pointerMove(surface(), at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]));
  fireEvent.pointerMove(surface(), at(to));
  if (release) fireEvent.pointerUp(surface(), at(to));
}

beforeAll(() => {
  // The test page has no layout, drawing or pointer capture.
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

beforeEach(() => {
  useEditor.getState().open(fixtureProject());
  useView.getState().set({ zoom: 1, panX: 0, panY: 0, width: 0, height: 0, tool: 'select', snapping: true, layer: 'design', outlines: true });
  render(<Editor />);
});
afterEach(cleanup);

describe('canvas', () => {
  it('selects the innermost element under the pointer and clears on empty space', () => {
    drag([100, 80], [100, 80]);
    expect(selection()).toEqual(['title']);
    expect(layer('title').getAttribute('aria-selected')).toBe('true');
    drag([700, 500], [700, 500]);
    expect(selection()).toEqual([]);
  });
  it('moves an element with its children in one undo step', () => {
    act(() => useEditor.getState().select(['card']));
    drag([300, 150], [317, 181], { altKey: true });
    expect(element('card')!.rect).toMatchObject({ x: 57, y: 71 });
    expect(element('label')!.rect).toMatchObject({ x: 111, y: 251 });
    fireEvent.keyDown(surface(), { key: 'z', ctrlKey: true });
    expect(element('card')!.rect).toMatchObject({ x: 40, y: 40 });
    fireEvent.keyDown(surface(), { key: 'z', ctrlKey: true, shiftKey: true });
    expect(element('card')!.rect).toMatchObject({ x: 57, y: 71 });
  });
  it('snaps to a neighbouring edge while dragging', () => {
    drag([500, 200], [503, 203], { release: false });
    fireEvent.pointerMove(surface(), { clientX: 543, clientY: 204, pointerId: 1 });
    expect(element('photo')!.rect.y).toBe(40);
    fireEvent.pointerUp(surface(), { clientX: 543, clientY: 204, pointerId: 1 });
  });
  it('resizes from a handle', () => {
    act(() => useEditor.getState().select(['photo']));
    drag([760, 280], [700, 251], { target: document.querySelector('[data-handle="se"]')!, altKey: true });
    expect(element('photo')!.rect).toEqual({ x: 400, y: 40, w: 300, h: 211 });
  });
  it('drops a drag when Escape is pressed', () => {
    drag([500, 200], [560, 260], { release: false });
    fireEvent.keyDown(surface(), { key: 'Escape' });
    expect(element('photo')!.rect).toMatchObject({ x: 400, y: 40 });
    expect(useEditor.getState().past).toHaveLength(0);
  });
  it('does not move locked elements', () => {
    act(() => useEditor.getState().select(['photo']));
    fireEvent.click(screen.getByRole('button', { name: 'Lock photo' }));
    drag([500, 200], [560, 260]);
    expect(element('photo')!.rect).toMatchObject({ x: 400, y: 40 });
  });
  it('selects enclosed elements with a marquee', () => {
    drag([390, 20], [790, 300]);
    expect(selection()).toEqual(['photo']);
  });
  it('draws a new element and returns to the select tool', () => {
    fireEvent.click(screen.getByRole('button', { name: /^Draw element/ }));
    drag([400, 320], [520, 380]);
    const added = element(selection()[0]!)!;
    expect(added.rect).toEqual({ x: 400, y: 320, w: 120, h: 60 });
    expect(added.evidence.origin).toBe('manual');
    expect(useView.getState().tool).toBe('select');
  });
  it('shows the gap between two selected elements', () => {
    act(() => useEditor.getState().select(['card', 'photo']));
    expect(within(surface()).getByText('60')).toBeTruthy();
  });
});

describe('keyboard', () => {
  it('nudges, duplicates and deletes', () => {
    act(() => useEditor.getState().select(['photo']));
    fireEvent.keyDown(surface(), { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(surface(), { key: 'ArrowDown' });
    expect(element('photo')!.rect).toMatchObject({ x: 410, y: 41 });
    fireEvent.keyDown(surface(), { key: 'd', ctrlKey: true });
    const copy = selection()[0]!;
    expect(copy).not.toBe('photo');
    fireEvent.keyDown(surface(), { key: 'Delete' });
    expect(element(copy)).toBeUndefined();
    expect(element('photo')).toBeTruthy();
  });
  it('leaves typing alone', () => {
    act(() => useEditor.getState().select(['title']));
    fireEvent.keyDown(screen.getByLabelText('Wording'), { key: 'Backspace' });
    expect(element('title')).toBeTruthy();
  });
  it('switches tools', () => {
    fireEvent.keyDown(surface(), { key: 'm' });
    expect(screen.getByRole('button', { name: /^Pixel ruler/ }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('layers panel', () => {
  it('walks the tree without nudging the selection', () => {
    act(() => useEditor.getState().select(['card']));
    const before = element('card')!.rect;
    fireEvent.keyDown(layer('card'), { key: 'ArrowDown' });
    expect(selection()).toHaveLength(1);
    expect(selection()).not.toEqual(['card']);
    expect(element('card')!.rect).toEqual(before);
  });
  it('renames on Enter and keeps the name on Escape', () => {
    fireEvent.keyDown(layer('photo'), { key: 'F2' });
    fireEvent.change(screen.getByLabelText('Layer name'), { target: { value: 'Hero picture' } });
    fireEvent.keyDown(screen.getByLabelText('Layer name'), { key: 'Enter' });
    expect(element('photo')!.name).toBe('Hero picture');
    fireEvent.doubleClick(layer('Hero picture'));
    fireEvent.change(screen.getByLabelText('Layer name'), { target: { value: 'Nope' } });
    fireEvent.keyDown(screen.getByLabelText('Layer name'), { key: 'Escape' });
    expect(element('photo')!.name).toBe('Hero picture');
  });
  it('hides, collapses and filters', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Hide photo' }));
    expect(element('photo')!.visible).toBe(false);
    fireEvent.click(within(layer('card')).getByRole('button', { name: 'Collapse' }));
    expect(screen.queryByRole('treeitem', { name: 'title' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Filter layers'), { target: { value: 'lab' } });
    expect(screen.getAllByRole('treeitem').map((row) => row.getAttribute('aria-label'))).toEqual(['label']);
  });
});

describe('inspector', () => {
  it('edits geometry and moves children along', () => {
    act(() => useEditor.getState().select(['card']));
    const field = within(screen.getByRole('complementary', { name: 'Inspector' })).getByLabelText('X');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '100' } });
    fireEvent.blur(field);
    expect(element('card')!.rect.x).toBe(100);
    expect(element('title')!.rect.x).toBe(124);
  });
  it('stores typed wording', () => {
    act(() => useEditor.getState().select(['title']));
    fireEvent.change(screen.getByLabelText('Wording'), { target: { value: 'Oak table' } });
    expect(element('title')!.text!.content).toBe('Oak table');
  });
});
