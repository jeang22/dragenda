import React from 'react';
import { Icon } from '../icons/Icon.jsx';

const ICON_SIZE = { xs: 14, sm: 16, md: 18, lg: 20 };

export function IconButton({ icon, label, variant = 'secondary', size = 'md', shape = 'circle', dot = false, type = 'button', className = '', ...rest }) {
  const cls = ['do-iconbtn', 'do-iconbtn--' + variant, 'do-iconbtn--' + size, shape === 'square' && 'do-iconbtn--square', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-label={label} title={label} {...rest}>
      {typeof icon === 'string' ? <Icon name={icon} size={ICON_SIZE[size] || 18} /> : icon}
      {dot && <span className="do-iconbtn__dot" aria-hidden="true" />}
    </button>
  );
}
