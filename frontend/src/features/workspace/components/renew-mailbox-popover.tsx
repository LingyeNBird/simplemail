import * as React from 'react'
import { Loader2, RotateCw } from 'lucide-react'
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
]

interface RenewMailboxPopoverProps {
  mailbox: Mailbox
  onRenewed: (mailbox: Mailbox) => void
  trigger?: React.ReactNode
}

export function RenewMailboxPopover({ mailbox, onRenewed, trigger }: RenewMailboxPopoverProps) {
  const [open, setOpen] = React.useState(false)
  const [minutes, setMinutes] = React.useState(30)
  const [loading, setLoading] = React.useState(false)

  const handleRenew = async () => {
    setLoading(true)
    try {
      const updated = await api.renewMailbox(mailbox.id, minutes)
      toast.success(`已续期 ${minutes} 分钟：${updated.full_address}`)
      onRenewed(updated)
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
            className='h-6 px-2 text-[11px]'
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
          <div className='text-sm font-medium'>恢复并续期邮箱</div>
          <p className='mt-0.5 text-xs text-muted-foreground'>
            选择新的保留时长，续期后立即恢复收件。
          </p>
        </div>
        <div className='grid grid-cols-3 gap-1.5'>
          {DURATION_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type='button'
              size='sm'
              variant={minutes === opt.value ? 'default' : 'outline'}
              className='h-7 px-2 text-xs'
              onClick={() => setMinutes(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
        <Button size='sm' className='w-full' onClick={handleRenew} disabled={loading}>
          {loading && <Loader2 className='size-3.5 animate-spin' />}
          确认续期 {minutes >= 60 ? `${minutes / 60} 小时` : `${minutes} 分钟`}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
