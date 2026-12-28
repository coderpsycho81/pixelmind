import { useState } from 'react';
import { SelectField, TextField } from '../../ui/controls';
import { FONT_CHOICES } from './fonts';
import { tr } from '../../i18n';

const CUSTOM = '__custom';

export function FontField({ value, known, onChange, showLabel = true }: { value: string; known: boolean; onChange: (family: string) => void; showLabel?: boolean }) {
  const listed = FONT_CHOICES.some((f) => f.value === value);
  const [custom, setCustom] = useState(!listed);
  return (
    <div className="flex flex-col gap-2">
      <SelectField label={tr('Font family')} showLabel={showLabel} value={custom || !listed ? CUSTOM : known ? value : ''}
        options={[...(known ? [] : [{ value: '', label: tr('Unknown, using system font') }]), ...FONT_CHOICES.map((f) => ({ ...f, label: tr(f.label) })), { value: CUSTOM, label: tr('Other…') }]}
        onChange={(v) => { if (v === CUSTOM) setCustom(true); else if (v) { setCustom(false); onChange(v); } }} />
      {(custom || !listed) && <TextField label={tr('CSS font stack')} value={listed ? '' : value} placeholder={tr('Inter, sans-serif')} onCommit={(v) => { if (v.trim()) onChange(v.trim()); }} />}
    </div>
  );
}
