import * as React from 'react';
import type { IconName } from '../icons/Icon';

/**
 * Mobile tab bar (4 destinations + optional central "+" action). Hidden ≥768px by default.
 */
export interface BottomNavProps {
  items: Array<{ id: string; label: string; icon: IconName; badge?: number }>;
  value?: string;
  onChange?: (id: string) => void;
  /** Central raised primary button (e.g. "Novo registro"). */
  action?: { label: string; icon?: IconName; onClick?: () => void };
  position?: 'fixed' | 'sticky' | 'absolute' | 'relative';
  hideOnDesktop?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export declare function BottomNav(props: BottomNavProps): JSX.Element;
