import * as React from 'react';
import type { Tone } from './StatusPill';

/** Thin progress bar — physical progress of an obra, budget consumption, checklist completion. */
export interface ProgressBarProps {
  /** 0–100 */
  value: number;
  /** Planned % — drawn as a hatched track behind the fill. Auto-tones warning when actual lags planned by >10pts. */
  planned?: number;
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  showValue?: boolean;
  /** Accessible label. */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}

export declare function ProgressBar(props: ProgressBarProps): JSX.Element;
