import * as React from 'react';

export interface StatItem { label: React.ReactNode; value: React.ReactNode; tone?: 'warning' | 'danger' | 'success' | 'brand'; }

/** One white strip of 3–6 summary numbers above a table or report. Wraps automatically on small screens. */
export interface StatGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  items: StatItem[];
}

export declare function StatGroup(props: StatGroupProps): JSX.Element;
