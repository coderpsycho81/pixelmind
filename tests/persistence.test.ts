import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actions, useEditor } from '../src/editor/store';
import { startAutosave } from '../src/persistence/autosave';
import { database } from '../src/persistence/db';
import { toStorageError } from '../src/persistence/errors';
import { parseProjectFile, serializeProject } from '../src/persistence/portable';
import {
  MAX_AUTOMATIC_SNAPSHOTS, clearEverything, createSnapshot, deleteProject, duplicateProject, listProjects, listSnapshots, loadImage, loadProject, pruneImages, saveProject, saveProjectWithImages,
} from '../src/persistence/repository';
import { fixtureProject, pngBlob } from './fixtures';

const stored = async () => {
  const project = fixtureProject();
  await saveProjectWithImages(project, new Map([['img-1', pngBlob()]]));
  return project;
};

describe('repository', () => {
  beforeEach(clearEverything);

  it('round-trips projects and images', async () => {
    const project = await stored();
    expect(await loadProject(project.id)).toEqual(project);
    expect((await loadImage('img-1'))!.size).toBe(4);
    expect(await listProjects()).toMatchObject([{ name: 'Fixture', pageCount: 1, elementCount: 5 }]);
  });
  it('deletes everything that belongs to a project', async () => {
    const project = await stored();
    await createSnapshot(project, 'One', 'manual');
    await deleteProject(project.id);
    expect(await listProjects()).toEqual([]);
    expect(await loadImage('img-1')).toBeNull();
    expect(await listSnapshots(project.id)).toEqual([]);
  });
  it('gives copies their own images', async () => {
    const project = await stored();
    const copy = (await duplicateProject(project.id))!;
    await deleteProject(project.id);
    expect(copy.pages[0]!.screenshot.imageId).not.toBe('img-1');
    expect(await loadImage(copy.pages[0]!.screenshot.imageId)).not.toBeNull();
  });
  it('prunes only automatic snapshots', async () => {
    const project = await stored();
    await createSnapshot(project, 'Keep me', 'manual');
    for (let i = 0; i < MAX_AUTOMATIC_SNAPSHOTS + 3; i++) await createSnapshot(project, `Auto ${i}`, 'automatic');
    const snapshots = await listSnapshots(project.id);
    expect(snapshots.filter((s) => s.kind === 'automatic')).toHaveLength(MAX_AUTOMATIC_SNAPSHOTS);
    expect(snapshots.some((s) => s.label === 'Keep me')).toBe(true);
  });
  it('keeps images that a snapshot still needs', async () => {
    const project = await stored();
    const snapshot = await createSnapshot(project, 'Before removal', 'manual');
    const emptied = { ...project, pages: [] };
    await saveProject(emptied);
    expect(await pruneImages(emptied)).toBe(0);
    await (await database()).delete('snapshots', snapshot.id);
    expect(await pruneImages(emptied)).toBe(1);
  });
  it('explains quota errors', () => {
    expect(toStorageError(new DOMException('full', 'QuotaExceededError'))).toMatchObject({ problem: 'quota' });
    expect(toStorageError(new Error('x'))).toMatchObject({ problem: 'unknown' });
  });
});

describe('autosave', () => {
  beforeEach(clearEverything);
  it('writes edits without being asked, and flushes on stop', async () => {
    const project = await stored();
    useEditor.getState().open(project);
    const stop = startAutosave();
    actions.rename('card', 'Saved name');
    expect(useEditor.getState().saveState).toBe('pending');
    await vi.waitFor(() => expect(useEditor.getState().saveState).toBe('saved'), { timeout: 3000 });
    expect((await loadProject(project.id))!.pages[0]!.design.elements.card!.name).toBe('Saved name');
    actions.rename('card', 'Last edit');
    stop();
    await vi.waitFor(async () => expect((await loadProject(project.id))!.pages[0]!.design.elements.card!.name).toBe('Last edit'));
  });
});

describe('project files', () => {
  it('round-trips through JSON with fresh project ids', async () => {
    const project = fixtureProject();
    const text = await serializeProject(project, async () => pngBlob());
    const { project: loaded, images } = parseProjectFile(text);
    expect(loaded.id).not.toBe(project.id);
    expect(loaded.pages[0]!.design).toEqual(project.pages[0]!.design);
    expect(images.get(loaded.pages[0]!.screenshot.imageId)!.size).toBe(4);
  });
  it('rejects foreign and damaged files', async () => {
    expect(() => parseProjectFile('{nope')).toThrow('not valid JSON');
    expect(() => parseProjectFile('{"a":1}')).toThrow('not a PIXELMIND project');
    const root = JSON.parse(await serializeProject(fixtureProject(), async () => null));
    expect(() => parseProjectFile(JSON.stringify(root))).toThrow('missing or damaged');
    expect(() => parseProjectFile(JSON.stringify({ ...root, schemaVersion: 99 }))).toThrow('newer version');
  });
  it('repairs hostile values and cycles', async () => {
    const root = JSON.parse(await serializeProject(fixtureProject(), async () => pngBlob()));
    const { elements } = root.project.pages[0].design;
    elements.button.children = ['label', 'card', 'ghost'];
    elements.card.style.fill = 'url(http://example.com/x)';
    elements.card.rect.w = 'NaN';
    root.project.tokens.colors = [{ name: 'bad', value: 'expression()' }, { name: 'good', value: '#abc' }];
    const { project } = parseProjectFile(JSON.stringify(root));
    const design = project.pages[0]!.design;
    expect(design.elements.button!.children).toEqual(['label']);
    expect(design.elements.card!.style.fill).toBeNull();
    expect(design.elements.card!.rect.w).toBe(10);
    expect(project.tokens.colors.map((c) => c.value)).toEqual(['#aabbcc']);
  });
});
