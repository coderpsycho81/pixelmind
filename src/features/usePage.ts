import { useEffect, useState } from 'react';
import type { Page } from '../domain/types';
import { activePage, useEditor } from '../editor/store';
import { getBitmap } from '../render/images';

export const useActivePage = (): Page | null => useEditor((s) => activePage(s.project));

/** Decoded screenshot of a page; `missing` when the stored image is gone. */
export function useBitmap(imageId: string | undefined): { bitmap: ImageBitmap | null; missing: boolean } {
  const [state, setState] = useState<{ id: string; bitmap: ImageBitmap | null; missing: boolean } | null>(null);
  useEffect(() => {
    if (!imageId) return;
    let current = true;
    getBitmap(imageId)
      .then((bitmap) => { if (current) setState({ id: imageId, bitmap, missing: !bitmap }); })
      .catch(() => { if (current) setState({ id: imageId, bitmap: null, missing: true }); });
    return () => { current = false; };
  }, [imageId]);
  return state && state.id === imageId ? state : { bitmap: null, missing: false };
}
