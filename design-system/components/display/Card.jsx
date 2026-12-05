import React from 'react';

export function Card({ title, subtitle, actions, footer, variant = 'default', padding = 'md', as: Tag = 'section', className = '', children, ...rest }) {
  const cls = ['do-card', variant !== 'default' && 'do-card--' + variant, padding !== 'none' && 'do-card--pad-' + padding, className].filter(Boolean).join(' ');
  return (
    <Tag className={cls} {...rest}>
      {(title || actions) && (
        <div className="do-card__head">
          <div style={{ minWidth: 0 }}>
            {title && <h3 className="do-card__title">{title}</h3>}
            {subtitle && <p className="do-card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="do-card__actions">{actions}</div>}
        </div>
      )}
      {children}
      {footer && <div className="do-card__foot">{footer}</div>}
    </Tag>
  );
}
