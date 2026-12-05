import * as React from 'react';
import type { Tone } from './StatusPill';

/** Initials (or photo) avatar for people and companies. */
export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Full name — used for initials, title and auto tone. */
  name?: string;
  src?: string;
  /** Override computed initials. */
  initials?: string;
  /** xs 24 · sm 28 · md 32 · lg 40 · xl 56 */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  /** circle = people · rounded = companies / suppliers / obras */
  shape?: 'circle' | 'rounded';
  /** Defaults to a stable hash of `name`. */
  tone?: Tone;
}

export declare function Avatar(props: AvatarProps): JSX.Element;
