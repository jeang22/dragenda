import * as React from 'react';

/** Dark ink notification with tone icon, optional action ("Desfazer") and close. */
export interface ToastProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: 'success' | 'danger' | 'warning' | 'info' | 'neutral';
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: { label: string; onClick?: () => void };
  onClose?: () => void;
}

export declare function Toast(props: ToastProps): JSX.Element;

/** Fixed stack bottom-right (desktop) / above the bottom nav (mobile). */
export interface ToastRegionProps {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export declare function ToastRegion(props: ToastRegionProps): JSX.Element;
