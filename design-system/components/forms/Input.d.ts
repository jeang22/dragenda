import * as React from 'react';
import type { IconName } from '../icons/Icon';

/** Text input with optional label, hint/error, leading icon, prefix (e.g. "R$") and suffix (e.g. "m²"). */
export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  label?: string;
  hint?: string;
  /** Error message — also switches the control to the red error state. */
  error?: string;
  required?: boolean;
  /** sm 32 · md 40 · lg 48 */
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName | React.ReactNode;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  /** Fully rounded pill shape (toolbar filters). */
  pill?: boolean;
  /** Grey filled background, no border (search-like). */
  filled?: boolean;
}

export declare function Input(props: InputProps): JSX.Element;
