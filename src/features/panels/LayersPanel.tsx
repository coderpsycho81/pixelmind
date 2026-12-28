import {
  ChevronDown, ChevronRight, CreditCard, Eye, EyeOff, Image as ImageIcon, LayoutPanelTop, Lock, LockOpen, Menu, Minus, RectangleEllipsis, Search, Shapes, Square, SquareMousePointer, Type, type LucideIcon,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { ancestors, childIds } from '../../domain/tree';
import type { DesignDocument, DesignElement, ElementKind } from '../../domain/types';
import { actions, useEditor } from '../../editor/store';
import { reveal } from '../../editor/view';
import { cx } from '../../ui/controls';
import { tr, trStored, useLang } from '../../i18n';

const KIND_ICONS: Record<ElementKind, LucideIcon> = {
  container: Square, header: LayoutPanelTop, navigation: Menu, card: CreditCard, button: SquareMousePointer, input: RectangleEllipsis, image: ImageIcon, icon: Shapes, text: Type, divider: Minus,
};

interface Row { el: DesignElement; depth: number; dimmed: boolean }
type Drop = { id: string; where: 'before' | 'inside' | 'after' };

const LayerRow = memo(function LayerRow({ row, selected, focusable, open, drop, renaming, onToggle, onRename, onDrop, onDragOver }: {
  row: Row; selected: boolean; focusable: boolean; open: boolean; drop: Drop['where'] | null; renaming: boolean;
  onToggle: (id: string) => void; onRename: (id: string | null) => void; onDrop: (dragged: string) => void; onDragOver: (drop: Drop | null) => void;
}) {
  const { el, depth, dimmed } = row, name = trStored(el.name);
  useLang();
  const Icon = KIND_ICONS[el.kind];
  const cancelled = useRef(false);
  const target = (e: DragEvent): Drop['where'] => {
    const box = e.currentTarget.getBoundingClientRect(), at = (e.clientY - box.top) / box.height;
    return at < 0.28 ? 'before' : at > 0.72 ? 'after' : 'inside';
  };
  return (
    <div role="treeitem" id={`layer-${el.id}`} aria-level={depth + 1} aria-selected={selected} aria-expanded={el.children.length ? open : undefined} aria-label={`${name}${el.visible ? '' : tr(', hidden')}${el.locked ? tr(', locked') : ''}`}
      tabIndex={focusable ? 0 : -1} data-layer={el.id} draggable={!renaming}
      onClick={(e) => { useEditor.getState().select([el.id], e.shiftKey || e.ctrlKey || e.metaKey); reveal(el.rect); }}
      onDoubleClick={() => onRename(el.id)}
      onDragStart={(e) => { e.dataTransfer.setData('application/x-layer', el.id); e.dataTransfer.effectAllowed = 'move'; }}
      onDragOver={(e) => { if (!e.dataTransfer.types.includes('application/x-layer')) return; e.preventDefault(); onDragOver({ id: el.id, where: target(e) }); }}
      onDrop={(e) => { e.preventDefault(); onDrop(e.dataTransfer.getData('application/x-layer')); }}
      onDragEnd={() => onDragOver(null)}
      className={cx('group relative flex h-7 items-center gap-1 pr-1.5 text-xs select-none focus-visible:-outline-offset-2',
        selected ? 'bg-cyan-dim text-text' : 'text-soft hover:bg-hover', drop === 'inside' && 'outline outline-cyan -outline-offset-1', dimmed && 'opacity-45')}
      style={{ paddingLeft: 6 + depth * 14 }}>
      {drop && drop !== 'inside' && <span aria-hidden className={cx('absolute right-0 left-2 h-0.5 bg-cyan', drop === 'before' ? 'top-0' : 'bottom-0')} />}
      {el.children.length ? (
        <button type="button" tabIndex={-1} aria-label={open ? tr('Collapse') : tr('Expand')} onClick={(e) => { e.stopPropagation(); onToggle(el.id); }} className="text-faint hover:text-text">
          {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
        </button>
      ) : <span className="w-3.5 shrink-0" />}
      <Icon size={13} strokeWidth={1.75} aria-hidden className={cx('shrink-0', selected ? 'text-cyan' : 'text-faint')} />
      {renaming ? (
        <input autoFocus defaultValue={name} aria-label={tr('Layer name')} className="h-5 min-w-0 flex-1 rounded-xs bg-well px-1 text-text outline outline-cyan" onFocus={(e) => e.target.select()} onClick={(e) => e.stopPropagation()}
          onBlur={(e) => { if (!cancelled.current && e.target.value !== name) actions.rename(el.id, e.target.value); cancelled.current = false; onRename(null); }}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); } }} />
      ) : <span className="min-w-0 flex-1 truncate">{name}</span>}
      {([['locked', el.locked, el.locked ? Lock : LockOpen, el.locked ? 'Unlock' : 'Lock', actions.toggleLocked], ['visible', !el.visible, el.visible ? Eye : EyeOff, el.visible ? 'Hide' : 'Show', actions.toggleVisible]] as const).map(([key, active, ActionIcon, label, act]) => (
        <button key={key} type="button" tabIndex={-1} aria-label={tr(`${label} {0}`, name)} title={tr(label)} onClick={(e) => { e.stopPropagation(); act(el.id); }}
          className={cx('p-0.5 hover:text-text', active ? 'text-text' : 'text-faint opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100')}>
          <ActionIcon size={13} strokeWidth={1.75} aria-hidden />
        </button>
      ))}
    </div>
  );
});

export function LayersPanel({ doc }: { doc: DesignDocument }) {
  const selection = useEditor((s) => s.selection);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [query, setQuery] = useState('');
  const tree = useRef<HTMLDivElement>(null);

  // Opening the parents of the selection keeps canvas and list in step.
  const focus = selection[selection.length - 1];
  useEffect(() => {
    if (!focus) return;
    const parents = ancestors(doc, focus);
    setClosed((current) => (parents.some((id) => current.has(id)) ? new Set([...current].filter((id) => !parents.includes(id))) : current));
    requestAnimationFrame(() => document.getElementById(`layer-${focus}`)?.scrollIntoView({ block: 'nearest' }));
    // Only a new selection should scroll the list, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const rows = useMemo(() => {
    const result: Row[] = [];
    const needle = query.trim().toLowerCase();
    const visit = (ids: readonly string[], depth: number, dimmed: boolean) => {
      for (const id of ids) {
        const el = doc.elements[id];
        if (!el) continue;
        const faded = dimmed || !el.visible;
        if (!needle || trStored(el.name).toLowerCase().includes(needle) || el.text?.content.toLowerCase().includes(needle)) result.push({ el, depth: needle ? 0 : depth, dimmed: faded });
        if (needle || !closed.has(id)) visit(el.children, depth + 1, faded);
      }
    };
    visit(doc.rootIds, 0, false);
    return result;
  }, [closed, doc, query]);

  const toggle = (id: string) => setClosed((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const finishDrop = (dragged: string) => {
    if (drop && doc.elements[dragged]) {
      const target = doc.elements[drop.id]!;
      if (drop.where === 'inside') actions.move(dragged, target.id, target.children.length);
      else actions.move(dragged, target.parentId, childIds(doc, target.parentId).indexOf(target.id) + (drop.where === 'after' ? 1 : 0));
    }
    setDrop(null);
  };
  const go = (id: string | undefined, extend = false) => {
    if (!id) return;
    if (extend) useEditor.getState().select([...new Set([...selection, id])]);
    else useEditor.getState().select([id]);
    reveal(doc.elements[id]!.rect);
    requestAnimationFrame(() => tree.current?.querySelector<HTMLElement>(`[data-layer="${id}"]`)?.focus());
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const id = (e.target as HTMLElement).dataset.layer;
    const at = rows.findIndex((r) => r.el.id === id), el = rows[at]?.el;
    if (!el) return;
    const siblings = childIds(doc, el.parentId), index = siblings.indexOf(el.id);
    let handled = true;
    if (e.altKey && e.key === 'ArrowUp') { if (index > 0) actions.move(el.id, el.parentId, index - 1); }
    else if (e.altKey && e.key === 'ArrowDown') { if (index < siblings.length - 1) actions.move(el.id, el.parentId, index + 2); }
    else if (e.key === 'ArrowDown') go(rows[at + 1]?.el.id, e.shiftKey);
    else if (e.key === 'ArrowUp') go(rows[at - 1]?.el.id, e.shiftKey);
    else if (e.key === 'ArrowRight') { if (closed.has(el.id)) toggle(el.id); else go(el.children[0]); }
    else if (e.key === 'ArrowLeft') { if (el.children.length && !closed.has(el.id)) toggle(el.id); else go(el.parentId ?? undefined); }
    else if (e.key === 'Home') go(rows[0]?.el.id);
    else if (e.key === 'End') go(rows[rows.length - 1]?.el.id);
    else if (e.key === 'Enter' || e.key === 'F2') setRenaming(el.id);
    else if (e.key === 'Delete' || e.key === 'Backspace') { if (!selection.includes(el.id)) useEditor.getState().select([el.id]); actions.remove(); }
    else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  };

  const focusId = rows.some((r) => r.el.id === focus) ? focus : rows[0]?.el.id;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-3 py-2">
        <h2 className="text-xs font-semibold">{tr('Layers')}</h2>
        <label className="relative ml-auto w-32">
          <span className="sr-only">{tr('Filter layers')}</span>
          <Search size={12} aria-hidden className="absolute top-1/2 left-2 -translate-y-1/2 text-faint" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Filter')} className="h-6 w-full rounded-sm bg-well pr-1 pl-6 text-xs placeholder:text-faint" />
        </label>
      </div>
      <div ref={tree} role="tree" aria-label={tr('Layers')} aria-multiselectable onKeyDown={onKeyDown} className="min-h-0 flex-1 overflow-y-auto pb-4">
        {rows.map((row) => (
          <LayerRow key={row.el.id} row={row} selected={selection.includes(row.el.id)} focusable={row.el.id === focusId} open={!closed.has(row.el.id)} renaming={renaming === row.el.id}
            drop={drop?.id === row.el.id ? drop.where : null} onToggle={toggle} onRename={setRenaming} onDragOver={setDrop} onDrop={finishDrop} />
        ))}
        {rows.length === 0 && <p className="px-3 py-2 text-xs text-faint">{query ? tr('No layer matches this filter.') : tr('This page has no elements.')}</p>}
      </div>
    </div>
  );
}
