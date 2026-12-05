import React from 'react';

export function Tooltip({ content, placement = 'top', wrap = false, open, className = '', children }) {
  return (
    <span className={['do-tooltip', placement !== 'top' && 'do-tooltip--' + placement, open && 'is-open', className].filter(Boolean).join(' ')}>
      {children}
      <span role="tooltip" className={'do-tooltip__bubble' + (wrap ? ' do-tooltip__bubble--wrap' : '')}>{content}</span>
    </span>
  );
}
