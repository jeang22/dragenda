import React from 'react';
import { Icon } from '../icons/Icon.jsx';

const TONE_ICON = { success: 'circle-check', danger: 'circle-x', warning: 'triangle-alert', info: 'info', brand: 'info', neutral: 'info' };

export function Toast({ tone = 'neutral', title, description, action, onClose, className = '', ...rest }) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={['do-toast', 'do-tone-' + tone, className].filter(Boolean).join(' ')} {...rest}>
      <span className="do-toast__icon"><Icon name={TONE_ICON[tone] || 'info'} size={18} /></span>
      <div className="do-toast__body">
        {title && <span className="do-toast__title">{title}</span>}
        {description && <span className="do-toast__desc">{description}</span>}
      </div>
      {action && <button type="button" className="do-toast__action" onClick={action.onClick}>{action.label}</button>}
      {onClose && <button type="button" className="do-toast__close" aria-label="Fechar" onClick={onClose}><Icon name="x" size={16} /></button>}
    </div>
  );
}

export function ToastRegion({ children, className = '', style }) {
  return <div className={('do-toast-region ' + className).trim()} style={style} aria-live="polite">{children}</div>;
}
