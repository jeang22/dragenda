import * as React from 'react';
import type { IconName } from '../icons/Icon';

/** Icon-only round button (topbar actions, table row actions, dialog close). */
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName | React.ReactNode;
  /** Required accessible label (also used as tooltip title). */
  label: string;
  variant?: 'secondary' | 'ghost' | 'neutral' | 'dark' | 'primary';
  /** xs 28 · sm 32 · md 40 · lg 48 */
  size?: 'xs' | 'sm' | 'md' | 'lg';
  shape?: 'circle' | 'square';
  /** Red notification dot (e.g. bell with unread items). */
  dot?: boolean;
}

export declare function IconButton(props: IconButtonProps): JSX.Element;
