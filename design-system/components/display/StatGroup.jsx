import React from 'react';

export function StatGroup({ items = [], className = '', ...rest }) {
  return (
    <div className={('do-stats ' + className).trim()} {...rest}>
      {items.map((it, i) => (
        <div className="do-stats__item" key={i}>
          <span className="do-stats__label">{it.label}</span>
          <span className={'do-stats__value' + (it.tone ? ' do-stats__value--' + it.tone : '')}>{it.value}</span>
        </div>
      ))}
    </div>
  );
}
