import React from 'react';
import { Icon } from '../icons/Icon.jsx';
import { Delta } from './Delta.jsx';

export function KpiCard({ label, value, delta, deltaInvert = false, eyebrow, icon, rows = [], highlight = false, className = '', onClick, ...rest }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={['do-kpi', highlight && 'do-kpi--highlight', className].filter(Boolean).join(' ')} onClick={onClick} style={onClick ? { textAlign: 'left', border: 0, cursor: 'pointer', font: 'inherit' } : undefined} {...rest}>
      <div className="do-kpi__top">
        <span className="do-kpi__label">
          {icon && <span className="do-kpi__icon">{typeof icon === 'string' ? <Icon name={icon} size={15} /> : icon}</span>}
          {label}
        </span>
        {eyebrow && <span className="do-kpi__eyebrow">{eyebrow}</span>}
      </div>
      <div className="do-kpi__value-row">
        <span className="do-kpi__value">{value}</span>
        {delta != null && <Delta value={delta} invert={deltaInvert} onBrand={highlight} />}
      </div>
      {rows.length > 0 && (
        <div className="do-kpi__rows">
          {rows.map((r, i) => <div className="do-kpi__row" key={i}><span>{r.label}</span><b>{r.value}</b></div>)}
        </div>
      )}
    </Tag>
  );
}
