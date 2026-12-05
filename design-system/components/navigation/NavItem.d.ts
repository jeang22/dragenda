import * as React from 'react';
import type { IconName } from '../icons/Icon';

/** Sidebar navigation row. Active = dark ink pill. Level 2 = smaller sub-item inside an open group. */
export interface NavItemProps extends Omit<React.HTMLAttributes<HTMLElement>, 'onClick'> {
  icon?: IconName | React.ReactNode;
  label: string;
  active?: boolean;
  /** Shows a chevron (group header). */
  expandable?: boolean;
  expanded?: boolean;
  level?: 1 | 2;
  count?: number | string;
  /** Icon-only collapsed sidebar (tablet). */
  rail?: boolean;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
}

export declare function NavItem(props: NavItemProps): JSX.Element;
