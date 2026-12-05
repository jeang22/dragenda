import * as React from 'react';

/** White panel on the grey canvas — the base container for every block of content. */
export interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right side of the header (buttons, segmented control). */
  actions?: React.ReactNode;
  /** Right-aligned footer row separated by a hairline. */
  footer?: React.ReactNode;
  /** default = flat white · outlined = hairline (use on white backgrounds) · raised = soft shadow · subtle = grey inner well */
  variant?: 'default' | 'outlined' | 'raised' | 'subtle';
  /** none · sm 16 · md 20 · lg 24 */
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: keyof JSX.IntrinsicElements;
  children?: React.ReactNode;
}

export declare function Card(props: CardProps): JSX.Element;
