import React from 'react';

export function SegmentedControl({ options = [], value, defaultValue, onChange, size = 'md', fullWidth = false, className = '', style, 'aria-label': ariaLabel }) {
  const norm = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const [inner, setInner] = React.useState(defaultValue ?? (norm[0] && norm[0].value));
  const current = value !== undefined ? value : inner;
  const pick = (v) => { if (value === undefined) setInner(v); onChange && onChange(v); };
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={['do-seg', size !== 'md' && 'do-seg--' + size, fullWidth && 'do-seg--full', className].filter(Boolean).join(' ')} style={style}>
      {norm.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={current === o.value} className={'do-seg__item' + (current === o.value ? ' is-active' : '')} onClick={() => pick(o.value)}>
          {o.label}
          {o.count != null && <span className="do-seg__count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
