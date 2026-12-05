import React from 'react';
import { IconButton } from '../actions/IconButton.jsx';

let _did = 0;

export function useEscape(active, cb) {
  React.useEffect(() => {
    if (!active) return undefined;
    const k = (e) => { if (e.key === 'Escape') cb && cb(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [active, cb]);
}

export function Dialog({ open = false, onClose, title, description, footer, size = 'md', dismissible = true, inline = false, className = '', children }) {
  const idRef = React.useRef('do-dlg-' + (++_did));
  useEscape(open && !inline && dismissible, onClose);
  if (!open && !inline) return null;
  const panel = (
    <div role="dialog" aria-modal={inline ? undefined : true} aria-labelledby={idRef.current} className={['do-dialog', size !== 'md' && 'do-dialog--' + size, inline && 'do-dialog--inline', className].filter(Boolean).join(' ')}>
      <div className="do-dialog__head">
        <div style={{ minWidth: 0 }}>
          {title && <h2 className="do-dialog__title" id={idRef.current}>{title}</h2>}
          {description && <p className="do-dialog__desc">{description}</p>}
        </div>
        {onClose && <IconButton icon="x" label="Fechar" variant="neutral" onClick={onClose} />}
      </div>
      <div className="do-dialog__body">{children}</div>
      {footer && <div className="do-dialog__foot">{footer}</div>}
    </div>
  );
  if (inline) return panel;
  return (
    <div className="do-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && dismissible && onClose) onClose(); }}>
      {panel}
    </div>
  );
}
