import * as React from 'react'
import { cn } from '@/lib/utils'

interface PageShellProps {
  children: React.ReactNode
  size?: 'default' | 'narrow'
  className?: string
}

export function PageShell({ children, size = 'default', className }: PageShellProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full space-y-5 p-4 sm:space-y-6 sm:p-6',
        size === 'narrow' ? 'max-w-5xl' : 'max-w-6xl',
        className
      )}
    >
      {children}
    </div>
  )
}
