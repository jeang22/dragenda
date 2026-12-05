import * as React from 'react';
import type { IconName } from '../icons/Icon';

export interface KpiRow { label: React.ReactNode; value: React.ReactNode; }

/**
 * Metric card: label, big value + delta, optional comparison rows. `highlight` = blue gradient (one per row of KPIs).
 */
export interface KpiCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'onClick'> {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Signed % change shown as a Delta pill. */
  delta?: number;
  /** Down is good (custos, atrasos). */
  deltaInvert?: boolean;
  /** Tiny mono uppercase tag, top right — "HOJE", "NO GRÁFICO". */
  eyebrow?: string;
  icon?: IconName | React.ReactNode;
  /** Comparison rows under a hairline: Ontem / Este mês / Mês passado. */
  rows?: KpiRow[];
  /** Brand gradient card — the metric currently drawn in the chart. Max one per group. */
  highlight?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}

export declare function KpiCard(props: KpiCardProps): JSX.Element;
