import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { Copy, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { APP_NAV_ITEMS } from '@/config/navigation'
import { useAuth } from '@/context/auth-context'
import { useTheme } from '@/context/theme-context'
import { copyToClipboard } from '@/lib/utils'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'

interface CommandMenuProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CommandMenu({ open, onOpenChange }: CommandMenuProps) {
  const navigate = useNavigate()
  const { account, apiKey, logout } = useAuth()
  const { setTheme } = useTheme()

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [open, onOpenChange])

  const runCommand = (fn: () => void) => {
    onOpenChange(false)
    fn()
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder='输入页面名称、命令或快捷操作...' />
      <CommandList>
        <CommandEmpty>未找到匹配的命令</CommandEmpty>
        <CommandGroup heading='页面导航'>
          {APP_NAV_ITEMS.filter((item) => !item.adminOnly || account?.is_admin).map((item) => (
            <CommandItem key={item.url} onSelect={() => runCommand(() => navigate(item.url))}>
              <item.icon className='size-4' />
              <span>{item.title}</span>
              {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading='快捷操作'>
          <CommandItem
            onSelect={() =>
              runCommand(async () => {
                const ok = await copyToClipboard(apiKey)
                if (ok) toast.success('API Key 已复制到剪贴板')
              })
            }
          >
            <Copy className='size-4' />
            <span>复制我的 API Key</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              runCommand(() => {
                logout()
                navigate('/auth')
              })
            }
          >
            <LogOut className='size-4' />
            <span>退出当前账号</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading='外观主题'>
          <CommandItem onSelect={() => runCommand(() => setTheme('light'))}>
            <Sun className='size-4' />
            <span>浅色模式</span>
          </CommandItem>
          <CommandItem onSelect={() => runCommand(() => setTheme('dark'))}>
            <Moon className='size-4' />
            <span>深色模式</span>
          </CommandItem>
          <CommandItem onSelect={() => runCommand(() => setTheme('system'))}>
            <Monitor className='size-4' />
            <span>跟随系统</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
