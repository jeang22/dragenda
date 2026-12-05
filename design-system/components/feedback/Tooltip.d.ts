import * as React from 'react';

/** Small dark hint shown on hover/focus. Not a substitute for visible labels on touch devices. */
export interface TooltipProps {
  content: React.ReactNode;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  /** Allow multi-line content (max 260px). */
  wrap?: boolean;
  /** Force visible (docs / guided tours). */
  open?: boolean;
  className?: string;
  children: React.ReactNode;
}

export declare function Tooltip(props: TooltipProps): JSX.Element;
