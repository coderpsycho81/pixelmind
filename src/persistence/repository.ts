import { createId } from '../domain/factory';
import type { Project, ProjectSummary, Snapshot } from '../domain/types';
import { database } from './db';
import { toStorageError } from './errors';

/** Automatic snapshots kept per project; manual ones are never pruned. */
export const MAX_AUTOMATIC_SNAPSHOTS = 15;

async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw toStorageError(error);
  }
}

export const listProjects = (): Promise<ProjectSummary[]> => guarded(async () => {
  const db = await database();
  const projects = await db.getAll('projects');
  const summaries = await Promise.all(projects.map(async (p) => ({
    id: p.id, name: p.name, updatedAt: p.updatedAt, isSample: p.isSample, pageCount: p.pages.length,
    elementCount: p.pages.reduce((n, page) => n + Object.keys(page.design.elements).length, 0),
    thumbnail: (await db.get('thumbnails', p.id)) ?? null,
  })));
  return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
});

export const loadProject = (id: string): Promise<Project | null> => guarded(async () => (await (await database()).get('projects', id)) ?? null);

export const saveProject = (project: Project): Promise<void> => guarded(async () => { await (await database()).put('projects', project); });

/** Stores a project together with its images so a failure leaves neither behind. */
export const saveProjectWithImages = (project: Project, images: Map<string, Blob>): Promise<void> => guarded(async () => {
  const tx = (await database()).transaction(['projects', 'images'], 'readwrite');
  try {
    for (const [id, blob] of images) void tx.objectStore('images').put({ id, projectId: project.id, blob }).catch(() => {});
    void tx.objectStore('projects').put(project).catch(() => {});
  } catch (error) {
    tx.abort();
    await tx.done.catch(() => {});
    throw error;
  }
  await tx.done;
});

export const loadImage = (id: string): Promise<Blob | null> => guarded(async () => (await (await database()).get('images', id))?.blob ?? null);

export const saveThumbnail = (projectId: string, blob: Blob): Promise<void> => guarded(async () => { await (await database()).put('thumbnails', blob, projectId); });

export const deleteProject = (id: string): Promise<void> => guarded(async () => {
  const tx = (await database()).transaction(['projects', 'images', 'thumbnails', 'snapshots'], 'readwrite');
  void tx.objectStore('projects').delete(id);
  void tx.objectStore('thumbnails').delete(id);
  for (const name of ['images', 'snapshots'] as const) {
    const store = tx.objectStore(name);
    for (const key of await store.index('projectId').getAllKeys(id)) void store.delete(key);
  }
  await tx.done;
});

export const duplicateProject = (id: string): Promise<Project | null> => guarded(async () => {
  const source = await loadProject(id);
  if (!source) return null;
  const images = new Map<string, Blob>();
  const now = Date.now();
  const copy: Project = { ...source, id: createId(), name: `${source.name} copy`, createdAt: now, updatedAt: now, isSample: false };
  copy.pages = await Promise.all(source.pages.map(async (page) => {
    const blob = await loadImage(page.screenshot.imageId);
    const imageId = createId();
    if (blob) images.set(imageId, blob);
    return { ...page, screenshot: { ...page.screenshot, imageId } };
  }));
  await saveProjectWithImages(copy, images);
  const thumbnail = await (await database()).get('thumbnails', id);
  if (thumbnail) await saveThumbnail(copy.id, thumbnail);
  return copy;
});

export const listSnapshots = (projectId: string): Promise<Snapshot[]> => guarded(async () => (
  await (await database()).getAllFromIndex('snapshots', 'projectId', projectId)).sort((a, b) => b.createdAt - a.createdAt));

export const createSnapshot = (project: Project, label: string, kind: Snapshot['kind']): Promise<Snapshot> => guarded(async () => {
  const snapshot: Snapshot = { id: createId(), projectId: project.id, label, kind, createdAt: Date.now(), project };
  const db = await database();
  await db.put('snapshots', snapshot);
  const automatic = (await listSnapshots(project.id)).filter((s) => s.kind === 'automatic');
  await Promise.all(automatic.slice(MAX_AUTOMATIC_SNAPSHOTS).map((s) => db.delete('snapshots', s.id)));
  return snapshot;
});

export const deleteSnapshot = (id: string): Promise<void> => guarded(async () => { await (await database()).delete('snapshots', id); });

/** Removes images that neither the project nor any of its snapshots still uses. */
export const pruneImages = (project: Project): Promise<number> => guarded(async () => {
  const db = await database();
  const used = new Set([project, ...(await listSnapshots(project.id)).map((s) => s.project)].flatMap((p) => p.pages.map((page) => page.screenshot.imageId)));
  const orphans = (await db.getAllKeysFromIndex('images', 'projectId', project.id)).filter((key) => !used.has(key));
  await Promise.all(orphans.map((key) => db.delete('images', key)));
  return orphans.length;
});

export const clearEverything = (): Promise<void> => guarded(async () => {
  const db = await database();
  const stores = ['projects', 'images', 'thumbnails', 'snapshots'] as const;
  const tx = db.transaction(stores, 'readwrite');
  await Promise.all(stores.map((name) => tx.objectStore(name).clear()));
  await tx.done;
});

export interface StorageStatus { used: number; quota: number; persisted: boolean }

export async function storageStatus(): Promise<StorageStatus | null> {
  if (!navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  return { used: usage, quota, persisted: (await navigator.storage.persisted?.()) ?? false };
}
