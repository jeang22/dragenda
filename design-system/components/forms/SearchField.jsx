import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function SearchField({ placeholder = 'Buscar…', shortcut, size = 'md', value, defaultValue, onChange, onSubmit, className = '', style, ...rest }) {
  const cls = ['do-control', 'do-control--filled', 'do-control--pill', 'do-control--' + size, className].filter(Boolean).join(' ');
  return (
    <form role="search" className={cls} style={{ boxShadow: 'none', ...style }} onSubmit={(e) => { e.preventDefault(); onSubmit && onSubmit(e.currentTarget.q.value); }}>
      <span className="do-control__icon"><Icon name="search" size={16} /></span>
      <input name="q" type="search" placeholder={placeholder} value={value} defaultValue={defaultValue} onChange={onChange} aria-label={placeholder} {...rest} />
      {shortcut && <span className="do-kbd">{shortcut}</span>}
    </form>
  );
}
