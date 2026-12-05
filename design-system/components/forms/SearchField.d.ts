import * as React from 'react';

/** Grey pill search field (topbar global search, table search). */
export interface SearchFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'onSubmit'> {
  placeholder?: string;
  /** Keyboard hint shown at the end, e.g. "⌘K". Hide on mobile. */
  shortcut?: string;
  size?: 'sm' | 'md' | 'lg';
  onSubmit?: (query: string) => void;
}

export declare function SearchField(props: SearchFieldProps): JSX.Element;
