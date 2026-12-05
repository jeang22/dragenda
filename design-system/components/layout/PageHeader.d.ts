import * as React from 'react';

/** Page title block: 28px semibold title, grey subtitle (counts, period, last update), actions on the right. */
export interface PageHeaderProps {
  title: React.ReactNode;
  /** "24 obras · 18 em andamento" / "Atualizado às 17:42". */
  subtitle?: React.ReactNode;
  /** Buttons — the primary CTA goes last (rightmost). */
  actions?: React.ReactNode;
  back?: { label: string; onClick?: () => void };
  className?: string;
  style?: React.CSSProperties;
}

export declare function PageHeader(props: PageHeaderProps): JSX.Element;
