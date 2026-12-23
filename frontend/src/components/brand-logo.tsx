import * as React from 'react'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  className?: string
}

/**
 * Simple Mail — Frameless Bauhaus Folded Geometric Envelope
 * Pure 45° Swiss geometric color blocks with true transparent negative-space seams.
 */
export function BrandLogo({ className }: BrandLogoProps) {
  const maskId = React.useId()

  return (
    <svg
      viewBox='0 0 100 100'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      aria-label='Simple Mail logo'
      className={cn('size-9 shrink-0', className)}
    >
      <defs>
        <mask id={maskId}>
          {/* Envelope silhouette */}
          <rect x='2' y='13' width='96' height='74' rx='14' fill='white' />
          {/* Transparent 45° negative-space seams */}
          <line
            x1='1'
            y1='12'
            x2='77'
            y2='88'
            stroke='black'
            strokeWidth='6.5'
            strokeLinecap='round'
          />
          <line
            x1='99'
            y1='12'
            x2='50'
            y2='61'
            stroke='black'
            strokeWidth='6.5'
            strokeLinecap='round'
          />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        {/* Left-bottom Cobalt Blue block */}
        <polygon points='2,13 76,87 2,87' fill='#1F62F2' />

        {/* Right-bottom Golden Amber block */}
        <polygon points='98,13 98,87 76,87 50,61' fill='#F9BD14' />

        {/* Top center Vermilion Red flap */}
        <polygon points='2,13 62,13 80,31 50,61' fill='#EC3B3B' />

        {/* Top-right Warm Ivory corner highlight wedge */}
        <polygon points='62,13 98,13 80,31' fill='#F2EEE4' />
      </g>
    </svg>
  )
}
