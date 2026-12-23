import * as React from 'react'
import { Infinity as InfinityIcon, Loader2, RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import type { Mailbox } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

const DURATION_OPTIONS = [
  { label: '15 分钟', value: 15 },
  { label: '30 分钟', value: 30 },
  { label: '1 小时', value: 60 },
  { label: '3 小时', value: 180 },
  { label: '6 小时', value: 360 },
] as const

type RenewChoice = number | 'permanent'

interface RenewMailboxPopoverProps {
  mailbox: Mailbox
  expired?: boolean
  canPin?: boolean
  onRenewed: (mailbox: Mailbox) => void
  trigger?: React.ReactNode
}

export function RenewMailboxPopover({
  mailbox,
  expired = true,
  canPin = true,
  onRenewed,
  trigger,
}: RenewMailboxPopoverProps) {
  const [open, setOpen] = React.useState(false)
  const [choice, setChoice] = React.useState<RenewChoice>(30)
  const [loading, setLoading] = React.useState(false)

  const formatDuration = (m: number) => (m >= 60 ? `${m / 60} 小时` : `${m} 分钟`)

  const handleRenew = async () => {
    setLoading(true)
    try {
      if (choice === 'permanent') {
        const updated = await api.pinMailbox(mailbox.id, true)
        toast.success(`已固定为永久邮箱：${updated.full_address}`)
        onRenewed(updated)
      } else {
        const updated = await api.renewMailbox(mailbox.id, choice)
        toast.success(
          expired
            ? `已恢复并续期 ${formatDuration(choice)}：${updated.full_address}`
            : `已延长 ${formatDuration(choice)}：${updated.full_address}`
        )
        onRenewed(updated)
      }
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '续期失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger || (
          <Button
            size='sm'
            variant='outline'
            className='h-6 shrink-0 px-2 text-[11px]'
            onClick={(e) => e.stopPropagation()}
          >
            <RotateCw className='size-3' />
            续期
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='w-64 space-y-3'
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className='text-sm font-medium'>{expired ? '恢复并续期邮箱' : '延长邮箱有效期'}</div>
          <p className='mt-0.5 text-xs text-muted-foreground'>
            {expired
              ? '选择新的保留时长，续期后立即恢复收件。'
              : '在当前剩余时间基础上顺延有效期，或直接设为永久。'}
          </p>
        </div>
        <div className='grid grid-cols-3 gap-1.5'>
          {DURATION_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type='button'
              size='sm'
              variant={choice === opt.value ? 'default' : 'outline'}
              className='h-7 px-2 text-xs'
              onClick={() => setChoice(opt.value)}
            >
              {expired ? opt.label : `+${opt.label}`}
            </Button>
          ))}
          <Button
            type='button'
            size='sm'
            variant={choice === 'permanent' ? 'default' : 'outline'}
            className='h-7 gap-1 px-2 text-xs'
            disabled={!canPin}
            title={!canPin ? '当前账号不允许永久固定邮箱' : undefined}
            onClick={() => setChoice('permanent')}
          >
            <InfinityIcon className='size-3.5' />
            永久
          </Button>
        </div>
        <Button size='sm' className='w-full' onClick={handleRenew} disabled={loading}>
          {loading && <Loader2 className='size-3.5 animate-spin' />}
          {choice === 'permanent'
            ? '确认设为永久固定'
            : expired
              ? `确认续期 ${formatDuration(choice)}`
              : `确认延长 +${formatDuration(choice)}`}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
