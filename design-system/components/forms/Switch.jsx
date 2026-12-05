import React from 'react';

export function Switch({ label, size = 'md', disabled, className = '', style, ...rest }) {
  return (
    <label className={['do-switch', size === 'sm' && 'do-switch--sm', disabled && 'is-disabled', className].filter(Boolean).join(' ')} style={style}>
      <input type="checkbox" role="switch" disabled={disabled} {...rest} />
      <span className="do-switch__track" aria-hidden="true" />
      {label && <span>{label}</span>}
    </label>
  );
}
