import React from 'react';
import { Icon } from '../icons/Icon.jsx';

export function Stepper({ steps = [], current = 0, onStepClick, className = '', style }) {
  return (
    <ol className={('do-stepper ' + className).trim()} style={{ listStyle: 'none', margin: 0, paddingLeft: 0, ...style }}>
      {steps.map((s, i) => {
        const state = i < current ? 'is-done' : i === current ? 'is-current' : '';
        const label = typeof s === 'string' ? s : s.label;
        return (
          <li key={i} style={{ minWidth: 0 }}>
            <button type="button" className={('do-step ' + state).trim()} disabled={!onStepClick} onClick={() => onStepClick && onStepClick(i)} aria-current={i === current ? 'step' : undefined} style={{ width: '100%' }}>
              <span className="do-step__bar" />
              <span className="do-step__row">
                <span className="do-step__num">{i < current ? <Icon name="check" size={11} strokeWidth={3} /> : i + 1}</span>
                <span className="do-step__label">{label}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
