import * as React from 'react';

/** Lucide icon names bundled with DrObras (see assets/icons/ for the raw SVGs). */
export type IconName =
  | 'arrow-down' | 'arrow-down-up' | 'arrow-left' | 'arrow-right' | 'arrow-up' | 'arrow-up-right'
  | 'banknote' | 'bell' | 'briefcase' | 'building' | 'building-2' | 'calculator' | 'calendar' | 'calendar-days' | 'calendar-range'
  | 'camera' | 'chart-column' | 'chart-line' | 'chart-pie' | 'check' | 'chevron-down' | 'chevron-left' | 'chevron-right' | 'chevron-up' | 'chevrons-up-down'
  | 'circle-alert' | 'circle-check' | 'circle-dollar-sign' | 'circle-dot' | 'circle-help' | 'circle-x' | 'clipboard-check' | 'clipboard-list' | 'clock'
  | 'cloud-rain' | 'cloud-sun' | 'columns-3' | 'construction' | 'copy' | 'dollar-sign' | 'download' | 'ellipsis' | 'ellipsis-vertical' | 'external-link'
  | 'eye' | 'eye-off' | 'file-plus' | 'file-text' | 'filter-x' | 'flag' | 'globe' | 'grip-vertical' | 'hammer' | 'hard-hat' | 'history' | 'hourglass' | 'house'
  | 'image' | 'info' | 'kanban' | 'key-round' | 'layers' | 'layout-grid' | 'link' | 'list' | 'list-checks' | 'lock' | 'log-out' | 'mail' | 'map' | 'map-pin'
  | 'menu' | 'message-square' | 'minus' | 'monitor' | 'moon' | 'notebook-pen' | 'package' | 'palette' | 'panel-left' | 'paperclip' | 'pencil' | 'percent'
  | 'phone' | 'plug' | 'plus' | 'printer' | 'qr-code' | 'receipt' | 'refresh-cw' | 'ruler' | 'scan-line' | 'search' | 'send' | 'settings' | 'share'
  | 'shield-check' | 'shopping-cart' | 'sliders-horizontal' | 'smartphone' | 'square-pen' | 'star' | 'sun' | 'trash-2' | 'trending-down' | 'trending-up'
  | 'triangle-alert' | 'truck' | 'upload' | 'user' | 'user-plus' | 'users' | 'wallet' | 'warehouse' | 'wrench' | 'x';

export declare const IconNames: IconName[];

export interface IconProps extends Omit<React.SVGProps<SVGSVGElement>, 'name'> {
  /** Lucide icon name. */
  name: IconName;
  /** Pixel size. 16 in dense UI, 18 default (nav, inputs), 20–24 for empty states. */
  size?: number;
  /** Stroke width. Brand default 1.75 — never go above 2. */
  strokeWidth?: number;
  /** Defaults to currentColor. */
  color?: string;
  /** Accessible label. Omit for decorative icons (aria-hidden). */
  title?: string;
}

export declare function Icon(props: IconProps): JSX.Element;
