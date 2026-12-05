import React from 'react';
import { Icon } from '../icons/Icon.jsx';

function pageList(page, count) {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const out = [1];
  const start = Math.max(2, page - 1), end = Math.min(count - 1, page + 1);
  if (start > 2) out.push('…');
  for (let i = start; i <= end; i++) out.push(i);
  if (end < count - 1) out.push('…');
  out.push(count);
  return out;
}

export function Pagination({ page = 1, pageCount = 1, onChange, summary, compact = false, className = '', style }) {
  const go = (p) => { if (p >= 1 && p <= pageCount && p !== page && onChange) onChange(p); };
  return (
    <nav className={('do-pager ' + className).trim()} style={style} aria-label="Paginação">
      <span>{summary}</span>
      <div className="do-pager__pages">
        <button type="button" className="do-pager__btn do-pager__btn--edge" disabled={page <= 1} onClick={() => go(page - 1)} aria-label="Página anterior">
          <Icon name="chevron-left" size={14} />{!compact && 'Anterior'}
        </button>
        {!compact && pageList(page, pageCount).map((p, i) => p === '…'
          ? <span key={'g' + i} className="do-pager__gap">…</span>
          : <button key={p} type="button" className={'do-pager__btn' + (p === page ? ' is-current' : '')} aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>{p}</button>)}
        {compact && <span style={{ padding: '0 8px', fontVariantNumeric: 'tabular-nums' }}>{page} / {pageCount}</span>}
        <button type="button" className="do-pager__btn do-pager__btn--edge" disabled={page >= pageCount} onClick={() => go(page + 1)} aria-label="Próxima página">
          {!compact && 'Próxima'}<Icon name="chevron-right" size={14} />
        </button>
      </div>
    </nav>
  );
}
