import * as React from 'react';
import type { IconName } from '../icons/Icon';

export interface SidebarChild { id: string; label: string; count?: number | string; }
export interface SidebarItem {
  id?: string;
  label?: string;
  icon?: IconName;
  count?: number | string;
  /** Sub-items — the item becomes a collapsible group. */
  children?: SidebarChild[];
  /** Render a mono uppercase section divider instead of an item. */
  section?: string;
}

/**
 * App sidebar: floating white panel, 272px. Rail (76px, icons only) for tablet; slide-in drawer for mobile.
 */
export interface SidebarProps {
  items: SidebarItem[];
  activeId?: string;
  onNavigate?: (id: string) => void;
  /** Logo lockup at the top. */
  brand?: React.ReactNode;
  /** Bottom slot (help, workspace switcher, legal). */
  footer?: React.ReactNode;
  /** Icon-only rail. */
  collapsed?: boolean;
  /** static = in layout flow · drawer = overlay from the left (mobile) */
  mode?: 'static' | 'drawer';
  open?: boolean;
  onClose?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export declare function Sidebar(props: SidebarProps): JSX.Element | null;
