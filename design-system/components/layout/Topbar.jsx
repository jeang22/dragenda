import React from 'react';
import { Icon } from '../icons/Icon.jsx';
import { IconButton } from '../actions/IconButton.jsx';
import { Avatar } from '../display/Avatar.jsx';

export function Topbar({ search, brand, meta = [], actions, user, onMenuClick, onUserClick, className = '', style }) {
  return (
    <header className={('do-topbar ' + className).trim()} style={style}>
      {onMenuClick && <IconButton className="do-topbar__menu" icon="menu" label="Abrir menu" variant="ghost" onClick={onMenuClick} />}
      {brand && <div className="do-topbar__brand">{brand}</div>}
      {search && <div className="do-topbar__search">{search}</div>}
      <div className="do-topbar__right">
        {meta.map((m, i) => (
          <div className="do-topbar__meta" key={i}><span>{m.label}</span><b>{m.value}</b></div>
        ))}
        {actions && <div className="do-topbar__actions">{actions}</div>}
        {user && (
          <button type="button" className="do-topbar__user" onClick={onUserClick} aria-label={'Conta de ' + user.name}>
            <Avatar name={user.name} initials={user.initials} src={user.avatar} tone="brand" />
            <span className="do-topbar__user-text"><b>{user.name}</b>{user.role && <span>{user.role}</span>}</span>
            <Icon name="chevron-down" size={14} />
          </button>
        )}
      </div>
    </header>
  );
}
