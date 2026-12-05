import React from 'react';
import { Icon } from '../icons/Icon.jsx';

let _uid = 0;
export function useFieldId(id) {
  const ref = React.useRef(null);
  if (ref.current == null) ref.current = id || 'do-f-' + (++_uid);
  return ref.current;
}

export function FieldShell({ id, label, required, hint, error, className = '', style, children }) {
  return (
    <div className={('do-field ' + className).trim()} style={style}>
      {label && <label className="do-field__label" htmlFor={id}>{label}{required && <span className="do-field__req">*</span>}</label>}
      {children}
      {error ? <span className="do-field__error" id={id + '-msg'}>{error}</span> : hint ? <span className="do-field__hint" id={id + '-msg'}>{hint}</span> : null}
    </div>
  );
}

export function Input({ id, label, hint, error, required, size = 'md', icon, prefix, suffix, pill = false, filled = false, disabled, className = '', style, ...rest }) {
  const fid = useFieldId(id);
  const cls = ['do-control', 'do-control--' + size, pill && 'do-control--pill', filled && 'do-control--filled', error && 'is-error', disabled && 'is-disabled'].filter(Boolean).join(' ');
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={className} style={style}>
      <div className={cls}>
        {icon && <span className="do-control__icon">{typeof icon === 'string' ? <Icon name={icon} size={16} /> : icon}</span>}
        {prefix && <span className="do-control__prefix">{prefix}</span>}
        <input id={fid} disabled={disabled} required={required} aria-invalid={!!error || undefined} aria-describedby={error || hint ? fid + '-msg' : undefined} {...rest} />
        {suffix && <span className="do-control__suffix">{suffix}</span>}
      </div>
    </FieldShell>
  );
}
