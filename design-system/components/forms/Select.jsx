import React from 'react';
import { Icon } from '../icons/Icon.jsx';
import { FieldShell, useFieldId } from './Input.jsx';

export function Select({ id, label, hint, error, required, size = 'md', icon, prefix, pill = false, options = [], placeholder, disabled, className = '', style, children, ...rest }) {
  const fid = useFieldId(id);
  const cls = ['do-control', 'do-control--' + size, pill && 'do-control--pill', error && 'is-error', disabled && 'is-disabled'].filter(Boolean).join(' ');
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={className} style={style}>
      <div className={cls}>
        {icon && <span className="do-control__icon">{typeof icon === 'string' ? <Icon name={icon} size={16} /> : icon}</span>}
        {prefix && <span className="do-control__prefix">{prefix}</span>}
        <select id={fid} disabled={disabled} required={required} aria-invalid={!!error || undefined} {...rest}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const opt = typeof o === 'string' ? { value: o, label: o } : o;
            return <option key={opt.value} value={opt.value} disabled={opt.disabled}>{opt.label}</option>;
          })}
          {children}
        </select>
        <span className="do-control__chev"><Icon name="chevron-down" size={16} /></span>
      </div>
    </FieldShell>
  );
}
