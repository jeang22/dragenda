import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function Chip({ selected = false, variant = 'default', icon, onClick, onRemove, className = '', children, ...rest }) {
  const cls = ['do-chip', variant === 'filter' && 'do-chip--filter', selected && 'is-selected', className].filter(Boolean).join(' ');
  const content = (
    <>
      {selected && !icon && variant !== 'filter' && <Icon name="check" size={13} strokeWidth={2.25} />}
      {icon && (typeof icon === 'string' ? <Icon name={icon} size={13} /> : icon)}
      <span>{children}</span>
      {onRemove && (
        <span role="button" tabIndex={0} aria-label="Remover" className="do-chip__remove" onClick={(e) => { e.stopPropagation(); onRemove(e); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRemove(e); } }}>
          <Icon name="x" size={12} strokeWidth={2.25} />
        </span>
      )}
    </>
  );
  return onClick ? (
    <button type="button" className={cls} aria-pressed={selected} onClick={onClick} {...rest}>{content}</button>
  ) : (
    <span className={cls} {...rest}>{content}</span>
  );
}
