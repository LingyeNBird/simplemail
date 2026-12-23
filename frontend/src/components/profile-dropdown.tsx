import { useNavigate } from 'react-router-dom'
import { BookOpen, Copy, KeyRound, LogOut, Shield, User as UserIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { copyToClipboard } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function ProfileDropdown() {
  const { account, apiKey, demo, enterDemoMode, logout } = useAuth()
  const navigate = useNavigate()

  const initials = (account?.username || 'U').slice(0, 2).toUpperCase()

  const handleCopyKey = async () => {
    const ok = await copyToClipboard(apiKey)
    if (ok) toast.success('API Key 已复制到剪贴板')
    else toast.error('复制失败')
  }

  const handleSwitchDemoRole = async () => {
    const target = account?.is_admin ? 'user' : 'admin'
    await enterDemoMode(target)
    toast.success(`已切换至演示${target === 'admin' ? '管理员' : '普通用户'}视角`)
    navigate('/')
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant='ghost' className='relative h-8 w-8 rounded-full p-0'>
          <Avatar className='size-8 border'>
            <AvatarFallback className='bg-primary/10 text-primary text-xs font-semibold'>
              {initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-56' align='end' forceMount>
        <DropdownMenuLabel className='font-normal'>
          <div className='flex flex-col gap-1'>
            <div className='flex flex-wrap items-center gap-1.5'>
              <p className='text-sm leading-none font-medium text-foreground'>
                {account?.username || '用户'}
              </p>
              <span className='rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground'>
                {account?.is_admin ? '管理员' : '普通用户'}
              </span>
              {account?.current_key?.scope === 'read_only' && (
                <span className='bg-warning/15 text-warning rounded px-1.5 py-0.5 text-[10px] font-medium'>
                  只读
                </span>
              )}
              {(account?.current_key?.allowed_domain_ids?.length ?? 0) > 0 && (
                <span className='bg-info/15 text-info rounded px-1.5 py-0.5 text-[10px] font-medium'>
                  限 {account?.current_key?.allowed_domain_ids.length} 域名
                </span>
              )}
            </div>
            <p className='font-mono text-[11px] leading-none text-muted-foreground truncate'>
              {apiKey ? `${apiKey.slice(0, 14)}••••` : '—'}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={handleCopyKey}>
            <Copy className='size-4' />
            <span>复制 API Key</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate('/api-keys')}>
            <KeyRound className='size-4' />
            <span>API 密钥管理</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate('/api-docs')}>
            <BookOpen className='size-4' />
            <span>API 文档</span>
          </DropdownMenuItem>
          {demo && (
            <DropdownMenuItem onClick={handleSwitchDemoRole}>
              {account?.is_admin ? <UserIcon className='size-4' /> : <Shield className='size-4' />}
              <span>切换为{account?.is_admin ? '普通用户' : '管理员'}视角</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant='destructive'
          onClick={() => {
            logout()
            navigate('/auth')
          }}
        >
          <LogOut className='size-4' />
          <span>退出登录</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
