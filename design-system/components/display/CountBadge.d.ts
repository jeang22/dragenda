import * as React from 'react';

/** Tiny numeric counter (nav items, tabs, filter buttons). */
export interface CountBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  count: number | string;
  tone?: 'neutral' | 'brand' | 'onbrand' | 'danger' | 'accent';
  /** Caps the number, e.g. 99+. */
  max?: number;
}

export declare function CountBadge(props: CountBadgeProps): JSX.Element;
