import * as React from 'react';

/** Shimmering placeholder while data loads. Mirror the final layout's shapes. */
export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  circle?: boolean;
  /** Render N stacked text lines (last one 60% wide). */
  lines?: number;
  gap?: number;
  className?: string;
  style?: React.CSSProperties;
}

export declare function Skeleton(props: SkeletonProps): JSX.Element;
