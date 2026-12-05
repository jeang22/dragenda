import * as React from 'react';

export interface SegmentedOption { value: string; label: React.ReactNode; count?: number | string; }

/** Grey pill track with a white selected segment — period pickers, currency, week start. */
export interface SegmentedControlProps {
  options: Array<string | SegmentedOption>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  size?: 'sm' | 'md' | 'lg';
  /** Stretch segments to fill the container (mobile). */
  fullWidth?: boolean;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

export declare function SegmentedControl(props: SegmentedControlProps): JSX.Element;
