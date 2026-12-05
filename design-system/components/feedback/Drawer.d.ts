import * as React from 'react';

/** Floating right-side panel for record details and review flows. Becomes a 92vh bottom sheet on mobile. */
export interface DrawerProps {
  open?: boolean;
  onClose?: () => void;
  /** Mono uppercase reference, e.g. "MEDIÇÃO #0042". */
  eyebrow?: React.ReactNode;
  title?: React.ReactNode;
  /** Extra header buttons (prev/next record arrows). */
  headerActions?: React.ReactNode;
  /** Sticky footer — use `<span className="do-spacer" />` to push the confirm button right. */
  footer?: React.ReactNode;
  /** Desktop width in px (default 440). */
  width?: number;
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export declare function Drawer(props: DrawerProps): JSX.Element | null;
