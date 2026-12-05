import * as React from 'react';

/** Round radio button. Group by sharing `name`. */
export interface RadioProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
}

export declare function Radio(props: RadioProps): JSX.Element;
