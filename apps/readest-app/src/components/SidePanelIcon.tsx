import type { SVGProps } from 'react';

/** Nexus Knowledge panel icon: same outline in both states, mirrored for right panels. */
export default function SidePanelIcon({
  side = 'left',
  ...props
}: SVGProps<SVGSVGElement> & { side?: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden='true'
      width='20'
      height='20'
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.7'
      strokeLinecap='round'
      strokeLinejoin='round'
      {...props}
    >
      <rect x='3' y='5' width='18' height='14' rx='2' />
      <path d={side === 'left' ? 'M9 5v14' : 'M15 5v14'} />
    </svg>
  );
}
