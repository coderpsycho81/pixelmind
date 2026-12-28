import { useEffect, useState } from 'react';
import type { Page, TokenSet } from '../domain/types';
import { BASE_CSS, exportPage, htmlDocument, tokensToCss, type ExportOptions } from '../export/html';
import { cropToBlob } from '../render/images';
import { useBitmap } from './usePage';

/** Runs the real exporter and swaps asset paths for local blob addresses. */
export function usePreviewDocument(page: Page, tokens: TokenSet, unreadText: ExportOptions['unreadText']): string | null {
  const { bitmap, missing } = useBitmap(page.screenshot.imageId);
  const [doc, setDoc] = useState<string | null>(null);
  useEffect(() => {
    if (!bitmap && !missing) return;
    let live = true;
    const urls: string[] = [];
    const timer = setTimeout(async () => {
      const result = exportPage(page, tokens, { unreadText });
      let { html } = result;
      for (const asset of result.assets) {
        const el = page.design.elements[asset.elementId];
        if (!bitmap || !el) continue;
        const url = URL.createObjectURL(await cropToBlob(bitmap, el.evidence.rect));
        if (!live) { URL.revokeObjectURL(url); return; }
        urls.push(url);
        html = html.replace(`src="${asset.path}"`, `src="${url}"`);
      }
      if (live) setDoc(htmlDocument(page.name, html, `<style>${tokensToCss(tokens)}${BASE_CSS}${result.css}</style>`));
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
      // The previous document stays visible until the next one loads.
      setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 2000);
    };
  }, [bitmap, missing, page, tokens, unreadText]);
  return doc;
}
