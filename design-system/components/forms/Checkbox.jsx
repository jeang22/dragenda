import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function Checkbox({ label, description, indeterminate = false, disabled, className = '', style, ...rest }) {
  const ref = React.useRef(null);
  React.useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate; }, [indeterminate]);
  return (
    <label className={['do-check', disabled && 'is-disabled', className].filter(Boolean).join(' ')} style={style}>
      <input ref={ref} type="checkbox" disabled={disabled} {...rest} />
      <span className="do-check__box" aria-hidden="true">
        <Icon name={indeterminate ? 'minus' : 'check'} size={12} strokeWidth={3} className="do-check__glyph" />
      </span>
      {(label || description) && (
        <span className="do-check__text">
          {label && <span>{label}</span>}
          {description && <span className="do-check__desc">{description}</span>}
        </span>
      )}
    </label>
  );
}
