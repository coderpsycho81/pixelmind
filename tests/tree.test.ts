import { describe, expect, it } from 'vitest';
import { duplicate, groupElements, hitTest, removeElements, reparent, restack, translate, ungroup, updateElement } from '../src/domain/tree';
import { alignOffset, measureBetween, resizeRect, snapRect } from '../src/editor/geometry';
import { fixtureProject } from './fixtures';

const doc = fixtureProject().pages[0]!.design;

describe('element tree', () => {
  it('removes whole subtrees', () => {
    const next = removeElements(doc, ['card', 'label']);
    expect(Object.keys(next.elements)).toEqual(['photo']);
    expect(next.rootIds).toEqual(['photo']);
    expect(Object.keys(doc.elements)).toHaveLength(5);
  });
  it('moves children with their parent, once', () => {
    const next = translate(doc, ['card', 'title'], 10, 5);
    expect(next.elements.title!.rect).toMatchObject({ x: 74, y: 69 });
    expect(next.elements.photo).toBe(doc.elements.photo);
  });
  it('refuses to nest an element inside itself', () => {
    expect(reparent(doc, 'card', 'button', 0)).toBe(doc);
    expect(reparent(doc, 'card', 'card', 0)).toBe(doc);
  });
  it('reorders siblings by insertion index', () => {
    const next = reparent(doc, 'card', null, 2);
    expect(next.rootIds).toEqual(['photo', 'card']);
    expect(restack(next, 'card', 'back').rootIds).toEqual(['card', 'photo']);
  });
  it('groups and ungroups back to the same structure', () => {
    const { doc: grouped, groupId } = groupElements(doc, ['photo', 'card']);
    expect(grouped.rootIds).toEqual([groupId]);
    expect(grouped.elements[groupId!]!.children).toEqual(['card', 'photo']);
    expect(grouped.elements[groupId!]!.rect).toEqual({ x: 40, y: 40, w: 720, h: 240 });
    const back = ungroup(grouped, groupId!);
    expect(back.rootIds).toEqual(['card', 'photo']);
    expect(back.elements.card!.parentId).toBeNull();
  });
  it('duplicates subtrees with new ids', () => {
    const { doc: next, ids } = duplicate(doc, ['card'], 16);
    expect(Object.keys(next.elements)).toHaveLength(9);
    expect(next.elements[ids[0]!]!.children).toHaveLength(2);
    expect(next.elements[ids[0]!]!.children).not.toContain('title');
  });
  it('hits the deepest visible element', () => {
    expect(hitTest(doc, 100, 230)).toBe('label');
    expect(hitTest(updateElement(doc, 'button', { visible: false }), 100, 230)).toBe('card');
    expect(hitTest(updateElement(doc, 'card', { locked: true }), 100, 230)).toBeNull();
    expect(hitTest(doc, 790, 590)).toBeNull();
  });
});

describe('geometry', () => {
  const r = { x: 10, y: 10, w: 100, h: 50 };
  it('resizes from any handle with the opposite side fixed', () => {
    expect(resizeRect(r, 'nw', 20, 10)).toEqual({ x: 30, y: 20, w: 80, h: 40 });
    expect(resizeRect(r, 'w', 500, 0)).toEqual({ x: 109, y: 10, w: 1, h: 50 });
    expect(resizeRect(r, 'se', 100, 0, true)).toEqual({ x: 10, y: 10, w: 200, h: 100 });
  });
  it('snaps to the nearest edge and reports the guide', () => {
    const snap = snapRect(r, [{ x: 13, y: 200, w: 300, h: 20 }], 5);
    expect(snap.dx).toBe(3);
    expect(snap.dy).toBe(0);
    expect(snap.guides).toContainEqual({ axis: 'x', position: 13, from: 10, to: 220 });
    expect(snapRect(r, [{ x: 30, y: 200, w: 300, h: 20 }], 5).guides).toEqual([]);
  });
  it('measures gaps and insets', () => {
    expect(measureBetween(r, { x: 134, y: 10, w: 20, h: 50 })).toEqual([expect.objectContaining({ axis: 'x', value: 24, x0: 110, x1: 134 })]);
    expect(measureBetween({ x: 20, y: 18, w: 40, h: 20 }, r).map((m) => m.value)).toEqual([10, 50, 8, 22]);
  });
  it('aligns inside bounds', () => expect(alignOffset(r, { x: 0, y: 0, w: 200, h: 200 }, 'center')).toEqual({ dx: 40, dy: 0 }));
});
