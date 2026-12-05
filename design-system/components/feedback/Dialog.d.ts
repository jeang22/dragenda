import * as React from 'react';

/** Centered modal (desktop) that becomes a bottom sheet under 768px. */
export interface DialogProps {
  open?: boolean;
  onClose?: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Right-aligned actions; on mobile buttons stretch to fill. */
  footer?: React.ReactNode;
  /** sm 400 · md 520 · lg 720 */
  size?: 'sm' | 'md' | 'lg';
  /** Close on Esc / overlay click. */
  dismissible?: boolean;
  /** Render the panel in place without overlay (docs, previews). */
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export declare function Dialog(props: DialogProps): JSX.Element | null;
