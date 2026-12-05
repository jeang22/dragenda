import * as React from 'react';

/** Table footer pagination — range summary on the left, pages on the right (current = dark circle). */
export interface PaginationProps {
  page: number;
  pageCount: number;
  onChange?: (page: number) => void;
  /** Left slot, e.g. "1–10 de 24" or a rows-per-page Select. */
  summary?: React.ReactNode;
  /** Mobile: only ‹ 2 / 5 › */
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export declare function Pagination(props: PaginationProps): JSX.Element;
