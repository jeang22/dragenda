import React from 'react';

export function StatusPill({ tone = 'neutral', size = 'md', dot = true, className = '', children, ...rest }) {
  return (
    <span className={['do-pill', 'do-tone-' + tone, size !== 'md' && 'do-pill--' + size, className].filter(Boolean).join(' ')} {...rest}>
      {dot && <span className="do-pill__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
