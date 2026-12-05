import * as React from 'react';
import type { IconName } from '../icons/Icon';

/**
 * Pill-shaped action button. Primary + icon renders the icon in a white circular badge (brand signature).
 */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = main CTA per view (one per screen). dark = confirm/apply inside panels. soft/neutral/outline/ghost = lower emphasis. */
  variant?: 'primary' | 'secondary' | 'dark' | 'soft' | 'neutral' | 'outline' | 'ghost' | 'accent' | 'destructive' | 'danger-soft';
  /** sm 32px · md 40px · lg 48px (use lg on mobile primary actions) */
  size?: 'sm' | 'md' | 'lg';
  /** Leading icon (Lucide name or node). */
  icon?: IconName | React.ReactNode;
  /** Trailing icon (e.g. 'chevron-down', 'arrow-right'). */
  iconRight?: IconName | React.ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
  children?: React.ReactNode;
}

export declare function Button(props: ButtonProps): JSX.Element;
