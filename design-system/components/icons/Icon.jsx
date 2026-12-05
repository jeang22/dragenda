import React from 'react';
import { ICON_DATA } from './icon-data.js';

export const IconNames = Object.keys(ICON_DATA);

export function Icon({ name, size = 18, strokeWidth = 1.75, color, title, className = '', style, ...rest }) {
  const inner = ICON_DATA[name];
  if (!inner && typeof console !== 'undefined') console.warn('[DrObras Icon] unknown icon "' + name + '"');
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color || 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={('do-icon ' + className).trim()}
      style={{ flexShrink: 0, display: 'block', ...style }}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: (title ? '<title>' + title + '</title>' : '') + (inner || '') }}
      {...rest}
    />
  );
}
