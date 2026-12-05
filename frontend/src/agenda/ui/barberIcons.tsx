import { forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

type CreateIconOptions = {
  displayName: string;
  render: (props: LucideProps) => React.ReactNode;
};

function createLucideIcon({ displayName, render }: CreateIconOptions): LucideIcon {
  const Component = forwardRef<SVGSVGElement, LucideProps>(
    ({ color = 'currentColor', size = 24, strokeWidth = 1.8, ...rest }, ref) => (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...rest}
      >
        {render({ color, size, strokeWidth, ...rest })}
      </svg>
    )
  ) as unknown as LucideIcon;

  (Component as any).displayName = displayName;
  return Component;
}

export const IconScissors = createLucideIcon({
  displayName: 'IconScissors',
  render: () => (
    <>
      <path d="M4 4l8 8" />
      <path d="M12 12l8 8" />
      <path d="M12 12l8-8" />
      <path d="M12 12L4 20" />
      <circle cx="6" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
    </>
  ),
});

export const IconRazor = createLucideIcon({
  displayName: 'IconRazor',
  render: () => (
    <>
      <path d="M8 7h8" />
      <path d="M9 7v10" />
      <path d="M15 7v10" />
      <path d="M7 17h10" />
      <path d="M11 17v3" />
      <path d="M13 17v3" />
      <path d="M10 11h4" />
    </>
  ),
});

export const IconChair = createLucideIcon({
  displayName: 'IconChair',
  render: () => (
    <>
      <path d="M7 7h10" />
      <path d="M8 7v6" />
      <path d="M16 7v6" />
      <path d="M6 13h12" />
      <path d="M7 13v7" />
      <path d="M17 13v7" />
      <path d="M9 20h6" />
    </>
  ),
});

export const IconBeard = createLucideIcon({
  displayName: 'IconBeard',
  render: () => (
    <>
      <path d="M7 10c0 2.5 2.2 4.5 5 4.5s5-2 5-4.5" />
      <path d="M6.5 10c-1 6 2 10 5.5 10s6.5-4 5.5-10" />
      <path d="M9 14.5c.5 1 1.5 1.7 3 1.7s2.5-.7 3-1.7" />
    </>
  ),
});

export const IconBarberPole = createLucideIcon({
  displayName: 'IconBarberPole',
  render: () => (
    <>
      <path d="M10 3h4" />
      <path d="M9 21h6" />
      <path d="M10 21V3" />
      <path d="M14 21V3" />
      <path d="M10 6l4 3" />
      <path d="M10 11l4 3" />
      <path d="M10 16l4 3" />
    </>
  ),
});
