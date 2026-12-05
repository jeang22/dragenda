import React from 'react';

export function ProgressBar({ value = 0, planned, tone, size = 'md', showValue = false, label, className = '', style }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const t = tone || (planned != null && v < planned - 10 ? 'warning' : 'brand');
  return (
    <div className={['do-progress', 'do-tone-' + t, size !== 'md' && 'do-progress--' + size, className].filter(Boolean).join(' ')} style={style}>
      <div className="do-progress__track" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        {planned != null && <div className="do-progress__fill do-progress__fill--planned" style={{ width: Math.min(100, planned) + '%' }} />}
        <div className="do-progress__fill" style={{ width: v + '%' }} />
      </div>
      {showValue && <span className="do-progress__value">{Math.round(v)}%</span>}
    </div>
  );
}
