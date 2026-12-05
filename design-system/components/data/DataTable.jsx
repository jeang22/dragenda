import React from 'react';
import { Icon } from '../icons/Icon.jsx';
import { Checkbox } from '../forms/Checkbox.jsx';

const alignCls = (c) => (c.align === 'right' ? 'is-right' : c.align === 'center' ? 'is-center' : '');

export function DataTable({ columns = [], rows = [], rowKey = 'id', selectable = false, selected = [], onSelectedChange, sort, onSortChange, onRowClick, footerRow, toolbar, footer, bulkActions, emptyText = 'Nenhum registro encontrado.', mobile = 'cards', className = '', style }) {
  const keyOf = (r, i) => (typeof rowKey === 'function' ? rowKey(r) : r[rowKey] ?? i);
  const sel = new Set(selected);
  const allKeys = rows.map(keyOf);
  const allOn = rows.length > 0 && allKeys.every((k) => sel.has(k));
  const someOn = !allOn && allKeys.some((k) => sel.has(k));
  const toggle = (k) => { const n = new Set(sel); n.has(k) ? n.delete(k) : n.add(k); onSelectedChange && onSelectedChange([...n]); };
  const toggleAll = () => onSelectedChange && onSelectedChange(allOn ? [] : allKeys);
  const cell = (c, r) => (c.render ? c.render(r) : r[c.key]);
  const primary = columns.find((c) => c.primary) || columns[0];
  const actionsCol = columns.find((c) => c.actions);
  const rest = columns.filter((c) => c !== primary && c !== actionsCol && !c.hideOnMobile);

  const headCell = (c) => {
    const cls = [alignCls(c), c.mono && 'is-mono'].filter(Boolean).join(' ');
    if (!c.sortable) return <th key={c.key} className={cls} style={{ width: c.width }}>{c.header}</th>;
    const on = sort && sort.key === c.key;
    const next = on && sort.dir === 'asc' ? 'desc' : 'asc';
    return (
      <th key={c.key} className={cls} style={{ width: c.width }} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
        <button type="button" className={'do-table__sort' + (on ? ' is-sorted' : '')} onClick={() => onSortChange && onSortChange({ key: c.key, dir: next })}>
          {c.header}
          <Icon name={on ? (sort.dir === 'asc' ? 'arrow-up' : 'arrow-down') : 'chevrons-up-down'} size={12} strokeWidth={2} />
        </button>
      </th>
    );
  };

  return (
    <div className={['do-table', mobile === 'cards' && 'do-table--cards', className].filter(Boolean).join(' ')} style={style}>
      {toolbar && <div className="do-table__toolbar">{toolbar}</div>}
      <div className="do-table__scroll">
        <table>
          <thead>
            <tr>
              {selectable && <th className="is-check"><Checkbox aria-label="Selecionar todos" checked={allOn} indeterminate={someOn} onChange={toggleAll} /></th>}
              {columns.map(headCell)}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={columns.length + (selectable ? 1 : 0)} className="do-table__empty">{emptyText}</td></tr>}
            {rows.map((r, i) => {
              const k = keyOf(r, i);
              return (
                <tr key={k} className={[sel.has(k) && 'is-selected', onRowClick && 'is-clickable'].filter(Boolean).join(' ')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                  {selectable && <td className="is-check" onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Selecionar linha" checked={sel.has(k)} onChange={() => toggle(k)} /></td>}
                  {columns.map((c) => (
                    <td key={c.key} className={[alignCls(c), c.numeric && 'is-num', c.mono && 'is-mono'].filter(Boolean).join(' ')} onClick={c.actions ? (e) => e.stopPropagation() : undefined}>{cell(c, r)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {footerRow && (
            <tfoot>
              <tr>
                {selectable && <td />}
                {columns.map((c) => <td key={c.key} className={[alignCls(c), 'is-num'].join(' ')}>{footerRow[c.key]}</td>)}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {mobile === 'cards' && (
        <ul className="do-table__cards">
          {rows.length === 0 && <li className="do-table__empty">{emptyText}</li>}
          {rows.map((r, i) => {
            const k = keyOf(r, i);
            return (
              <li key={k} className={['do-table__card', sel.has(k) && 'is-selected', onRowClick && 'is-clickable'].filter(Boolean).join(' ')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                <div className="do-table__card-head">
                  {selectable && <span onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Selecionar" checked={sel.has(k)} onChange={() => toggle(k)} /></span>}
                  <div className="do-table__card-title">{cell(primary, r)}</div>
                  {actionsCol && <div onClick={(e) => e.stopPropagation()}>{cell(actionsCol, r)}</div>}
                </div>
                {rest.length > 0 && (
                  <dl className="do-table__card-grid">
                    {rest.map((c) => (
                      <div key={c.key} className={c.wideOnMobile ? 'is-wide' : ''}><dt>{c.cardLabel || c.header}</dt><dd>{cell(c, r)}</dd></div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {bulkActions && selected.length > 0 && (
        <div className="do-bulkbar" role="region" aria-label="Ações em massa">
          <span className="do-bulkbar__count">{selected.length} {selected.length === 1 ? 'selecionado' : 'selecionados'}</span>
          <div className="do-bulkbar__actions">{bulkActions}</div>
        </div>
      )}
      {footer && <div className="do-table__foot">{footer}</div>}
    </div>
  );
}

export function CellMain({ title, subtitle, leading }) {
  return (
    <div className="do-cell-main">
      {leading}
      <div className="do-cell-main__text">
        <span className="do-cell-main__title">{title}</span>
        {subtitle && <span className="do-cell-main__sub">{subtitle}</span>}
      </div>
    </div>
  );
}
