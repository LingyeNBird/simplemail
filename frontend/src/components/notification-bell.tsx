import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, Megaphone } from 'lucide-react'
import { useAuth } from '@/context/auth-context'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

const SEEN_ANNOUNCEMENT_KEY = 'tm_seen_announcement'

export function NotificationBell() {
  const { account, publicSettings } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)

  const announcement = publicSettings.announcement?.trim() || ''

  const [seenAnnouncement, setSeenAnnouncement] = React.useState<string>(() => {
    try {
      return localStorage.getItem(SEEN_ANNOUNCEMENT_KEY) || ''
    } catch {
      return ''
    }
  })

  const hasUnread = Boolean(announcement) && seenAnnouncement !== announcement

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen && announcement && seenAnnouncement !== announcement) {
      setSeenAnnouncement(announcement)
      try {
        localStorage.setItem(SEEN_ANNOUNCEMENT_KEY, announcement)
      } catch {}
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant='ghost'
          size='icon-sm'
          className='relative size-8 rounded-md'
          aria-label='查看全站通知'
        >
          <Bell className='size-4' />
          {hasUnread && (
            <span className='bg-primary ring-background absolute top-1.5 right-1.5 size-2 rounded-full ring-2' />
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align='end' className='w-80 overflow-hidden p-0'>
        <div className='flex items-center justify-between border-b px-4 py-3'>
          <span className='text-sm font-semibold'>通知与公告</span>
          {announcement && (
            <span className='text-[11px] text-muted-foreground'>全站公告</span>
          )}
        </div>

        <div className='p-4'>
          {announcement ? (
            <div className='flex items-start gap-3'>
              <div className='bg-primary/12 text-primary ring-primary/20 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ring-1'>
                <Megaphone className='size-3.5' />
              </div>
              <p className='text-xs leading-relaxed whitespace-pre-wrap text-foreground'>
                {announcement}
              </p>
            </div>
          ) : (
            <div className='flex flex-col items-center justify-center py-6 text-center'>
              <Bell className='mb-2 size-5 text-muted-foreground/50' />
              <p className='text-xs text-muted-foreground'>暂无全站公告</p>
            </div>
          )}
        </div>

        {account?.is_admin && (
          <div className='bg-muted/25 border-t px-3 py-2'>
            <Button
              variant='ghost'
              size='sm'
              className='h-7 w-full justify-between px-2 text-xs text-muted-foreground hover:text-foreground'
              onClick={() => {
                setOpen(false)
                navigate('/admin/settings')
              }}
            >
              <span>管理全站公告</span>
              <ArrowRight className='size-3.5' />
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
