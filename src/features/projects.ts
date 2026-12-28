import { analyzeImage } from '../analysis/client';
import { computeMetrics } from '../analysis/metrics';
import type { Progress } from '../analysis/pipeline';
import { createId, createPage, createProject } from '../domain/factory';
import { deriveTokens } from '../domain/tokens';
import type { Page, Project, ScreenshotMeta } from '../domain/types';
import { activePage, useEditor } from '../editor/store';
import { serializeProject } from '../persistence/portable';
import { createSnapshot, loadImage, loadProject, saveProjectWithImages, saveThumbnail } from '../persistence/repository';
import { makeThumbnail, toBlob } from '../render/images';
import { applyWording, drawSamplePages } from '../sample/artwork';

export type ProgressHandler = (progress: Progress) => void;

async function sha256(blob: Blob): Promise<string | null> {
  if (!crypto.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Metadata for a prepared screenshot. The hash detects pages imported twice. */
export async function describeScreenshot(blob: Blob, fileName: string, width: number, height: number): Promise<ScreenshotMeta> {
  return { imageId: createId(), fileName, mime: blob.type, width, height, byteSize: blob.size, sha256: await sha256(blob) };
}

async function analysedPage(name: string, meta: ScreenshotMeta, blob: Blob, onProgress: ProgressHandler, signal: AbortSignal): Promise<Page> {
  const { analysis, design } = await analyzeImage(blob, onProgress, signal);
  return { ...createPage(name, meta), analysis, design };
}

async function refreshThumbnail(projectId: string, blob: Blob): Promise<void> {
  const bitmap = await createImageBitmap(blob);
  await saveThumbnail(projectId, await makeThumbnail(bitmap));
  bitmap.close();
}

export interface PreparedImage { blob: Blob; fileName: string; width: number; height: number }

export const pageNameFrom = (fileName: string) => fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, 60) || 'Page';

/** Analyses an image and stores it as a new project or as another page of an existing one. */
export async function importScreenshot(image: PreparedImage, target: { projectId: string | null; name: string }, onProgress: ProgressHandler, signal: AbortSignal): Promise<Project> {
  const existing = target.projectId ? await loadProject(target.projectId) : null;
  if (target.projectId && !existing) throw new Error('The project you are adding to no longer exists.');
  const meta = await describeScreenshot(image.blob, image.fileName, image.width, image.height);
  const page = await analysedPage(existing ? target.name : pageNameFrom(image.fileName), meta, image.blob, onProgress, signal);
  const base = existing ?? createProject(target.name);
  const pages = [...base.pages, page];
  const project: Project = {
    ...base, pages, activePageId: page.id, updatedAt: Date.now(),
    tokens: existing && base.tokens.colors.length ? base.tokens : deriveTokens(pages),
  };
  await saveProjectWithImages(project, new Map([[meta.imageId, image.blob]]));
  if (!existing) await refreshThumbnail(project.id, image.blob);
  return project;
}

export async function createSampleProject(onProgress: ProgressHandler, signal: AbortSignal): Promise<Project> {
  const drawn = drawSamplePages();
  const project = createProject('Harrow & Pine (sample)', true);
  const images = new Map<string, Blob>();
  for (const [i, sample] of drawn.entries()) {
    const blob = await toBlob(sample.canvas);
    const meta = await describeScreenshot(blob, `${sample.name.toLowerCase()}.png`, sample.canvas.width, sample.canvas.height);
    const page = await analysedPage(sample.name, meta, blob, (p) => onProgress({ ...p, stage: `${sample.name}: ${p.stage}`, value: (i + p.value) / drawn.length }), signal);
    images.set(meta.imageId, blob);
    project.pages.push({ ...page, design: applyWording(page.design, sample.wording) });
  }
  project.activePageId = project.pages[0]!.id;
  project.tokens = deriveTokens(project.pages);
  await saveProjectWithImages(project, images);
  await refreshThumbnail(project.id, images.get(project.pages[0]!.screenshot.imageId)!);
  return project;
}

/** Runs detection again on the active page. The previous state is kept as a snapshot and in undo history. */
export async function reanalyseActivePage(onProgress: ProgressHandler, signal: AbortSignal): Promise<void> {
  const { project } = useEditor.getState();
  const page = activePage(project);
  if (!project || !page) return;
  const blob = await loadImage(page.screenshot.imageId);
  if (!blob) throw new Error('The stored screenshot is missing, so this page cannot be analysed again.');
  const { analysis, design } = await analyzeImage(blob, onProgress, signal);
  await createSnapshot(project, `Before re-analysing ${page.name}`, 'automatic');
  useEditor.getState().commit('Re-analyse page', (p) => ({ ...p, pages: p.pages.map((q) => (q.id === page.id ? { ...q, analysis, design } : q)) }));
}

/** Metrics recomputed from the edited design, so reports reflect manual corrections. */
export const liveMetrics = (page: Page) => (page.analysis ? computeMetrics(page.design, page.analysis.heat) : null);

export const projectFile = (project: Project) => serializeProject(project, loadImage);
