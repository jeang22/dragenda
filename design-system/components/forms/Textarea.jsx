import React from 'react';
import { FieldShell, useFieldId } from './Input.jsx';

export function Textarea({ id, label, hint, error, required, rows = 4, disabled, className = '', style, ...rest }) {
  const fid = useFieldId(id);
  const cls = ['do-control', 'do-control--textarea', error && 'is-error', disabled && 'is-disabled'].filter(Boolean).join(' ');
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={className} style={style}>
      <div className={cls}>
        <textarea id={fid} rows={rows} disabled={disabled} required={required} aria-invalid={!!error || undefined} {...rest} />
      </div>
    </FieldShell>
  );
}
