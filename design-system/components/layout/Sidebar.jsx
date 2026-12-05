import React from 'react';
import { NavItem } from '../navigation/NavItem.jsx';

export function Sidebar({ items = [], activeId, onNavigate, brand, footer, collapsed = false, mode = 'static', open = false, onClose, className = '', style }) {
  const parentOf = (id) => items.find((it) => it.children && it.children.some((c) => c.id === id));
  const [openIds, setOpenIds] = React.useState(() => { const p = parentOf(activeId); return p ? [p.id] : []; });
  React.useEffect(() => { const p = parentOf(activeId); if (p && !openIds.includes(p.id)) setOpenIds((o) => [...o, p.id]); }, [activeId]);
  const toggle = (id) => setOpenIds((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const go = (id) => { onNavigate && onNavigate(id); if (mode === 'drawer' && onClose) onClose(); };
  const rail = collapsed && mode !== 'drawer';

  const panel = (
    <nav className={['do-sidebar', rail && 'is-collapsed', className].filter(Boolean).join(' ')} style={style} aria-label="Navegação principal" onMouseDown={(e) => e.stopPropagation()}>
      {brand && <div className="do-sidebar__brand">{brand}</div>}
      <div className="do-sidebar__scroll">
        {items.map((it, i) => {
          if (it.section) return <div key={'s' + i} className="do-sidebar__section">{it.section}</div>;
          if (it.children) {
            const isOpen = openIds.includes(it.id) && !rail;
            const childActive = it.children.some((c) => c.id === activeId);
            return (
              <div key={it.id} className={'do-nav-group' + (isOpen ? ' is-open' : '')}>
                <NavItem icon={it.icon} label={it.label} rail={rail} active={rail && childActive} expandable expanded={isOpen} count={it.count}
                  onClick={() => (rail ? go(it.children[0].id) : toggle(it.id))} />
                {isOpen && (
                  <div className="do-nav-group__children">
                    {it.children.map((c) => <NavItem key={c.id} level={2} label={c.label} count={c.count} active={c.id === activeId} onClick={() => go(c.id)} />)}
                  </div>
                )}
              </div>
            );
          }
          return <NavItem key={it.id} icon={it.icon} label={it.label} count={it.count} rail={rail} active={it.id === activeId} onClick={() => go(it.id)} />;
        })}
      </div>
      {footer && <div className="do-sidebar__footer">{footer}</div>}
    </nav>
  );

  if (mode === 'drawer') {
    if (!open) return null;
    return <div className="do-overlay--sidebar" onMouseDown={() => onClose && onClose()}>{panel}</div>;
  }
  return panel;
}
