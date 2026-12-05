import React from 'react';
import { Icon } from '../icons/Icon.jsx';
import { CountBadge } from '../display/CountBadge.jsx';

export function BottomNav({ items = [], value, onChange, action, position = 'fixed', hideOnDesktop = true, className = '', style }) {
  const half = Math.ceil(items.length / 2);
  const renderItem = (it) => (
    <button key={it.id} type="button" className={'do-bottomnav__item' + (value === it.id ? ' is-active' : '')} aria-current={value === it.id ? 'page' : undefined} onClick={() => onChange && onChange(it.id)}>
      <Icon name={it.icon} size={22} strokeWidth={value === it.id ? 2 : 1.75} />
      <span>{it.label}</span>
      {it.badge != null && <span className="do-bottomnav__badge"><CountBadge count={it.badge} tone="danger" /></span>}
    </button>
  );
  return (
    <nav className={['do-bottomnav', hideOnDesktop && 'do-bottomnav--auto', className].filter(Boolean).join(' ')} style={{ position, ...style }} aria-label="Navegação">
      {action ? items.slice(0, half).map(renderItem) : items.map(renderItem)}
      {action && (
        <div className="do-bottomnav__action">
          <button type="button" className="do-bottomnav__fab" aria-label={action.label} onClick={action.onClick}><Icon name={action.icon || 'plus'} size={22} strokeWidth={2.25} /></button>
        </div>
      )}
      {action && items.slice(half).map(renderItem)}
    </nav>
  );
}
