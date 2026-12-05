import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function Delta({ value, suffix = '%', invert = false, onBrand = false, decimals, className = '', ...rest }) {
  const n = Number(value) || 0;
  const dir = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const good = invert ? dir === 'down' : dir === 'up';
  const toneCls = onBrand ? 'do-delta--onbrand' : dir === 'flat' ? 'do-delta--flat' : good ? 'do-delta--up' : 'do-delta--down';
  const abs = Math.abs(n);
  const txt = (decimals != null ? abs.toFixed(decimals) : String(abs)).replace('.', ',');
  return (
    <span className={['do-delta', toneCls, className].filter(Boolean).join(' ')} {...rest}>
      {dir !== 'flat' && <Icon name={dir === 'up' ? 'arrow-up' : 'arrow-down'} size={11} strokeWidth={2.5} />}
      {txt}{suffix}
    </span>
  );
}
