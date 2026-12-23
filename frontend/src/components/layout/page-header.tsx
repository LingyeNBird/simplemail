import * as React from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', className)}>
      <div>
        <h1 className='text-page-title font-semibold tracking-tight'>{title}</h1>
        {description && (
          <p className='mt-0.5 text-page-description text-muted-foreground'>{description}</p>
        )}
      </div>
      {actions}
    </div>
  )
}
