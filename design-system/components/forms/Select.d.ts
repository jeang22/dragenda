import * as React from 'react';
import type { IconName } from '../icons/Icon';

export interface SelectOption { value: string; label: string; disabled?: boolean; }

/** Native select styled as a DrObras control. `pill` + `prefix` gives the toolbar "Agrupar por  Obra ⌄" pattern. */
export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'prefix'> {
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName | React.ReactNode;
  /** Inline grey prefix label inside the control, e.g. "Agrupar por". */
  prefix?: React.ReactNode;
  pill?: boolean;
  options?: Array<string | SelectOption>;
  /** Adds an empty first option. */
  placeholder?: string;
}

export declare function Select(props: SelectProps): JSX.Element;
