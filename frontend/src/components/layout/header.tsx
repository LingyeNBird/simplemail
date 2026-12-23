import * as React from 'react'
import { useLocation } from 'react-router-dom'
import { Search, Sparkles } from 'lucide-react'
import { matchNavRoute } from '@/config/navigation'
import { useAuth } from '@/context/auth-context'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { NotificationBell } from '@/components/notification-bell'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'

export function Header({ onOpenSearch }: { onOpenSearch: () => void }) {
  const { pathname } = useLocation()
  const { demo } = useAuth()

  const current = React.useMemo(() => matchNavRoute(pathname), [pathname])

  return (
    <header className='bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-10 flex h-13 shrink-0 items-center gap-2 border-b px-4 backdrop-blur'>
      <SidebarTrigger className='-ml-1' />
      <Separator orientation='vertical' className='mr-1.5 h-4' />

      <div className='flex items-center gap-1.5 text-sm min-w-0'>
        <span className='hidden text-muted-foreground sm:inline'>{current.groupLabel}</span>
        <span className='hidden text-muted-foreground/50 sm:inline'>/</span>
        <span className='truncate font-medium'>{current.title}</span>
      </div>

      <div className='ml-auto flex items-center gap-2'>
        {demo && (
          <Badge variant='info' className='hidden gap-1 font-normal sm:inline-flex'>
            <Sparkles className='size-3' />
            本地演示模式
          </Badge>
        )}

        <Button
          variant='outline'
          size='sm'
          onClick={onOpenSearch}
          className='text-muted-foreground h-8 w-8 justify-center px-0 sm:w-52 sm:justify-between sm:px-2.5'
        >
          <span className='flex items-center gap-2'>
            <Search className='size-3.5' />
            <span className='hidden text-xs font-normal sm:inline'>搜索或跳转...</span>
          </span>
          <kbd className='bg-muted text-muted-foreground pointer-events-none hidden h-5 items-center gap-0.5 rounded border px-1.5 font-mono text-[10px] font-medium sm:inline-flex'>
            ⌘K
          </kbd>
        </Button>

        <NotificationBell />
        <ThemeSwitch />
        <ProfileDropdown />
      </div>
    </header>
  )
}
