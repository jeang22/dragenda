import * as React from 'react';

/** Small square-ish grey label for categorical codes (contract type, unit, category) inside tables. */
export interface TagProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'solid' | 'outline';
  children?: React.ReactNode;
}

export declare function Tag(props: TagProps): JSX.Element;
