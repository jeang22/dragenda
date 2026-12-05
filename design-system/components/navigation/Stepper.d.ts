import * as React from 'react';

/** Horizontal multi-step progress for wizards (Nova obra, Nova medição). Bars on top, numbered labels below. */
export interface StepperProps {
  steps: Array<string | { label: string }>;
  /** 0-based index of the current step. */
  current: number;
  /** Makes steps clickable (allow jumping back). */
  onStepClick?: (index: number) => void;
  className?: string;
  style?: React.CSSProperties;
}

export declare function Stepper(props: StepperProps): JSX.Element;
