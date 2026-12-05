import * as React from 'react';

export interface DataTableColumn<Row = any> {
  key: string;
  header: React.ReactNode;
  render?: (row: Row) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
  sortable?: boolean;
  /** Tabular numerals, no wrap. */
  numeric?: boolean;
  /** Mono grey text (codes, IDs). */
  mono?: boolean;
  /** Used as the card title in mobile card mode (defaults to first column). */
  primary?: boolean;
  /** Row action buttons — placed top-right of each mobile card; clicks don't trigger onRowClick. */
  actions?: boolean;
  hideOnMobile?: boolean;
  /** Spans both columns in the mobile card grid. */
  wideOnMobile?: boolean;
  /** Label in the mobile card (defaults to header). */
  cardLabel?: string;
}

/**
 * Data table on a white card: sticky grey header, 56px rows, sortable headers, selection + bulk bar.
 * Under 640px container width it automatically renders each row as a card (mobile).
 */
export interface DataTableProps<Row = any> {
  columns: DataTableColumn<Row>[];
  rows: Row[];
  /** Property name or function returning a stable key. */
  rowKey?: string | ((row: Row) => string | number);
  selectable?: boolean;
  selected?: Array<string | number>;
  onSelectedChange?: (keys: Array<string | number>) => void;
  sort?: { key: string; dir: 'asc' | 'desc' };
  onSortChange?: (sort: { key: string; dir: 'asc' | 'desc' }) => void;
  onRowClick?: (row: Row) => void;
  /** Totals row keyed by column key. */
  footerRow?: Record<string, React.ReactNode>;
  /** Top bar: Tabs left, SearchField + icon buttons right. */
  toolbar?: React.ReactNode;
  /** Bottom slot, usually <Pagination />. */
  footer?: React.ReactNode;
  /** Buttons shown in the dark floating bar when rows are selected. */
  bulkActions?: React.ReactNode;
  emptyText?: React.ReactNode;
  /** cards = switch to card list under 640px · scroll = keep table and scroll horizontally. */
  mobile?: 'cards' | 'scroll';
  className?: string;
  style?: React.CSSProperties;
}

export declare function DataTable<Row = any>(props: DataTableProps<Row>): JSX.Element;

/** Two-line primary cell: bold name + mono code, optional leading avatar. */
export interface CellMainProps { title: React.ReactNode; subtitle?: React.ReactNode; leading?: React.ReactNode; }
export declare function CellMain(props: CellMainProps): JSX.Element;
