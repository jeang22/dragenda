import React from 'react';

export function CountBadge({ count, tone = 'neutral', max = 99, className = '', ...rest }) {
  const n = Number(count);
  const txt = !isNaN(n) && n > max ? max + '+' : count;
  return <span className={['do-count', tone !== 'neutral' && 'do-count--' + tone, className].filter(Boolean).join(' ')} {...rest}>{txt}</span>;
}
