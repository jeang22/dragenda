import React from 'react';

export function Radio({ label, description, disabled, className = '', style, ...rest }) {
  return (
    <label className={['do-check', disabled && 'is-disabled', className].filter(Boolean).join(' ')} style={style}>
      <input type="radio" disabled={disabled} {...rest} />
      <span className="do-check__box do-check__box--radio" aria-hidden="true" />
      {(label || description) && (
        <span className="do-check__text">
          {label && <span>{label}</span>}
          {description && <span className="do-check__desc">{description}</span>}
        </span>
      )}
    </label>
  );
}
