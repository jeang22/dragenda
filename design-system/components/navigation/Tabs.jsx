import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function Tabs({ items = [], value, defaultValue, onChange, variant = 'pill', className = '', style, 'aria-label': ariaLabel }) {
  const [inner, setInner] = React.useState(defaultValue ?? (items[0] && items[0].id));
  const current = value !== undefined ? value : inner;
  const pick = (id) => { if (value === undefined) setInner(id); onChange && onChange(id); };
  return (
    <div role="tablist" aria-label={ariaLabel} className={['do-tabs', variant !== 'pill' && 'do-tabs--' + variant, className].filter(Boolean).join(' ')} style={style}>
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={current === t.id} className={'do-tab' + (current === t.id ? ' is-active' : '')} onClick={() => pick(t.id)} disabled={t.disabled}>
          {t.icon && <Icon name={t.icon} size={15} />}
          {t.label}
          {t.count != null && <span className="do-tab__count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
