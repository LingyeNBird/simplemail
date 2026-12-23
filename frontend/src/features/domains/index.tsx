import * as React from 'react'
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Copy,
  Globe,
  Layers,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Server,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { api } from '@/lib/api'
import { copyToClipboard, formatRelativeTime } from '@/lib/utils'
import type { Domain, DomainGroup } from '@/types/api'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { usePageActive, usePageSync } from '@/components/layout/keep-alive-pages'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { SearchInput } from '@/components/search-input'
import { StatCard } from '@/components/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AddDomainDialog } from '@/features/domains/components/add-domain-dialog'

type StatusFilter = 'all' | 'active' | 'pending' | 'disabled'

export function DomainsPage() {
  const { account, publicSettings } = useAuth()
  const isAdmin = Boolean(account?.is_admin)
  const isReadOnlyKey = account?.current_key?.scope === 'read_only'
  const canAddDomain = !isReadOnlyKey && (isAdmin || account?.can_submit_domain !== false)

  const [domains, setDomains] = React.useState<Domain[]>([])
  const [groups, setGroups] = React.useState<DomainGroup[]>([])
  const [loading, setLoading] = React.useState(true)
  const [activeView, setActiveView] = React.useState<'domains' | 'hostnames' | 'groups'>('domains')
  const [search, setSearch] = React.useState('')
  const [hostnameSearch, setHostnameSearch] = React.useState('')
  const [groupSearch, setGroupSearch] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all')
  const [hostnameFilter, setHostnameFilter] = React.useState<string | null>(null)
  const [hostPopoverOpen, setHostPopoverOpen] = React.useState(false)
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(new Set())

  const [addOpen, setAddOpen] = React.useState(false)
  const [editHostTarget, setEditHostTarget] = React.useState<Domain | null>(null)
  const [editHostValue, setEditHostValue] = React.useState('')
  const [savingHost, setSavingHost] = React.useState(false)

  // Domain -> Groups dialog state
  const [editGroupsDomain, setEditGroupsDomain] = React.useState<Domain | null>(null)
  const [editDomainGroupIds, setEditDomainGroupIds] = React.useState<number[]>([])
  const [savingDomainGroups, setSavingDomainGroups] = React.useState(false)

  // Group CRUD dialog state
  const [groupDialogOpen, setGroupDialogOpen] = React.useState(false)
  const [editingGroup, setEditingGroup] = React.useState<DomainGroup | null>(null)
  const [groupName, setGroupName] = React.useState('')
  const [groupDesc, setGroupDesc] = React.useState('')
  const [groupDomainIds, setGroupDomainIds] = React.useState<number[]>([])
  const [groupDomainSearch, setGroupDomainSearch] = React.useState('')
  const [savingGroup, setSavingGroup] = React.useState(false)

  const [confirmAction, setConfirmAction] = React.useState<{
    title: string
    description: string
    destructive?: boolean
    onConfirm: () => Promise<void>
  } | null>(null)

  const isPageActive = usePageActive()

  const loadDomains = React.useCallback(async (force = false) => {
    try {
      const [list, groupList] = await Promise.all([
        api.listDomains({ force }),
        isAdmin ? api.admin.listDomainGroups({ force }).catch(() => []) : Promise.resolve([]),
      ])
      setDomains(list)
      setGroups(groupList)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载域名列表失败')
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  React.useEffect(() => {
    loadDomains()
  }, [loadDomains])

  usePageSync(['domains', 'domainGroups'], () => {
    loadDomains(false)
  })

  // Auto-poll pending domains every 8s (paused while page is inactive)
  const pendingIds = React.useMemo(
    () => domains.filter((d) => d.status === 'pending').map((d) => d.id),
    [domains]
  )

  React.useEffect(() => {
    if (!isPageActive || pendingIds.length === 0) return
    const timer = setInterval(async () => {
      let changed = false
      for (const id of pendingIds) {
        try {
          const st = await api.getDomainStatus(id)
          if (st.status === 'active') {
            toast.success(`域名 ${st.domain} MX 验证通过，已自动激活`)
            changed = true
          }
        } catch {}
      }
      if (changed) loadDomains(true)
    }, 8000)
    return () => clearInterval(timer)
  }, [isPageActive, pendingIds, loadDomains])

  const knownHostnames = React.useMemo(
    () => Array.from(new Set(domains.map((d) => d.hostname).filter(Boolean))),
    [domains]
  )

  const hostnameStats = React.useMemo(() => {
    const map = new Map<string, { total: number; active: number }>()
    for (const d of domains) {
      if (!d.hostname) continue
      const prev = map.get(d.hostname) || { total: 0, active: 0 }
      prev.total++
      if (d.is_active && d.status !== 'pending') prev.active++
      map.set(d.hostname, prev)
    }
    return Array.from(map.entries())
      .map(([hostname, stat]) => ({ hostname, count: stat.total, activeCount: stat.active }))
      .sort((a, b) => b.count - a.count || a.hostname.localeCompare(b.hostname))
  }, [domains])

  const filteredHostnames = React.useMemo(() => {
    const q = hostnameSearch.trim().toLowerCase()
    if (!q) return hostnameStats
    return hostnameStats.filter((h) => h.hostname.toLowerCase().includes(q))
  }, [hostnameStats, hostnameSearch])

  const groupMap = React.useMemo(() => {
    const m = new Map<number, DomainGroup>()
    for (const g of groups) m.set(g.id, g)
    return m
  }, [groups])

  const domainMap = React.useMemo(() => {
    const m = new Map<number, Domain>()
    for (const d of domains) m.set(d.id, d)
    return m
  }, [domains])

  const filteredGroups = React.useMemo(() => {
    const q = groupSearch.trim().toLowerCase()
    if (!q) return groups
    return groups.filter(
      (g) => g.name.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q)
    )
  }, [groups, groupSearch])

  const filteredModalDomains = React.useMemo(() => {
    const q = groupDomainSearch.trim().toLowerCase()
    if (!q) return domains
    return domains.filter((d) => d.domain.toLowerCase().includes(q))
  }, [domains, groupDomainSearch])

  const openCreateGroupDialog = () => {
    setEditingGroup(null)
    setGroupName('')
    setGroupDesc('')
    setGroupDomainIds([])
    setGroupDomainSearch('')
    setGroupDialogOpen(true)
  }

  const openEditGroupDialog = (g: DomainGroup) => {
    setEditingGroup(g)
    setGroupName(g.name)
    setGroupDesc(g.description || '')
    setGroupDomainIds([...(g.domain_ids || [])])
    setGroupDomainSearch('')
    setGroupDialogOpen(true)
  }

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!groupName.trim()) return
    setSavingGroup(true)
    try {
      if (editingGroup) {
        await api.admin.updateDomainGroup(editingGroup.id, {
          name: groupName.trim(),
          description: groupDesc.trim(),
          domain_ids: groupDomainIds,
        })
        toast.success(`分组「${groupName.trim()}」已更新`)
      } else {
        await api.admin.createDomainGroup({
          name: groupName.trim(),
          description: groupDesc.trim(),
          domain_ids: groupDomainIds,
        })
        toast.success(`分组「${groupName.trim()}」已创建`)
      }
      setGroupDialogOpen(false)
      await loadDomains(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存分组失败')
    } finally {
      setSavingGroup(false)
    }
  }

  const handleSaveDomainGroups = async () => {
    if (!editGroupsDomain) return
    setSavingDomainGroups(true)
    try {
      await api.admin.setDomainGroups(editGroupsDomain.id, editDomainGroupIds)
      toast.success(`已更新 ${editGroupsDomain.domain} 的分组归属`)
      setEditGroupsDomain(null)
      await loadDomains(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新分组失败')
    } finally {
      setSavingDomainGroups(false)
    }
  }

  const counts = React.useMemo(() => {
    const active = domains.filter((d) => d.is_active && d.status !== 'pending').length
    const pending = domains.filter((d) => d.status === 'pending').length
    const disabled = domains.filter((d) => !d.is_active && d.status !== 'pending').length
    return { active, pending, disabled, hostnames: knownHostnames.length }
  }, [domains, knownHostnames])

  const filteredDomains = React.useMemo(() => {
    let list = domains
    if (statusFilter === 'active') list = list.filter((d) => d.is_active && d.status !== 'pending')
    if (statusFilter === 'pending') list = list.filter((d) => d.status === 'pending')
    if (statusFilter === 'disabled') list = list.filter((d) => !d.is_active && d.status !== 'pending')
    if (hostnameFilter) list = list.filter((d) => d.hostname === hostnameFilter)

    const q = search.trim()
    if (q) {
      try {
        const re = new RegExp(q, 'i')
        list = list.filter((d) => re.test(d.domain) || re.test(d.hostname || ''))
      } catch {
        const low = q.toLowerCase()
        list = list.filter(
          (d) => d.domain.toLowerCase().includes(low) || (d.hostname || '').toLowerCase().includes(low)
        )
      }
    }
    return list
  }, [domains, statusFilter, hostnameFilter, search])

  const allVisibleSelected =
    filteredDomains.length > 0 && filteredDomains.every((d) => selectedIds.has(d.id))

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredDomains.map((d) => d.id)))
    }
  }

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleToggleActive = async (d: Domain, active: boolean) => {
    try {
      await api.admin.toggleDomain(d.id, active)
      setDomains((prev) =>
        prev.map((item) =>
          item.id === d.id
            ? { ...item, is_active: active, status: active ? 'active' : 'disabled' }
            : item
        )
      )
      toast.success(`已${active ? '启用' : '停用'} ${d.domain}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换状态失败')
    }
  }

  const handleSaveHostname = async () => {
    if (!editHostTarget || !editHostValue.trim()) return
    setSavingHost(true)
    try {
      await api.admin.updateDomainHostname(editHostTarget.id, editHostValue.trim())
      setDomains((prev) =>
        prev.map((d) =>
          d.id === editHostTarget.id ? { ...d, hostname: editHostValue.trim() } : d
        )
      )
      toast.success('MX 目标主机名已更新')
      setEditHostTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新主机名失败')
    } finally {
      setSavingHost(false)
    }
  }

  const selectedArray = Array.from(selectedIds)
  const smtpIp = publicSettings.smtp_server_ip || '<服务器公网 IP>'

  return (
    <PageShell>
      <PageHeader
        title='域名池与接入'
        description='查看可用收件域名、实时 MX 验证进度，以及管理域名池与 Cloudflare 解析。'
        actions={
          <div className='flex flex-wrap items-center gap-2'>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant='outline' size='sm'>
                <BookOpen className='size-4' />
                DNS 配置指南
              </Button>
            </SheetTrigger>
            <SheetContent className='overflow-y-auto sm:max-w-lg'>
              <SheetHeader>
                <SheetTitle>自定义域名 DNS 配置指南</SheetTitle>
                <SheetDescription>
                  将域名 MX 记录指向本服务器后，后台每 30 秒自动验证并激活。
                </SheetDescription>
              </SheetHeader>
              <div className='space-y-5 px-5 pb-6'>
                {[
                  {
                    step: '1',
                    title: '准备域名并进入 DNS 控制台',
                    desc: '可使用任意注册商或 Cloudflare 托管的根域名或子域名（例如 mail.yourdomain.com）。',
                  },
                  {
                    step: '2',
                    title: '添加 MX / A / SPF 记录',
                    desc: '在 DNS 管理后台添加以下记录（点击右侧图标一键复制）：',
                  },
                  {
                    step: '3',
                    title: '提交域名并等待自动激活',
                    desc: '点击「添加域名」提交后，若 DNS 已生效将立即激活；否则进入待验证队列由后台自动轮询。',
                  },
                ].map((s) => (
                  <div key={s.step} className='flex gap-3'>
                    <div className='bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold'>
                      {s.step}
                    </div>
                    <div className='space-y-2 flex-1 min-w-0'>
                      <div className='text-sm font-medium'>{s.title}</div>
                      <p className='text-xs leading-relaxed text-muted-foreground'>{s.desc}</p>
                      {s.step === '2' && (
                        <div className='rounded-lg border divide-y text-xs font-mono'>
                          {[
                            { type: 'MX', host: '@', val: 'mail.yourdomain.com', prio: '10' },
                            { type: 'A', host: 'mail.yourdomain.com', val: smtpIp, prio: '—' },
                            { type: 'TXT', host: '@', val: `v=spf1 ip4:${smtpIp} ~all`, prio: '—' },
                          ].map((r, i) => (
                            <div key={i} className='flex items-center justify-between gap-2 px-3 py-2'>
                              <div className='min-w-0 space-y-0.5'>
                                <div className='flex items-center gap-1.5'>
                                  <Badge variant='secondary' className='font-mono text-[10px]'>
                                    {r.type}
                                  </Badge>
                                  <span className='text-muted-foreground'>{r.host}</span>
                                  {r.prio !== '—' && (
                                    <span className='text-[10px] text-muted-foreground'>优先级 {r.prio}</span>
                                  )}
                                </div>
                                <div className='truncate text-foreground'>{r.val}</div>
                              </div>
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                onClick={async () => {
                                  if (await copyToClipboard(r.val)) toast.success('已复制记录内容')
                                }}
                              >
                                <Copy className='size-3.5' />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SheetContent>
          </Sheet>

          {canAddDomain && (
            <Button size='sm' onClick={() => setAddOpen(true)}>
              <Plus className='size-4' />
              添加域名
            </Button>
          )}
          </div>
        }
      />

      {/* KPI Cards (shared StatCard for visual consistency with Overview) */}
      <div className='grid grid-cols-2 gap-3.5 sm:grid-cols-4'>
        <StatCard
          label='已启用域名'
          value={counts.active}
          icon={CheckCircle2}
          tone='success'
          onClick={() => {
            setActiveView('domains')
            setStatusFilter('active')
          }}
        />
        <StatCard
          label='待 MX 验证'
          value={counts.pending}
          icon={RefreshCw}
          tone={counts.pending > 0 ? 'warning' : 'neutral'}
          onClick={() => {
            setActiveView('domains')
            setStatusFilter('pending')
          }}
        />
        <StatCard
          label='已停用域名'
          value={counts.disabled}
          icon={Power}
          tone='neutral'
          onClick={() => {
            setActiveView('domains')
            setStatusFilter('disabled')
          }}
        />
        <StatCard
          label='MX 目标主机'
          value={counts.hostnames}
          icon={Server}
          tone='info'
          onClick={() => setActiveView('hostnames')}
        />
      </div>

      {/* Peer-Tab Data Card: Domains Table OR Hostnames Table (zero vertical stacking of unbounded lists) */}
      <Card className='gap-0 py-0 overflow-hidden'>
        {/* Peer View Switcher Header */}
        <div className='flex items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-4'>
          <div className='bg-muted/60 inline-flex max-w-full items-center overflow-x-auto rounded-lg p-0.5'>
            <button
              type='button'
              onClick={() => setActiveView('domains')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:gap-1.5 sm:px-3 ${
                activeView === 'domains'
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Globe className='hidden size-3.5 sm:inline' />
              域名列表
              <span className='text-[11px] opacity-70 tabular-nums'>({domains.length})</span>
            </button>
            <button
              type='button'
              onClick={() => setActiveView('hostnames')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:gap-1.5 sm:px-3 ${
                activeView === 'hostnames'
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Server className='hidden size-3.5 sm:inline' />
              主机名
              <span className='hidden sm:inline'>列表</span>
              <span className='text-[11px] opacity-70 tabular-nums'>({hostnameStats.length})</span>
            </button>
            {isAdmin && (
              <button
                type='button'
                onClick={() => setActiveView('groups')}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:gap-1.5 sm:px-3 ${
                  activeView === 'groups'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Layers className='hidden size-3.5 sm:inline' />
                域名分组
                <span className='text-[11px] opacity-70 tabular-nums'>({groups.length})</span>
              </button>
            )}
          </div>

          <Button
            size='sm'
            variant='outline'
            className='h-8 shrink-0 px-2 text-xs sm:px-2.5'
            onClick={() => loadDomains(true)}
            aria-label='刷新'
          >
            <RefreshCw className='size-3.5' />
            <span className='hidden sm:inline'>刷新</span>
          </Button>
        </div>

        {activeView === 'domains' ? (
          <div key='view-domains' className='animate-in fade-in-0 duration-150 motion-reduce:animate-none'>
            {/* Single-row Domains Toolbar with Searchable Faceted MX Hostname Popover */}
            <div className='flex flex-wrap items-center gap-2 border-b p-4'>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder='搜索域名或支持正则...'
                className='w-full sm:w-60'
              />

              <div className='bg-muted/60 inline-flex items-center rounded-md p-0.5'>
                {(
                  [
                    { id: 'all', label: `全部 ${domains.length}` },
                    { id: 'active', label: `启用 ${counts.active}` },
                    { id: 'pending', label: `待验证 ${counts.pending}` },
                    { id: 'disabled', label: `停用 ${counts.disabled}` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type='button'
                    onClick={() => setStatusFilter(tab.id)}
                    className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                      statusFilter === tab.id
                        ? 'bg-background text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Scalable Searchable Faceted Filter Popover for MX Hostname (works cleanly for 3, 20, or 200+ hostnames) */}
              {hostnameStats.length > 0 && (
                <div className='inline-flex items-center gap-1'>
                  <Popover open={hostPopoverOpen} onOpenChange={setHostPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type='button'
                        size='sm'
                        variant={hostnameFilter ? 'secondary' : 'outline'}
                        className='h-8 gap-1.5 px-2.5 text-xs font-normal'
                      >
                        <Server className='size-3.5 text-muted-foreground' />
                        <span>MX 主机名</span>
                        {hostnameFilter && (
                          <>
                            <span className='bg-border h-3.5 w-px' />
                            <span className='max-w-[140px] truncate font-mono text-[11px] font-medium'>
                              {hostnameFilter}
                            </span>
                          </>
                        )}
                        <ChevronDown className='size-3.5 opacity-60' />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align='start' className='w-72 p-0'>
                      <Command>
                        <CommandInput placeholder='搜索 MX 主机名...' className='h-9 text-xs' />
                        <CommandList className='max-h-64'>
                          <CommandEmpty>未找到匹配的主机名</CommandEmpty>
                          <CommandGroup>
                            {hostnameStats.map((item) => {
                              const selected = hostnameFilter === item.hostname
                              return (
                                <CommandItem
                                  key={item.hostname}
                                  value={item.hostname}
                                  onSelect={() => {
                                    setHostnameFilter(selected ? null : item.hostname)
                                    setHostPopoverOpen(false)
                                  }}
                                  className='flex items-center justify-between gap-2 text-xs'
                                >
                                  <div className='flex min-w-0 items-center gap-2'>
                                    <Check
                                      className={`size-3.5 shrink-0 ${
                                        selected ? 'opacity-100 text-primary' : 'opacity-0'
                                      }`}
                                    />
                                    <span className='truncate font-mono'>{item.hostname}</span>
                                  </div>
                                  <span className='shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums'>
                                    {item.count}
                                  </span>
                                </CommandItem>
                              )
                            })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>

                  {hostnameFilter && (
                    <Button
                      type='button'
                      size='icon-sm'
                      variant='ghost'
                      className='size-8 text-muted-foreground hover:text-foreground'
                      onClick={() => setHostnameFilter(null)}
                      title='清除主机名筛选'
                    >
                      <X className='size-3.5' />
                    </Button>
                  )}
                </div>
              )}
            </div>

        {/* Admin Bulk Action Bar */}
        {isAdmin && selectedArray.length > 0 && (
          <div className='bg-muted/60 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2'>
            <div className='text-xs font-medium'>
              已选择 <span className='font-semibold text-foreground'>{selectedArray.length}</span> 个域名
            </div>
            <div className='flex flex-wrap items-center gap-1.5'>
              <Button
                size='sm'
                variant='outline'
                className='h-7 text-xs'
                onClick={async () => {
                  await api.admin.batchToggle(selectedArray, true)
                  toast.success(`已批量启用 ${selectedArray.length} 个域名`)
                  setSelectedIds(new Set())
                  loadDomains()
                }}
              >
                <CheckCircle2 className='size-3.5 text-emerald-600' />
                批量启用
              </Button>
              <Button
                size='sm'
                variant='outline'
                className='h-7 text-xs'
                onClick={async () => {
                  await api.admin.batchToggle(selectedArray, false)
                  toast.success(`已批量停用 ${selectedArray.length} 个域名`)
                  setSelectedIds(new Set())
                  loadDomains()
                }}
              >
                批量停用
              </Button>
              <Button
                size='sm'
                variant='outline'
                className='text-destructive hover:bg-destructive/10 hover:text-destructive h-7 text-xs'
                onClick={() =>
                  setConfirmAction({
                    title: `批量删除 ${selectedArray.length} 个域名？`,
                    description: '各域名下的所有临时邮箱及邮件将被永久删除，此操作不可撤销。',
                    destructive: true,
                    onConfirm: async () => {
                      await api.admin.batchDelete(selectedArray)
                      toast.success(`已删除 ${selectedArray.length} 个域名`)
                      setSelectedIds(new Set())
                      loadDomains()
                    },
                  })
                }
              >
                <Trash2 className='size-3.5' />
                批量删除
              </Button>
              <Button
                size='sm'
                variant='destructive'
                className='h-7 text-xs'
                onClick={() =>
                  setConfirmAction({
                    title: `批量 CF 删除 ${selectedArray.length} 个域名？`,
                    description:
                      '将同时删除 Cloudflare 上的 MX DNS 记录与本地域名及其所有邮箱，此操作不可撤销。',
                    destructive: true,
                    onConfirm: async () => {
                      const res = await api.admin.batchCFDelete(selectedArray)
                      const okCount = (res.results || []).filter((r) => r.status === 'success').length
                      toast.success(`CF 批量删除完成：成功 ${okCount}/${selectedArray.length}`)
                      setSelectedIds(new Set())
                      loadDomains()
                    },
                  })
                }
              >
                <CloudOff className='size-3.5' />
                批量 CF 删除
              </Button>
            </div>
          </div>
        )}

        <CardContent className='p-0'>
          {/* Mobile Domain Card List (< md) */}
          <div className='divide-y md:hidden'>
            {loading ? (
              <div className='py-12 text-center'>
                <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
              </div>
            ) : filteredDomains.length === 0 ? (
              <div className='py-12 text-center text-sm text-muted-foreground'>暂无符合条件的域名</div>
            ) : (
              filteredDomains.map((d) => {
                const dGroupIds = d.group_ids || []
                return (
                  <div key={d.id} className='space-y-2 p-3.5'>
                    <div className='flex items-start justify-between gap-2'>
                      <div className='flex min-w-0 items-center gap-2'>
                        {isAdmin && (
                          <Checkbox
                            checked={selectedIds.has(d.id)}
                            onCheckedChange={() => toggleOne(d.id)}
                            aria-label={`选择 ${d.domain}`}
                          />
                        )}
                        <div className='min-w-0'>
                          <div className='flex items-center gap-1.5'>
                            <span className='truncate font-mono text-sm font-medium'>{d.domain}</span>
                            {!isAdmin && d.owner_account_id && d.owner_account_id === account?.id && (
                              <Badge variant='secondary' className='gap-1 text-[10px]'>
                                <Lock className='size-2.5' />
                                私有
                              </Badge>
                            )}
                          </div>
                          <div className='mt-0.5 flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground'>
                            <Server className='size-3 shrink-0 opacity-60' />
                            <span className='truncate'>{d.hostname || '—'}</span>
                          </div>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className='flex shrink-0 items-center gap-1.5'>
                          {d.status !== 'pending' && (
                            <Switch
                              checked={d.is_active}
                              onCheckedChange={(checked) => handleToggleActive(d, checked)}
                              aria-label={`切换 ${d.domain} 启用状态`}
                            />
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size='icon-sm' variant='ghost' className='size-7'>
                                <MoreHorizontal className='size-4' />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align='end' className='w-44'>
                              <DropdownMenuItem
                                disabled={isReadOnlyKey}
                                onClick={() => {
                                  setEditGroupsDomain(d)
                                  setEditDomainGroupIds([...(d.group_ids || [])])
                                }}
                              >
                                <Layers className='size-3.5' />
                                编辑所属分组
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={isReadOnlyKey}
                                onClick={() => {
                                  setEditHostTarget(d)
                                  setEditHostValue(d.hostname || '')
                                }}
                              >
                                <Pencil className='size-3.5' />
                                修改目标主机名
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant='destructive'
                                onClick={() =>
                                  setConfirmAction({
                                    title: `删除域名 ${d.domain}？`,
                                    description: '该域名下的所有临时邮箱及邮件将被永久删除。',
                                    destructive: true,
                                    onConfirm: async () => {
                                      await api.admin.deleteDomain(d.id)
                                      toast.success(`已删除域名 ${d.domain}`)
                                      loadDomains()
                                    },
                                  })
                                }
                              >
                                <Trash2 className='size-3.5' />
                                仅本地删除
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant='destructive'
                                onClick={() =>
                                  setConfirmAction({
                                    title: `同步删除 ${d.domain} 及 CF 记录？`,
                                    description:
                                      '将调用 Cloudflare API 删除对应 MX 记录，并移除本地域名及所有邮件。',
                                    destructive: true,
                                    onConfirm: async () => {
                                      await api.admin.cfDelete(d.id)
                                      toast.success(`已删除 ${d.domain} 及 Cloudflare MX 记录`)
                                      loadDomains()
                                    },
                                  })
                                }
                              >
                                <CloudOff className='size-3.5' />
                                删除并清理 CF 记录
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>

                    <div className='flex flex-wrap items-center gap-1.5'>
                      {d.status === 'pending' ? (
                        <Badge variant='warning' className='text-[10px]'>
                          <Loader2 className='size-2.5 animate-spin' />
                          待 MX 验证
                        </Badge>
                      ) : d.is_active ? (
                        <Badge variant='success' className='text-[10px]'>
                          ● 已启用
                        </Badge>
                      ) : (
                        <Badge variant='secondary' className='text-[10px]'>
                          ○ 已停用
                        </Badge>
                      )}
                      {isAdmin &&
                        (dGroupIds.length > 0 ? (
                          dGroupIds.map((gid) => {
                            const g = groupMap.get(gid)
                            return (
                              <Badge
                                key={gid}
                                variant={g?.is_default ? 'info' : 'secondary'}
                                className='text-[10px]'
                              >
                                {g?.name || `分组 #${gid}`}
                              </Badge>
                            )
                          })
                        ) : (
                          <Badge variant='outline' className='gap-1 text-[10px] text-muted-foreground'>
                            <Lock className='size-2.5' />
                            {d.owner_account_id ? '私有（用户接入）' : '私有（未分组）'}
                          </Badge>
                        ))}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Desktop Domains Table (>= md) */}
          <div className='hidden md:block'>
          <Table>
            <TableHeader>
              <TableRow className='hover:bg-transparent'>
                {isAdmin && (
                  <TableHead className='w-10 pl-4'>
                    <Checkbox
                      checked={allVisibleSelected}
                      onCheckedChange={toggleSelectAll}
                      aria-label='全选域名'
                    />
                  </TableHead>
                )}
                <TableHead>域名</TableHead>
                {isAdmin && <TableHead>所属分组</TableHead>}
                <TableHead>MX 目标主机名</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className='hidden md:table-cell'>上次 MX 检测</TableHead>
                {isAdmin && <TableHead className='text-right pr-4'>管理操作</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 7 : 4} className='py-12 text-center'>
                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                  </TableCell>
                </TableRow>
              ) : filteredDomains.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 7 : 4} className='py-12 text-center text-sm text-muted-foreground'>
                    暂无符合条件的域名
                  </TableCell>
                </TableRow>
              ) : (
                filteredDomains.map((d) => {
                  const dGroupIds = d.group_ids || []
                  return (
                  <TableRow key={d.id} data-state={selectedIds.has(d.id) ? 'selected' : undefined}>
                    {isAdmin && (
                      <TableCell className='pl-4'>
                        <Checkbox
                          checked={selectedIds.has(d.id)}
                          onCheckedChange={() => toggleOne(d.id)}
                          aria-label={`选择 ${d.domain}`}
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <div className='flex items-center gap-2'>
                        <Globe className='size-3.5 shrink-0 text-muted-foreground' />
                        <span className='font-mono text-sm font-medium'>{d.domain}</span>
                        {!isAdmin && d.owner_account_id && d.owner_account_id === account?.id && (
                          <Badge variant='secondary' className='gap-1 text-[10px]'>
                            <Lock className='size-2.5' />
                            私有
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    {isAdmin && (
                      <TableCell>
                        <div className='flex flex-wrap items-center gap-1'>
                          {dGroupIds.length > 0 ? (
                            dGroupIds.map((gid) => {
                              const g = groupMap.get(gid)
                              return (
                                <Badge
                                  key={gid}
                                  variant={g?.is_default ? 'info' : 'secondary'}
                                  className='text-[10px]'
                                >
                                  {g?.name || `分组 #${gid}`}
                                </Badge>
                              )
                            })
                          ) : (
                            <Badge variant='outline' className='gap-1 text-[10px] text-muted-foreground'>
                              <Lock className='size-2.5' />
                              {d.owner_account_id ? '私有（用户接入）' : '私有（未分组）'}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                    )}
                    <TableCell>
                      <span className='inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground'>
                        <Server className='size-3 opacity-60' />
                        {d.hostname || '—'}
                      </span>
                    </TableCell>
                    <TableCell>
                      {d.status === 'pending' ? (
                        <Badge variant='warning'>
                          <Loader2 className='size-3 animate-spin' />
                          待 MX 验证
                        </Badge>
                      ) : d.is_active ? (
                        <Badge variant='success'>● 已启用</Badge>
                      ) : (
                        <Badge variant='secondary'>○ 已停用</Badge>
                      )}
                    </TableCell>
                    <TableCell className='hidden text-xs text-muted-foreground md:table-cell'>
                      {d.mx_checked_at ? formatRelativeTime(d.mx_checked_at) : '待首次检测'}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className='pr-4 text-right'>
                        <div className='inline-flex items-center justify-end gap-2'>
                          {d.status !== 'pending' && (
                            <Switch
                              checked={d.is_active}
                              onCheckedChange={(checked) => handleToggleActive(d, checked)}
                              aria-label={`切换 ${d.domain} 启用状态`}
                            />
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size='icon-sm' variant='ghost'>
                                <MoreHorizontal className='size-4' />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align='end' className='w-44'>
                              <DropdownMenuItem
                                disabled={isReadOnlyKey}
                                onClick={() => {
                                  setEditGroupsDomain(d)
                                  setEditDomainGroupIds([...(d.group_ids || [])])
                                }}
                              >
                                <Layers className='size-3.5' />
                                编辑所属分组
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={isReadOnlyKey}
                                onClick={() => {
                                  setEditHostTarget(d)
                                  setEditHostValue(d.hostname || '')
                                }}
                              >
                                <Pencil className='size-3.5' />
                                修改目标主机名
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant='destructive'
                                onClick={() =>
                                  setConfirmAction({
                                    title: `删除域名 ${d.domain}？`,
                                    description: '该域名下的所有临时邮箱及邮件将被永久删除。',
                                    destructive: true,
                                    onConfirm: async () => {
                                      await api.admin.deleteDomain(d.id)
                                      toast.success(`已删除域名 ${d.domain}`)
                                      loadDomains()
                                    },
                                  })
                                }
                              >
                                <Trash2 className='size-3.5' />
                                仅本地删除
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant='destructive'
                                onClick={() =>
                                  setConfirmAction({
                                    title: `同步删除 ${d.domain} 及 CF 记录？`,
                                    description:
                                      '将调用 Cloudflare API 删除对应 MX 记录，并移除本地域名及所有邮件。',
                                    destructive: true,
                                    onConfirm: async () => {
                                      await api.admin.cfDelete(d.id)
                                      toast.success(`已删除 ${d.domain} 及 Cloudflare MX 记录`)
                                      loadDomains()
                                    },
                                  })
                                }
                              >
                                <CloudOff className='size-3.5' />
                                删除并清理 CF 记录
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                  )
                })
              )}
            </TableBody>
            </Table>
          </div>
          </CardContent>
          </div>
        ) : activeView === 'hostnames' ? (
          <div key='view-hostnames' className='animate-in fade-in-0 duration-150 motion-reduce:animate-none'>
            {/* Peer Hostnames View — scales smoothly for 20, 200, or 2000+ MX hostnames */}
            <div className='flex flex-wrap items-center justify-between gap-2 border-b p-4'>
              <SearchInput
                value={hostnameSearch}
                onChange={setHostnameSearch}
                placeholder='搜索 MX 目标主机名...'
                className='w-full sm:w-72'
              />
              <span className='text-xs text-muted-foreground'>
                共 {filteredHostnames.length} 个已去重主机名
              </span>
            </div>

            <CardContent className='p-0'>
              {/* Mobile Hostname Card List (< md) */}
              <div className='divide-y md:hidden'>
                {loading ? (
                  <div className='py-12 text-center'>
                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                  </div>
                ) : filteredHostnames.length === 0 ? (
                  <div className='py-12 text-center text-sm text-muted-foreground'>暂无匹配的主机名</div>
                ) : (
                  filteredHostnames.map((item) => (
                    <div
                      key={item.hostname}
                      className='flex items-center justify-between gap-2 p-3.5'
                    >
                      <div className='min-w-0 space-y-1'>
                        <div className='flex items-center gap-1.5 font-mono text-sm font-medium'>
                          <Server className='size-3.5 shrink-0 text-muted-foreground' />
                          <span className='truncate'>{item.hostname}</span>
                        </div>
                        <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                          <span>{item.count} 个域名</span>
                          <Badge
                            variant={item.activeCount > 0 ? 'success' : 'secondary'}
                            className='text-[10px]'
                          >
                            启用 {item.activeCount} / {item.count}
                          </Badge>
                        </div>
                      </div>
                      <div className='flex shrink-0 items-center gap-1'>
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 px-2 text-xs'
                          onClick={() => {
                            setHostnameFilter(item.hostname)
                            setActiveView('domains')
                          }}
                        >
                          查看
                        </Button>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          className='size-7'
                          onClick={async () => {
                            if (await copyToClipboard(item.hostname)) {
                              toast.success(`已复制主机名：${item.hostname}`)
                            }
                          }}
                          title='复制主机名'
                        >
                          <Copy className='size-3.5' />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Hostnames Table (>= md) */}
              <div className='hidden md:block'>
              <Table>
                <TableHeader>
                  <TableRow className='hover:bg-transparent'>
                    <TableHead className='pl-4'>MX 目标主机名</TableHead>
                    <TableHead>关联域名</TableHead>
                    <TableHead>启用中</TableHead>
                    <TableHead className='pr-4 text-right'>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={4} className='py-12 text-center'>
                        <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                      </TableCell>
                    </TableRow>
                  ) : filteredHostnames.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className='py-12 text-center text-sm text-muted-foreground'>
                        暂无匹配的主机名
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredHostnames.map((item) => (
                      <TableRow key={item.hostname}>
                        <TableCell className='pl-4'>
                          <div className='flex items-center gap-2'>
                            <Server className='size-3.5 shrink-0 text-muted-foreground' />
                            <span className='font-mono text-sm font-medium'>{item.hostname}</span>
                          </div>
                        </TableCell>
                        <TableCell className='text-xs tabular-nums text-muted-foreground'>
                          {item.count} 个域名
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.activeCount > 0 ? 'success' : 'secondary'}>
                            {item.activeCount} / {item.count}
                          </Badge>
                        </TableCell>
                        <TableCell className='pr-4 text-right'>
                          <div className='inline-flex items-center gap-1.5'>
                            <Button
                              size='sm'
                              variant='outline'
                              className='h-7 px-2.5 text-xs'
                              onClick={() => {
                                setHostnameFilter(item.hostname)
                                setActiveView('domains')
                              }}
                            >
                              查看域名
                            </Button>
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              className='size-7'
                              onClick={async () => {
                                if (await copyToClipboard(item.hostname)) {
                                  toast.success(`已复制主机名：${item.hostname}`)
                                }
                              }}
                              title='复制主机名'
                            >
                              <Copy className='size-3.5' />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </div>
        ) : (
          <div key='view-groups' className='animate-in fade-in-0 duration-150 motion-reduce:animate-none'>
            {/* Peer Domain Groups View (Admin) */}
            <div className='flex flex-wrap items-center justify-between gap-2 border-b p-4'>
              <SearchInput
                value={groupSearch}
                onChange={setGroupSearch}
                placeholder='搜索域名分组名称或说明...'
                className='w-full sm:w-72'
              />
              <Button size='sm' className='h-8 text-xs' disabled={isReadOnlyKey} onClick={openCreateGroupDialog}>
                <Plus className='size-3.5' />
                新建分组
              </Button>
            </div>

            <CardContent className='p-0'>
              {/* Mobile Domain Groups Card List (< md) */}
              <div className='divide-y md:hidden'>
                {loading ? (
                  <div className='py-12 text-center'>
                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                  </div>
                ) : filteredGroups.length === 0 ? (
                  <div className='py-12 text-center text-sm text-muted-foreground'>暂无域名分组</div>
                ) : (
                  filteredGroups.map((g) => {
                    const dIds = g.domain_ids || []
                    const previewDomains = dIds
                      .slice(0, 3)
                      .map((id) => domainMap.get(id)?.domain)
                      .filter(Boolean) as string[]
                    return (
                      <div key={g.id} className='space-y-2 p-3.5'>
                        <div className='flex items-start justify-between gap-2'>
                          <div className='min-w-0 space-y-0.5'>
                            <div className='flex flex-wrap items-center gap-1.5'>
                              <Layers className='size-3.5 shrink-0 text-primary' />
                              <span className='text-sm font-medium'>{g.name}</span>
                              {g.is_default && (
                                <Badge variant='info' className='text-[10px]'>
                                  默认
                                </Badge>
                              )}
                              <span className='text-xs text-muted-foreground tabular-nums'>
                                · {g.domain_count} 域
                              </span>
                            </div>
                            {g.description && (
                              <div className='text-xs text-muted-foreground'>{g.description}</div>
                            )}
                          </div>
                          <div className='flex shrink-0 items-center gap-1'>
                            <Button
                              size='sm'
                              variant='outline'
                              className='h-7 px-2 text-xs'
                              disabled={isReadOnlyKey}
                              onClick={() => openEditGroupDialog(g)}
                            >
                              <Pencil className='size-3' />
                              编辑
                            </Button>
                            {!g.is_default && (
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                className='text-muted-foreground hover:text-destructive size-7'
                                disabled={isReadOnlyKey}
                                onClick={() =>
                                  setConfirmAction({
                                    title: `删除分组「${g.name}」？`,
                                    description: '仅删除分组本身与关联关系，分组内的域名不会被删除。',
                                    destructive: true,
                                    onConfirm: async () => {
                                      await api.admin.deleteDomainGroup(g.id)
                                      toast.success(`已删除分组「${g.name}」`)
                                      await loadDomains(true)
                                    },
                                  })
                                }
                              >
                                <Trash2 className='size-3.5' />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className='flex flex-wrap items-center gap-1'>
                          {previewDomains.length > 0 ? (
                            <>
                              {previewDomains.map((dom) => (
                                <Badge key={dom} variant='secondary' className='font-mono text-[10px]'>
                                  {dom}
                                </Badge>
                              ))}
                              {dIds.length > 3 && (
                                <Badge variant='outline' className='text-[10px]'>
                                  +{dIds.length - 3}
                                </Badge>
                              )}
                            </>
                          ) : (
                            <span className='text-xs text-muted-foreground'>暂无域名</span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Desktop Domain Groups Table (>= md) */}
              <div className='hidden md:block'>
              <Table>
                <TableHeader>
                  <TableRow className='hover:bg-transparent'>
                    <TableHead className='pl-4'>分组名称</TableHead>
                    <TableHead>包含域名</TableHead>
                    <TableHead>域名数</TableHead>
                    <TableHead className='pr-4 text-right'>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={4} className='py-12 text-center'>
                        <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                      </TableCell>
                    </TableRow>
                  ) : filteredGroups.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className='py-12 text-center text-sm text-muted-foreground'>
                        暂无域名分组
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredGroups.map((g) => {
                      const dIds = g.domain_ids || []
                      const previewDomains = dIds
                        .slice(0, 3)
                        .map((id) => domainMap.get(id)?.domain)
                        .filter(Boolean) as string[]
                      return (
                        <TableRow key={g.id}>
                          <TableCell className='pl-4'>
                            <div className='space-y-0.5'>
                              <div className='flex items-center gap-1.5'>
                                <Layers className='size-3.5 shrink-0 text-primary' />
                                <span className='text-sm font-medium'>{g.name}</span>
                                {g.is_default && (
                                  <Badge variant='info' className='text-[10px]'>
                                    默认
                                  </Badge>
                                )}
                              </div>
                              {g.description && (
                                <div className='text-xs text-muted-foreground'>{g.description}</div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className='flex flex-wrap items-center gap-1'>
                              {previewDomains.length > 0 ? (
                                <>
                                  {previewDomains.map((dom) => (
                                    <Badge key={dom} variant='secondary' className='font-mono text-[11px]'>
                                      {dom}
                                    </Badge>
                                  ))}
                                  {dIds.length > 3 && (
                                    <Badge variant='outline' className='text-[11px]'>
                                      +{dIds.length - 3}
                                    </Badge>
                                  )}
                                </>
                              ) : (
                                <span className='text-xs text-muted-foreground'>暂无域名</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className='text-xs tabular-nums text-muted-foreground'>
                            {g.domain_count} 个域名
                          </TableCell>
                          <TableCell className='pr-4 text-right'>
                            <div className='inline-flex items-center gap-1'>
                              <Button
                                size='sm'
                                variant='outline'
                                className='h-7 px-2.5 text-xs'
                                disabled={isReadOnlyKey}
                                onClick={() => openEditGroupDialog(g)}
                              >
                                <Pencil className='size-3' />
                                编辑
                              </Button>
                              {!g.is_default && (
                                <Button
                                  size='icon-sm'
                                  variant='ghost'
                                  className='text-muted-foreground hover:text-destructive size-7'
                                  disabled={isReadOnlyKey}
                                  title='删除分组'
                                  onClick={() =>
                                    setConfirmAction({
                                      title: `删除分组「${g.name}」？`,
                                      description: '仅删除分组本身与关联关系，分组内的域名不会被删除。',
                                      destructive: true,
                                      onConfirm: async () => {
                                        await api.admin.deleteDomainGroup(g.id)
                                        toast.success(`已删除分组「${g.name}」`)
                                        await loadDomains(true)
                                      },
                                    })
                                  }
                                >
                                  <Trash2 className='size-3.5' />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </div>
        )}
      </Card>

      <AddDomainDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        isAdmin={isAdmin}
        smtpIp={publicSettings.smtp_server_ip}
        knownHostnames={knownHostnames}
        onSuccess={loadDomains}
      />

      {/* Edit Hostname Dialog */}
      <Dialog open={Boolean(editHostTarget)} onOpenChange={(o) => !o && setEditHostTarget(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>修改 MX 目标主机名</DialogTitle>
            <DialogDescription>
              更新 <span className='font-mono text-foreground'>{editHostTarget?.domain}</span> 的 MX 目标记录值。
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-2'>
            <Label htmlFor='edit-hostname'>目标主机名 (hostname)</Label>
            <Input
              id='edit-hostname'
              value={editHostValue}
              onChange={(e) => setEditHostValue(e.target.value)}
              placeholder='mx1.example.com'
              className='font-mono text-sm'
            />
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setEditHostTarget(null)}>
              取消
            </Button>
            <Button onClick={handleSaveHostname} disabled={savingHost || !editHostValue.trim()}>
              {savingHost && <Loader2 className='size-4 animate-spin' />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Domain Groups Assignment Dialog */}
      <Dialog open={Boolean(editGroupsDomain)} onOpenChange={(o) => !o && setEditGroupsDomain(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>编辑域名所属分组</DialogTitle>
            <DialogDescription>
              为 <span className='font-mono text-foreground'>{editGroupsDomain?.domain}</span> 勾选所属分组；未勾选任何分组时为私有域名。
            </DialogDescription>
          </DialogHeader>
          <div className='max-h-60 space-y-1.5 overflow-y-auto pr-1'>
            {groups.length === 0 ? (
              <div className='py-6 text-center text-xs text-muted-foreground'>暂无域名分组</div>
            ) : (
              groups.map((g) => (
                <label
                  key={g.id}
                  className='hover:bg-muted/50 flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs'
                >
                  <div className='flex min-w-0 items-center gap-2.5'>
                    <Checkbox
                      checked={editDomainGroupIds.includes(g.id)}
                      onCheckedChange={() =>
                        setEditDomainGroupIds((prev) =>
                          prev.includes(g.id) ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                        )
                      }
                    />
                    <div className='min-w-0'>
                      <div className='flex items-center gap-1.5 font-medium'>
                        <span className='truncate'>{g.name}</span>
                        {g.is_default && (
                          <Badge variant='info' className='text-[10px]'>
                            默认
                          </Badge>
                        )}
                      </div>
                      {g.description && (
                        <div className='truncate text-[11px] text-muted-foreground'>{g.description}</div>
                      )}
                    </div>
                  </div>
                  <span className='shrink-0 text-[11px] text-muted-foreground tabular-nums'>
                    {g.domain_count} 域名
                  </span>
                </label>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setEditGroupsDomain(null)}>
              取消
            </Button>
            <Button onClick={handleSaveDomainGroups} disabled={savingDomainGroups}>
              {savingDomainGroups && <Loader2 className='size-4 animate-spin' />}
              保存分组
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Domain Group Dialog */}
      <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{editingGroup ? `编辑分组：${editingGroup.name}` : '新建域名分组'}</DialogTitle>
            <DialogDescription>
              将域名按用途归组后，可在账户管理中一键授权整组域名。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGroup} className='space-y-4'>
            <div className='space-y-1.5'>
              <Label htmlFor='group-name' className='text-xs'>
                分组名称
              </Label>
              <Input
                id='group-name'
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder='例如 VIP 洁净组 / 压测专用组'
                className='h-9 text-sm'
                required
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='group-desc' className='text-xs'>
                说明（可选）
              </Label>
              <Input
                id='group-desc'
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder='用途备注'
                className='h-9 text-sm'
              />
            </div>
            <div className='space-y-2'>
              <div className='flex items-center justify-between'>
                <Label className='text-xs'>包含域名</Label>
                <span className='text-[11px] text-muted-foreground tabular-nums'>
                  已选 {groupDomainIds.length} / {domains.length}
                </span>
              </div>
              {domains.length > 5 && (
                <SearchInput
                  value={groupDomainSearch}
                  onChange={setGroupDomainSearch}
                  placeholder='筛选域名...'
                />
              )}
              <div className='max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2'>
                {filteredModalDomains.length === 0 ? (
                  <div className='py-4 text-center text-xs text-muted-foreground'>暂无域名</div>
                ) : (
                  filteredModalDomains.map((d) => (
                    <label
                      key={d.id}
                      className='hover:bg-muted/50 flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs'
                    >
                      <div className='flex min-w-0 items-center gap-2'>
                        <Checkbox
                          checked={groupDomainIds.includes(d.id)}
                          onCheckedChange={() =>
                            setGroupDomainIds((prev) =>
                              prev.includes(d.id) ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                            )
                          }
                        />
                        <span className='truncate font-mono'>{d.domain}</span>
                      </div>
                      <Badge variant={d.is_active ? 'success' : 'secondary'} className='text-[10px]'>
                        {d.is_active ? '启用' : d.status === 'pending' ? '待验证' : '停用'}
                      </Badge>
                    </label>
                  ))
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setGroupDialogOpen(false)}>
                取消
              </Button>
              <Button type='submit' disabled={savingGroup || !groupName.trim()}>
                {savingGroup && <Loader2 className='size-4 animate-spin' />}
                {editingGroup ? '保存更改' : '创建分组'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Generic Confirm Dialog */}
      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirmAction?.destructive
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
              onClick={async () => {
                if (!confirmAction) return
                try {
                  await confirmAction.onConfirm()
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : '操作失败')
                } finally {
                  setConfirmAction(null)
                }
              }}
            >
              确认执行
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
