import { Camera, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { timeAgo } from '../../app/download';
import type { Snapshot } from '../../domain/types';
import { useEditor } from '../../editor/store';
import { createSnapshot, deleteSnapshot, listSnapshots } from '../../persistence/repository';
import { Button, IconButton, Modal, cx } from '../../ui/controls';
import { toast, toastError } from '../../ui/toast';
import { tr, trStored } from '../../i18n';

export function HistoryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { project, past, future } = useEditor();
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null);
  const [label, setLabel] = useState('');
  const projectId = project?.id;
  const refresh = useCallback(async () => {
    if (!projectId) return;
    try { setSnapshots(await listSnapshots(projectId)); } catch (error) { toastError(error); setSnapshots([]); }
  }, [projectId]);
  useEffect(() => { if (open) void refresh(); }, [open, refresh]);
  if (!project) return null;

  const attempt = async (work: () => Promise<void>) => { try { await work(); } catch (error) { toastError(error); } await refresh(); };
  const save = () => attempt(async () => { await createSnapshot(project, label.trim() || 'Snapshot', 'manual'); setLabel(''); toast(tr('Snapshot saved')); });
  const restore = (snapshot: Snapshot) => attempt(async () => {
    await createSnapshot(project, `Before restoring “${snapshot.label}”`, 'automatic');
    useEditor.getState().commit('Restore snapshot', (current) => ({ ...snapshot.project, id: current.id, createdAt: current.createdAt }));
    toast(tr('Snapshot restored. Undo takes you back.'));
    onClose();
  });
  const steps = [...past.map((e, i) => ({ label: e.label, offset: past.length - i, done: true })), ...future.map((e, i) => ({ label: e.label, offset: -(i + 1), done: false }))].reverse().slice(0, 60);
  const jump = (offset: number) => {
    const { undo, redo } = useEditor.getState();
    for (let i = 0; i < Math.abs(offset); i++) (offset > 0 ? undo : redo)();
  };

  return (
    <Modal open={open} onClose={onClose} title={tr('Project history')} width="max-w-3xl">
      <div className="grid gap-8 md:grid-cols-2">
        <section>
          <h3 className="font-semibold">{tr('Snapshots')}</h3>
          <p className="mt-1 text-xs text-faint">{tr('Full copies kept in this browser. Automatic ones are taken every few minutes while you edit; the latest 15 are kept.')}</p>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <input aria-label={tr('Snapshot name')} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={tr('Name, such as “Before cleanup”')} maxLength={80} className="h-8 min-w-0 flex-1 rounded-sm bg-well px-2 text-xs placeholder:text-faint" />
            <Button type="submit" icon={Camera}>{tr('Save')}</Button>
          </form>
          <ul className="mt-3 flex flex-col">
            {snapshots?.map((s) => (
              <li key={s.id} className="flex items-center gap-1 border-b border-line py-2">
                <div className="min-w-0 flex-1"><p className="truncate text-xs">{trStored(trStored(s.label))}</p><p className="text-2xs text-faint">{timeAgo(s.createdAt)}{s.kind === 'automatic' && tr(', automatic')}</p></div>
                <IconButton size="sm" icon={RotateCcw} label={tr('Restore {0}', trStored(s.label))} onClick={() => void restore(s)} />
                <IconButton size="sm" icon={Trash2} label={tr('Delete snapshot {0}', trStored(s.label))} onClick={() => void attempt(() => deleteSnapshot(s.id))} />
              </li>
            ))}
            {snapshots?.length === 0 && <li className="py-3 text-xs text-faint">{tr('No snapshots yet.')}</li>}
          </ul>
        </section>
        <section>
          <h3 className="font-semibold">{tr('Steps in this session')}</h3>
          <p className="mt-1 text-xs text-faint">{tr('Newest first. Pick a step to go back to just before it. Steps are cleared when you close the project.')}</p>
          <ul className="mt-3 flex flex-col">
            {steps.map((step) => (
              <li key={step.offset}><button type="button" onClick={() => jump(step.offset)} className={cx('w-full rounded-sm px-2 py-1 text-left text-xs hover:bg-hover', !step.done && 'text-faint line-through')}>{trStored(step.label)}<span className="sr-only">{step.done ? tr(', undo to here') : tr(', redo to here')}</span></button></li>
            ))}
            {steps.length === 0 && <li className="py-2 text-xs text-faint">{tr('Your edits will show up here.')}</li>}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
