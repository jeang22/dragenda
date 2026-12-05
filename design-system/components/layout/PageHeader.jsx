import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function PageHeader({ title, subtitle, actions, back, className = '', style }) {
  return (
    <div className={('do-pagehead ' + className).trim()} style={style}>
      <div className="do-pagehead__text">
        {back && (
          <button type="button" className="do-pagehead__back" onClick={back.onClick}>
            <Icon name="arrow-left" size={14} />{back.label}
          </button>
        )}
        <h1 className="do-pagehead__title">{title}</h1>
        {subtitle && <p className="do-pagehead__sub">{subtitle}</p>}
      </div>
      {actions && <div className="do-pagehead__actions">{actions}</div>}
    </div>
  );
}
