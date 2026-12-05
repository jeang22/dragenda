import React from 'react';
import { IconButton } from '../actions/IconButton.jsx';
import { useEscape } from './Dialog.jsx';

export function Drawer({ open = false, onClose, eyebrow, title, headerActions, footer, width = 440, inline = false, className = '', children }) {
  useEscape(open && !inline, onClose);
  if (!open && !inline) return null;
  const panel = (
    <aside role="dialog" aria-modal={inline ? undefined : true} aria-label={typeof title === 'string' ? title : undefined} className={['do-drawer', inline && 'do-drawer--inline', className].filter(Boolean).join(' ')} style={{ '--drawer-w': width + 'px' }}>
      <div className="do-drawer__head">
        <div style={{ minWidth: 0 }}>
          {eyebrow && <div className="do-drawer__eyebrow">{eyebrow}</div>}
          {title && <h2 className="do-drawer__title">{title}</h2>}
        </div>
        <div className="do-drawer__actions">
          {headerActions}
          {onClose && <IconButton icon="x" label="Fechar" variant="neutral" size="sm" onClick={onClose} />}
        </div>
      </div>
      <div className="do-drawer__body">{children}</div>
      {footer && <div className="do-drawer__foot">{footer}</div>}
    </aside>
  );
  if (inline) return panel;
  return (
    <div className="do-overlay do-overlay--drawer" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      {panel}
    </div>
  );
}
