import type { ComponentPropsWithoutRef, ReactElement } from 'react';
import { cn } from 'cn';

import {
  BRAND_MARK_INDICATOR_PATH,
  BRAND_MARK_PATH,
} from './brand-mark-geometry.js';

/** 标志保持静止，仅旋转外环表示加载。 */
export function BrandLoadingMark({
  className,
  ...props
}: ComponentPropsWithoutRef<'svg'>): ReactElement {
  return (
    <svg
      aria-hidden='true'
      focusable='false'
      viewBox='0 0 64 64'
      className={cn('size-12 shrink-0 text-primary', className)}
      fill='none'
      {...props}
    >
      <circle
        cx='32'
        cy='32'
        r='28'
        stroke='currentColor'
        strokeWidth='2'
        opacity='.12'
      />
      <g className='origin-center motion-safe:animate-spin'>
        <path
          d='M32 4a28 28 0 0 1 28 28'
          stroke='currentColor'
          strokeWidth='3'
          strokeLinecap='round'
        />
      </g>
      <g transform='translate(14 14) scale(1.125)'>
        <path
          d={BRAND_MARK_PATH}
          stroke='currentColor'
          strokeWidth='3'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path d={BRAND_MARK_INDICATOR_PATH} fill='currentColor' />
      </g>
    </svg>
  );
}
