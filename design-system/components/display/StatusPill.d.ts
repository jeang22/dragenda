import * as React from 'react';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'accent' | 'neutral';

/** Status label with leading dot — obra status, approval state, payment state. */
export interface StatusPillProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  children?: React.ReactNode;
}

export declare function StatusPill(props: StatusPillProps): JSX.Element;
