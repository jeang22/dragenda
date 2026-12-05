import * as React from 'react';

/** Change indicator pill ("↑ 4,2%"). Green when good, red when bad. */
export interface DeltaProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Signed change. Positive = up arrow. */
  value: number;
  suffix?: string;
  /** Set for metrics where down is good (custo, atraso). */
  invert?: boolean;
  /** White translucent style for use on the highlighted brand KPI card. */
  onBrand?: boolean;
  decimals?: number;
}

export declare function Delta(props: DeltaProps): JSX.Element;
