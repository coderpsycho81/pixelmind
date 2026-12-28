import { createElement, createPage, createProject, createStyle, createText } from '../src/domain/factory';
import { insertElement } from '../src/domain/tree';
import type { DesignDocument, ElementKind, Project, Rect } from '../src/domain/types';

const box = (id: string, kind: ElementKind, rect: Rect) => createElement(kind, rect, { id, name: id });

/** A page holding a card (title, button with label) and a loose picture. */
export function fixtureProject(): Project {
  const project = createProject('Fixture');
  const page = createPage('Home', { imageId: 'img-1', fileName: 'home.png', mime: 'image/png', width: 800, height: 600, byteSize: 4, sha256: null });
  let doc: DesignDocument = { ...page.design, background: '#f6f4ef' };
  doc = insertElement(doc, { ...box('card', 'card', { x: 40, y: 40, w: 300, h: 240 }), style: createStyle({ fill: '#ffffff', radius: 12, borderWidth: 1, borderColor: '#d9d4c8' }) });
  doc = insertElement(doc, { ...box('title', 'text', { x: 64, y: 64, w: 160, h: 32 }), text: createText({ role: 'heading', fontSize: 24, fontWeight: 700, lineHeight: 32, color: '#14181f' }) }, 'card');
  doc = insertElement(doc, { ...box('button', 'button', { x: 64, y: 208, w: 140, h: 48 }), style: createStyle({ fill: '#1f6b4f', radius: 8 }) }, 'card');
  doc = insertElement(doc, { ...box('label', 'text', { x: 94, y: 220, w: 80, h: 24 }), text: createText({ role: 'label', color: '#ffffff', align: 'center' }) }, 'button');
  doc = insertElement(doc, box('photo', 'image', { x: 400, y: 40, w: 360, h: 240 }));
  return { ...project, pages: [{ ...page, design: doc }], activePageId: page.id };
}

export const pngBlob = () => new Blob([Uint8Array.of(137, 80, 78, 71)], { type: 'image/png' });
