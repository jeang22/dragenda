import React from 'react';
import { Icon } from '../icons/Icon.jsx';

const ICON_SIZE = { sm: 14, md: 16, lg: 18 };

export function Button({ variant = 'primary', size = 'md', icon, iconRight, loading = false, fullWidth = false, disabled, type = 'button', className = '', children, ...rest }) {
  const s = ICON_SIZE[size] || 16;
  const badge = variant === 'primary' && !!icon && !loading;
  const renderIcon = (ic) => (typeof ic === 'string' ? <Icon name={ic} size={s} strokeWidth={2} /> : ic);
  const cls = ['do-btn', 'do-btn--' + variant, 'do-btn--' + size, badge && 'do-btn--badge', fullWidth && 'do-btn--full', loading && 'is-loading', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="do-spinner" aria-hidden="true" /> : icon ? (badge ? <span className="do-btn__badge">{renderIcon(icon)}</span> : renderIcon(icon)) : null}
      {children != null && <span className="do-btn__label">{children}</span>}
      {iconRight && renderIcon(iconRight)}
    </button>
  );
}
