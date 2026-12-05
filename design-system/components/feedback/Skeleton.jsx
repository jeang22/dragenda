import React from 'react';

export function Skeleton({ width = '100%', height = 12, radius, circle = false, lines, gap = 8, className = '', style }) {
  if (lines && lines > 1) {
    return (
      <span className={('do-skeleton-lines ' + className).trim()} style={{ gap, ...style }} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className="do-skeleton" style={{ width: i === lines - 1 ? '60%' : width, height, borderRadius: radius }} />
        ))}
      </span>
    );
  }
  return <span className={('do-skeleton ' + className).trim()} aria-hidden="true" style={{ width: circle ? height : width, height, borderRadius: circle ? '50%' : radius, ...style }} />;
}
