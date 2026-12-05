import React from 'react';

export function Tag({ variant = 'solid', className = '', children, ...rest }) {
  return <span className={['do-tag', variant === 'outline' && 'do-tag--outline', className].filter(Boolean).join(' ')} {...rest}>{children}</span>;
}
