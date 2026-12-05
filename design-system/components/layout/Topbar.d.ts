import * as React from 'react';

/** Floating white top bar: global search left; meta values, grouped icon actions and user menu right. Adapts to mobile (menu button + brand). */
export interface TopbarProps {
  /** Usually <SearchField shortcut="⌘K" />. Hidden under 768px. */
  search?: React.ReactNode;
  /** Compact brand shown only on mobile (next to the menu button). */
  brand?: React.ReactNode;
  /** Small label/value pairs ("Saldo em caixa", "Hora local"). Hidden under 1200px. */
  meta?: Array<{ label: React.ReactNode; value: React.ReactNode }>;
  /** IconButtons (help, notifications) — grouped in a subtle pill. */
  actions?: React.ReactNode;
  user?: { name: string; role?: string; initials?: string; avatar?: string };
  /** Shows the hamburger on mobile. */
  onMenuClick?: () => void;
  onUserClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export declare function Topbar(props: TopbarProps): JSX.Element;
