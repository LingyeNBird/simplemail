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
        'mx-auto w-full space-y-6 p-5 sm:p-6',
        size === 'narrow' ? 'max-w-5xl' : 'max-w-6xl',
        className
      )}
    >
      {children}
    </div>
  )
}
