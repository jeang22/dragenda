import * as React from 'react';
import type { IconName } from '../icons/Icon';

export interface TabItem { id: string; label: React.ReactNode; count?: number | string; icon?: IconName; disabled?: boolean; }

/** Status / section tabs. pill = grey track (list filters with counts) · line = underline (sections of a form or detail page) · chips = separated pills (mobile). */
export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  variant?: 'pill' | 'line' | 'chips';
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

export declare function Tabs(props: TabsProps): JSX.Element;
