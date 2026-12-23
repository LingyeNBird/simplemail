import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  ChevronsUpDown,
  GitFork,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  APP_NAV_ITEMS,
  SIDEBAR_REPO_LINKS,
  resolveSiteTitle,
} from '@/config/navigation'
import { useAuth } from '@/context/auth-context'
import { copyToClipboard } from '@/lib/utils'
import { BrandLogo } from '@/components/brand-logo'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' aria-hidden='true' className={className}>
      <path d='M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' />
    </svg>
  )
}

export function AppSidebar({ pendingDomainsCount = 0 }: { pendingDomainsCount?: number }) {
  const { account, apiKey, publicSettings, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { setOpenMobile } = useSidebar()

  const isAdmin = Boolean(account?.is_admin)
  const siteTitle = resolveSiteTitle(publicSettings.site_title)
  const initials = (account?.username || 'U').slice(0, 2).toUpperCase()

  const workspaceNav = APP_NAV_ITEMS.filter((item) => item.group === 'workspace')
  const adminNav = APP_NAV_ITEMS.filter((item) => item.group === 'admin')

  const handleNav = (url: string) => {
    navigate(url)
    setOpenMobile(false)
  }

  const isActive = (url: string) => {
    if (url === '/') return location.pathname === '/'
    return location.pathname.startsWith(url)
  }

  return (
    <Sidebar variant='inset' collapsible='icon'>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size='lg'
              onClick={() => handleNav('/')}
              tooltip={siteTitle}
              className='data-[active=true]:bg-transparent hover:bg-sidebar-accent/70'
            >
              <div className='flex size-9 shrink-0 items-center justify-center group-data-[collapsible=icon]:size-7'>
                <BrandLogo className='size-9 group-data-[collapsible=icon]:size-7' />
              </div>
              <div className='grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden'>
                <span className='truncate font-semibold tracking-tight'>{siteTitle}</span>
                <span className='truncate text-[11px] text-muted-foreground'>临时邮箱平台</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>工作台</SidebarGroupLabel>
          <SidebarMenu>
            {workspaceNav.map((item) => {
              const badge =
                item.url === '/domains' && pendingDomainsCount > 0
                  ? String(pendingDomainsCount)
                  : undefined
              return (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    isActive={isActive(item.url)}
                    tooltip={item.title}
                    onClick={() => handleNav(item.url)}
                  >
                    <item.icon className='size-4' />
                    <span className='truncate group-data-[collapsible=icon]:hidden'>{item.title}</span>
                    {badge && (
                      <SidebarMenuBadge className='bg-warning/15 text-warning'>
                        {badge}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>管理后台</SidebarGroupLabel>
            <SidebarMenu>
              {adminNav.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    isActive={isActive(item.url)}
                    tooltip={item.title}
                    onClick={() => handleNav(item.url)}
                  >
                    <item.icon className='size-4' />
                    <span className='truncate group-data-[collapsible=icon]:hidden'>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {SIDEBAR_REPO_LINKS.map((repo) => (
            <SidebarMenuItem key={repo.id}>
              <SidebarMenuButton
                asChild
                size='lg'
                tooltip={`${repo.label} · ${repo.slug}`}
                className='group/gh text-sidebar-foreground/85 hover:text-sidebar-accent-foreground'
              >
                <a href={repo.url} target='_blank' rel='noopener noreferrer'>
                  <div className='bg-muted/60 flex size-7 shrink-0 items-center justify-center rounded-md border'>
                    {repo.id === 'upstream' ? (
                      <GitFork className='size-3.5' />
                    ) : (
                      <GitHubMark className='size-4' />
                    )}
                  </div>
                  <div className='grid flex-1 text-left text-xs leading-tight group-data-[collapsible=icon]:hidden'>
                    <span className='truncate font-medium'>{repo.label}</span>
                    <span className='truncate text-[11px] text-muted-foreground'>{repo.slug}</span>
                  </div>
                  <ArrowUpRight className='ml-auto size-3.5 text-muted-foreground transition-transform group-hover/gh:translate-x-0.5 group-hover/gh:-translate-y-0.5 group-data-[collapsible=icon]:hidden' />
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size='lg'
                  tooltip={account?.username || '用户'}
                  className='data-[state=open]:bg-sidebar-accent'
                >
                  <Avatar className='size-7 rounded-md border'>
                    <AvatarFallback className='rounded-md bg-primary/10 text-primary text-xs font-semibold'>
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className='grid flex-1 text-left text-xs leading-tight group-data-[collapsible=icon]:hidden'>
                    <span className='truncate font-medium'>{account?.username || '用户'}</span>
                    <span className='flex items-center gap-1 truncate text-[11px] text-muted-foreground'>
                      {isAdmin && <ShieldCheck className='size-3 text-success' />}
                      {isAdmin ? '管理员' : '普通用户'}
                    </span>
                  </div>
                  <ChevronsUpDown className='ml-auto size-3.5 text-muted-foreground group-data-[collapsible=icon]:hidden' />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side='right' align='end' sideOffset={8} className='w-56'>
                <DropdownMenuLabel className='font-normal'>
                  <div className='flex flex-col gap-0.5'>
                    <span className='text-sm font-medium text-foreground'>{account?.username}</span>
                    <span className='font-mono text-[11px] text-muted-foreground truncate'>
                      {apiKey ? `${apiKey.slice(0, 16)}••••` : ''}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={async () => {
                    const ok = await copyToClipboard(apiKey)
                    if (ok) toast.success('API Key 已复制')
                  }}
                >
                  <KeyRound className='size-4' />
                  <span>复制我的 API Key</span>
                </DropdownMenuItem>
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
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
