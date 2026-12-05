import React from 'react';
import { Icon } from '../icons/Icon.jsx';
import { CountBadge } from '../display/CountBadge.jsx';

export function NavItem({ icon, label, active = false, expandable = false, expanded = false, level = 1, count, rail = false, href, onClick, className = '', ...rest }) {
  const Tag = href ? 'a' : 'button';
  const cls = ['do-nav-item', level === 2 && 'do-nav-item--sub', rail && 'do-nav-item--rail', active && 'is-active', expanded && 'is-expanded', className].filter(Boolean).join(' ');
  return (
    <Tag className={cls} href={href} type={href ? undefined : 'button'} onClick={onClick} aria-current={active ? 'page' : undefined} aria-expanded={expandable ? expanded : undefined} title={rail ? label : undefined} {...rest}>
      {icon && <span className="do-nav-item__icon">{typeof icon === 'string' ? <Icon name={icon} size={18} /> : icon}</span>}
      {!rail && <span className="do-nav-item__label">{label}</span>}
      {!rail && count != null && <CountBadge count={count} tone={active ? 'onbrand' : 'neutral'} />}
      {!rail && expandable && <span className="do-nav-item__chev"><Icon name="chevron-down" size={14} /></span>}
    </Tag>
  );
}
