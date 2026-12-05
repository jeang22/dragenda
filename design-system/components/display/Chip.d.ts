import * as React from 'react';
import type { IconName } from '../icons/Icon';

/** Rounded selectable chip (multi-select tags, quick filters) or applied-filter chip with remove ×. */
export interface ChipProps extends Omit<React.HTMLAttributes<HTMLElement>, 'onClick'> {
  selected?: boolean;
  /** filter = applied filter ("Status: Ativa ×"). */
  variant?: 'default' | 'filter';
  icon?: IconName | React.ReactNode;
  /** Makes the chip a toggle button. */
  onClick?: (e: React.MouseEvent) => void;
  /** Shows the × remove affordance. */
  onRemove?: (e: React.SyntheticEvent) => void;
  children?: React.ReactNode;
}

export declare function Chip(props: ChipProps): JSX.Element;
