import React from 'react';

const TONES = ['brand', 'accent', 'success', 'info', 'warning', 'neutral'];

export function initialsOf(name = '') {
  const parts = String(name).trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-Z]/.test(p));
  if (!parts.length) return '?';
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] || ''))).toUpperCase();
}

export function Avatar({ name = '', src, initials, size = 'md', shape = 'circle', tone, className = '', style, ...rest }) {
  let t = tone;
  if (!t) { let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; t = TONES[h % TONES.length]; }
  const cls = ['do-avatar', 'do-tone-' + t, size !== 'md' && 'do-avatar--' + size, shape === 'rounded' && 'do-avatar--rounded', className].filter(Boolean).join(' ');
  return (
    <span className={cls} style={style} title={name || undefined} {...rest}>
      {src ? <img src={src} alt={name} /> : (initials || initialsOf(name))}
    </span>
  );
}
