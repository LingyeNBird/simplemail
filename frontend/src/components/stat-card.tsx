import * as React from 'react'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export type StatCardTone = 'primary' | 'info' | 'success' | 'warning' | 'neutral'

const TONE_STYLES: Record<StatCardTone, { iconBox: string; value?: string }> = {
  primary: {
    iconBox: 'bg-primary/12 text-primary ring-1 ring-primary/20',
  },
  info: {
    iconBox: 'bg-info/12 text-info ring-1 ring-info/20',
  },
  success: {
    iconBox: 'bg-success/12 text-success ring-1 ring-success/20',
  },
  warning: {
    iconBox: 'bg-warning/12 text-warning ring-1 ring-warning/25',
    value: 'text-warning',
  },
  neutral: {
    iconBox: 'bg-muted/80 text-muted-foreground ring-1 ring-border/70',
  },
}

export interface StatCardProps {
  label: string
  value: React.ReactNode
  caption?: string
  icon?: React.ComponentType<{ className?: string }>
  tone?: StatCardTone
  onClick?: () => void
  className?: string
}

export function StatCard({
  label,
  value,
  caption,
  icon: Icon,
  tone = 'neutral',
  onClick,
  className,
}: StatCardProps) {
  const interactive = Boolean(onClick)
  const styles = TONE_STYLES[tone]

  return (
    <Card
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      className={cn(
        'group gap-0 p-4.5 shadow-none transition-all duration-150',
        interactive && 'cursor-pointer hover:border-primary/45 hover:bg-muted/20 hover:shadow-xs',
        className
      )}
    >
      <div className='flex items-center justify-between gap-2'>
        <span className='text-[13px] font-medium text-muted-foreground'>{label}</span>
        {Icon && (
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-150',
              interactive && 'group-hover:scale-105',
              styles.iconBox
            )}
          >
            <Icon className='size-4' />
          </div>
        )}
      </div>

      <div className='mt-3 flex items-end justify-between gap-2'>
        <div
          className={cn(
            'text-kpi-value font-semibold tracking-tight tabular-nums',
            styles.value
          )}
        >
          {value}
        </div>
        {!caption && interactive && (
          <ArrowUpRight className='size-3.5 shrink-0 text-muted-foreground/50 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary' />
        )}
      </div>

      {caption && (
        <div className='mt-2.5 flex items-center justify-between gap-2'>
          <p className='truncate text-xs text-muted-foreground'>{caption}</p>
          {interactive && (
            <ArrowUpRight className='size-3.5 shrink-0 text-muted-foreground/50 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary' />
          )}
        </div>
      )}
    </Card>
  )
}

export function StatCardSkeleton() {
  return (
    <Card className='gap-0 p-4.5 shadow-none'>
      <div className='flex items-center justify-between'>
        <Skeleton className='h-4 w-24' />
        <Skeleton className='size-8 rounded-lg' />
      </div>
      <Skeleton className='mt-3 h-8 w-20' />
    </Card>
  )
}
