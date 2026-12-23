import * as React from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  Inbox,
  Infinity as InfinityIcon,
  KeyRound,
  Loader2,
  MailOpen,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { api } from '@/lib/api'
import { demoBackend } from '@/lib/demo-store'
import {
  cn,
  copyToClipboard,
  extractVerificationCode,
  formatBytes,
  formatDateTime,
  formatRelativeTime,
  getRemainingInfo,
} from '@/lib/utils'
import type { Domain, EmailDetail, EmailSummary, Mailbox } from '@/types/api'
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmailRenderer } from '@/components/email-renderer'
import { usePageActive, usePageSync } from '@/components/layout/keep-alive-pages'
import { SearchInput } from '@/components/search-input'
import { CreateMailboxDialog } from '@/features/workspace/components/create-mailbox-dialog'
import { EditRemarkDialog } from '@/features/workspace/components/edit-remark-dialog'
import { RenewMailboxPopover } from '@/features/workspace/components/renew-mailbox-popover'

const RENEW_PRESETS = [
  { label: '15 分钟', minutes: 15 },
  { label: '30 分钟', minutes: 30 },
  { label: '1 小时', minutes: 60 },
  { label: '3 小时', minutes: 180 },
  { label: '6 小时', minutes: 360 },
]

function splitAddress(full: string): [string, string] {
  const idx = full.indexOf('@')
  if (idx === -1) return [full, '']
  return [full.slice(0, idx), full.slice(idx)]
}

function getSenderDisplay(sender?: string): { name: string; initial: string } {
  const raw = (sender || '未知发件人').trim()
  const match = raw.match(/^([^<]+)</)
  const name = match ? match[1].trim().replace(/^["']|["']$/g, '') : raw
  return { name: name || raw, initial: (name || raw).charAt(0).toUpperCase() || '?' }
}

export function WorkspacePage() {
  const { demo, account } = useAuth()
  const isReadOnlyKey = account?.current_key?.scope === 'read_only'
  const cannotSelfCreate = !account?.is_admin && account?.max_active_mailboxes === 0
  const cannotPin = !account?.is_admin && account?.max_pinned_mailboxes === 0

  const [mailboxes, setMailboxes] = React.useState<Mailbox[]>([])
  const [domains, setDomains] = React.useState<Domain[]>([])
  const [loadingInit, setLoadingInit] = React.useState(true)

  const [selectedMailboxId, setSelectedMailboxId] = React.useState<string | null>(null)
  const [mailboxQuery, setMailboxQuery] = React.useState('')

  const [emails, setEmails] = React.useState<EmailSummary[]>([])
  const [loadingEmails, setLoadingEmails] = React.useState(false)
  const [emailQuery, setEmailQuery] = React.useState('')
  const [starredOnly, setStarredOnly] = React.useState(false)

  const [selectedEmailId, setSelectedEmailId] = React.useState<string | null>(null)
  const [emailDetail, setEmailDetail] = React.useState<EmailDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = React.useState(false)

  const [quickCreating, setQuickCreating] = React.useState(false)
  const [createDialogOpen, setCreateDialogOpen] = React.useState(false)
  const [remarkTargetMailbox, setRemarkTargetMailbox] = React.useState<Mailbox | null>(null)
  const [deleteTargetMailbox, setDeleteTargetMailbox] = React.useState<Mailbox | null>(null)
  const { copiedId, copy } = useCopyFeedback()
  const [autoRefresh, setAutoRefresh] = React.useState(true)
  const [mobilePane, setMobilePane] = React.useState<'mailboxes' | 'emails' | 'detail'>('mailboxes')
  const [, setClockTick] = React.useState(0)
  const isPageActive = usePageActive()

  // Live countdown refresh every 30s (paused while another route is active)
  React.useEffect(() => {
    if (!isPageActive) return
    setClockTick((v) => v + 1)
    const t = setInterval(() => setClockTick((v) => v + 1), 30000)
    return () => clearInterval(t)
  }, [isPageActive])

  const loadWorkspaceData = React.useCallback(async (force = false) => {
    try {
      const [mbs, doms] = await Promise.all([
        api.listMailboxes(1, 100, { force }),
        api.listDomains({ force }),
      ])
      setMailboxes(mbs)
      setDomains(doms)
      setSelectedMailboxId((prev) => (prev && mbs.some((m) => m.id === prev) ? prev : null))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载工作台数据失败')
    } finally {
      setLoadingInit(false)
    }
  }, [])

  React.useEffect(() => {
    loadWorkspaceData()
  }, [loadWorkspaceData])

  usePageSync(['domains', 'mailboxes'], () => {
    loadWorkspaceData(false)
  })

  const selectedMailbox = React.useMemo(
    () => mailboxes.find((m) => m.id === selectedMailboxId) || null,
    [mailboxes, selectedMailboxId]
  )

  const loadEmailsForMailbox = React.useCallback(
    async (mailboxId: string, silent = false, force = false) => {
      if (!silent) setLoadingEmails(true)
      try {
        const list = await api.listEmails(mailboxId, 1, 50, { force })
        setEmails(list)
        setSelectedEmailId((prev) => (prev && list.some((e) => e.id === prev) ? prev : null))
      } catch (err) {
        if (!silent) toast.error(err instanceof Error ? err.message : '加载邮件列表失败')
      } finally {
        if (!silent) setLoadingEmails(false)
      }
    },
    []
  )

  React.useEffect(() => {
    if (!selectedMailboxId) {
      setEmails([])
      setSelectedEmailId(null)
      setEmailDetail(null)
      return
    }
    setEmailQuery('')
    setStarredOnly(false)
    setSelectedEmailId(null)
    setEmailDetail(null)
    loadEmailsForMailbox(selectedMailboxId)
  }, [selectedMailboxId, loadEmailsForMailbox])

  // Auto-poll active mailbox every 8s (paused while page is inactive)
  React.useEffect(() => {
    if (!isPageActive || !selectedMailboxId || !autoRefresh) return
    const timer = setInterval(() => {
      loadEmailsForMailbox(selectedMailboxId, true, true)
    }, 8000)
    return () => clearInterval(timer)
  }, [isPageActive, selectedMailboxId, autoRefresh, loadEmailsForMailbox])

  // Load selected email detail
  React.useEffect(() => {
    if (!selectedMailboxId || !selectedEmailId) {
      setEmailDetail(null)
      return
    }
    let active = true
    setLoadingDetail(true)
    api
      .getEmail(selectedMailboxId, selectedEmailId)
      .then((detail) => {
        if (active) setEmailDetail(detail)
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : '读取邮件详情失败')
      })
      .finally(() => {
        if (active) setLoadingDetail(false)
      })
    return () => {
      active = false
    }
  }, [selectedMailboxId, selectedEmailId])

  const handleCopyText = async (text: string, idKey = text, label?: string) => {
    await copy(text, idKey, label || `已复制：${text}`)
  }

  const handleQuickCreateRandom = async () => {
    setQuickCreating(true)
    try {
      const created = await api.createMailbox({})
      setMailboxes((prev) => [created, ...prev])
      setSelectedMailboxId(created.id)
      setMobilePane('emails')
      const copied = await copyToClipboard(created.full_address)
      toast.success(copied ? `已生成并复制：${created.full_address}` : `已生成：${created.full_address}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '快速生成邮箱失败')
    } finally {
      setQuickCreating(false)
    }
  }

  const handleQuickRenewMailbox = async (mb: Mailbox, minutes: number) => {
    try {
      const updated = await api.renewMailbox(mb.id, minutes)
      setMailboxes((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      toast.success(`已续期 ${minutes >= 60 ? `${minutes / 60} 小时` : `${minutes} 分钟`}：${updated.full_address}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '续期失败')
    }
  }

  const handleTogglePinMailbox = async (mb: Mailbox) => {
    const nextPinned = !mb.is_pinned
    try {
      const updated = await api.pinMailbox(mb.id, nextPinned)
      setMailboxes((prev) =>
        prev
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
      )
      toast.success(nextPinned ? '已固定为永久邮箱（不会自动过期）' : '已取消永久，重新进入倒计时')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换固定状态失败')
    }
  }

  const handleDeleteMailbox = async () => {
    if (!deleteTargetMailbox) return
    const target = deleteTargetMailbox
    setDeleteTargetMailbox(null)
    try {
      await api.deleteMailbox(target.id)
      setMailboxes((prev) => {
        const next = prev.filter((m) => m.id !== target.id)
        if (selectedMailboxId === target.id) {
          setSelectedMailboxId(null)
          setSelectedEmailId(null)
        }
        return next
      })
      toast.success(`已删除邮箱 ${target.full_address}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除邮箱失败')
    }
  }

  const handleDeleteEmail = async (emailId: string) => {
    if (!selectedMailboxId) return
    try {
      await api.deleteEmail(selectedMailboxId, emailId)
      setEmails((prev) => {
        const next = prev.filter((e) => e.id !== emailId)
        if (selectedEmailId === emailId) {
          setSelectedEmailId(null)
        }
        return next
      })
      toast.success('邮件已删除')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除邮件失败')
    }
  }

  const handleToggleStar = async (emailId: string, nextStarred: boolean) => {
    if (!selectedMailboxId) return
    // Optimistic update
    setEmails((prev) =>
      prev.map((e) => (e.id === emailId ? { ...e, is_starred: nextStarred } : e))
    )
    setEmailDetail((prev) =>
      prev && prev.id === emailId ? { ...prev, is_starred: nextStarred } : prev
    )
    try {
      await api.toggleEmailStar(selectedMailboxId, emailId, nextStarred)
      toast.success(nextStarred ? '已收藏邮件' : '已取消收藏')
    } catch (err) {
      // Revert on failure
      setEmails((prev) =>
        prev.map((e) => (e.id === emailId ? { ...e, is_starred: !nextStarred } : e))
      )
      setEmailDetail((prev) =>
        prev && prev.id === emailId ? { ...prev, is_starred: !nextStarred } : prev
      )
      toast.error(err instanceof Error ? err.message : '更新收藏状态失败')
    }
  }

  const handleSimulateDemoEmail = () => {
    if (!selectedMailboxId) return
    const created = demoBackend.simulateIncomingEmail(selectedMailboxId)
    setEmails((prev) => [created, ...prev])
    toast.success(`模拟收到来自 ${getSenderDisplay(created.sender).name} 的新邮件`)
  }

  const handleCloseInbox = () => {
    setSelectedEmailId(null)
    setEmailDetail(null)
    setSelectedMailboxId(null)
    setMobilePane('mailboxes')
  }

  const handleCloseEmail = () => {
    setSelectedEmailId(null)
    setEmailDetail(null)
    setMobilePane('emails')
  }

  const filteredMailboxes = React.useMemo(() => {
    const q = mailboxQuery.trim().toLowerCase()
    const base = q
      ? mailboxes.filter(
          (m) =>
            m.full_address.toLowerCase().includes(q) ||
            (m.remark || '').toLowerCase().includes(q)
        )
      : mailboxes
    return [...base].sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
  }, [mailboxes, mailboxQuery])

  const starredCount = React.useMemo(
    () => emails.filter((e) => e.is_starred).length,
    [emails]
  )

  const filteredEmails = React.useMemo(() => {
    let list = emails
    if (starredOnly) {
      list = list.filter((e) => e.is_starred)
    }
    const q = emailQuery.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (e) =>
        (e.subject || '').toLowerCase().includes(q) ||
        (e.sender || '').toLowerCase().includes(q)
    )
  }, [emails, emailQuery, starredOnly])

  const activeDomainsCount = React.useMemo(
    () => domains.filter((d) => d.is_active).length,
    [domains]
  )

  const createBlockedReason = isReadOnlyKey
    ? '当前使用的是只读密钥，无法新建邮箱'
    : cannotSelfCreate
      ? '管理员已限制此账户自行新建邮箱，仅可使用已分配邮箱'
      : activeDomainsCount === 0
        ? '当前账户暂无可用域名'
        : ''
  const createDisabled = Boolean(createBlockedReason)

  return (
    <div className='flex h-full min-h-0 flex-col'>
      {/* Progressive 1 → 2 → 3 Pane Workspace: starts with Mailboxes only; opens Inbox on mailbox click; opens Reader on email click; both closable */}
      <div
        className={cn(
          'grid min-h-0 flex-1 grid-cols-1',
          selectedMailboxId && selectedEmailId
            ? 'lg:grid-cols-[244px_276px_minmax(0,1fr)] xl:grid-cols-[280px_320px_minmax(0,1fr)]'
            : selectedMailboxId
              ? 'lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[308px_minmax(0,1fr)]'
              : 'grid-cols-1'
        )}
      >
        {/* ─── Pane 1: Mailboxes List (Grid when inbox closed, Rail when inbox open) ─── */}
        <section
          className={cn(
            'flex min-h-0 flex-col',
            selectedMailboxId && 'border-r',
            selectedMailboxId && mobilePane !== 'mailboxes' && 'hidden lg:flex'
          )}
        >
          <div
            className={cn(
              'flex border-b p-3',
              selectedMailboxId
                ? 'flex-col gap-2.5'
                : 'flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5'
            )}
          >
            <div className={cn('flex items-center gap-1.5', selectedMailboxId ? 'w-full' : 'sm:w-auto')}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className={cn(selectedMailboxId ? 'flex-1' : 'inline-flex')}>
                    <Button
                      size='sm'
                      className={cn('h-8 text-xs', selectedMailboxId ? 'w-full' : 'px-3.5')}
                      onClick={handleQuickCreateRandom}
                      disabled={quickCreating || createDisabled}
                    >
                      {quickCreating ? (
                        <Loader2 className='size-3.5 animate-spin' />
                      ) : (
                        <Plus className='size-3.5' />
                      )}
                      一键生成随机邮箱
                    </Button>
                  </span>
                </TooltipTrigger>
                {createBlockedReason && <TooltipContent>{createBlockedReason}</TooltipContent>}
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className='inline-flex'>
                    <Button
                      size='icon-sm'
                      variant='outline'
                      onClick={() => setCreateDialogOpen(true)}
                      disabled={createDisabled}
                      aria-label='自定义邮箱'
                    >
                      <SlidersHorizontal className='size-3.5' />
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{createBlockedReason || '自定义前缀、域名与备注'}</TooltipContent>
              </Tooltip>
            </div>

            <SearchInput
              value={mailboxQuery}
              onChange={setMailboxQuery}
              placeholder='筛选备注或邮箱地址...'
              className={cn(!selectedMailboxId && 'sm:w-72')}
            />
          </div>

          <ScrollArea className='min-h-0 flex-1'>
            <div
              className={cn(
                selectedMailboxId
                  ? 'space-y-1 p-2'
                  : 'grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5'
              )}
            >
              {loadingInit ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className='space-y-2 rounded-lg border p-3'>
                    <Skeleton className='h-4 w-4/5' />
                    <Skeleton className='h-3 w-1/2' />
                  </div>
                ))
              ) : filteredMailboxes.length === 0 ? (
                <div className='flex flex-col items-center justify-center px-4 py-12 text-center'>
                  <div className='bg-muted mb-3 flex size-10 items-center justify-center rounded-full'>
                    <Inbox className='size-5 text-muted-foreground' />
                  </div>
                  <p className='text-sm font-medium'>
                    {mailboxes.length === 0
                      ? cannotSelfCreate
                        ? '暂无已分配的邮箱'
                        : '暂无临时邮箱'
                      : '无匹配的邮箱'}
                  </p>
                  <p className='mt-1 text-xs text-muted-foreground'>
                    {mailboxes.length === 0
                      ? cannotSelfCreate
                        ? '当前账户无自建权限，请联系管理员为您分配邮箱'
                        : isReadOnlyKey
                          ? '当前使用的是只读密钥，仅可查看已有邮箱'
                          : '点击上方按钮立即生成一个可用的临时邮箱'
                      : '尝试修改筛选关键词'}
                  </p>
                </div>
              ) : (
                filteredMailboxes.map((mb) => {
                  const [localPart, domainPart] = splitAddress(mb.full_address)
                  const hasRemark = Boolean(mb.remark?.trim())
                  const isPinned = Boolean(mb.is_pinned)
                  const ttl = getRemainingInfo(mb.expires_at, mb.created_at)
                  const isSelected = mb.id === selectedMailboxId

                  return (
                    <ContextMenu key={mb.id}>
                      <ContextMenuTrigger asChild>
                        <div
                          role='button'
                          tabIndex={0}
                          onClick={() => {
                            setSelectedMailboxId(mb.id)
                            setMobilePane('emails')
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setSelectedMailboxId(mb.id)
                              setMobilePane('emails')
                            }
                          }}
                          className={cn(
                            'group relative flex flex-col gap-1.5 rounded-lg border text-left transition-all',
                            selectedMailboxId ? 'p-2.5' : 'bg-card/60 p-3.5',
                            isSelected
                              ? 'border-primary/40 bg-accent/70 shadow-2xs'
                              : selectedMailboxId
                                ? 'border-transparent hover:border-border hover:bg-muted/40'
                                : 'border-border/80 hover:border-primary/40 hover:bg-muted/35'
                          )}
                        >
                          <div className='flex items-start justify-between gap-1.5'>
                            <div className='min-w-0 flex-1'>
                              {hasRemark ? (
                                <>
                                  <div className='flex items-center gap-1.5 truncate text-[13px] font-semibold text-foreground'>
                                    <span className='truncate'>{mb.remark}</span>
                                  </div>
                                  <div className='truncate font-mono text-[11px] text-muted-foreground'>
                                    {mb.full_address}
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className='truncate font-mono text-[13px] font-semibold text-foreground'>
                                    {localPart}
                                  </div>
                                  <div className='truncate font-mono text-[11px] text-muted-foreground'>
                                    {domainPart}
                                  </div>
                                </>
                              )}
                            </div>

                            <div className='flex shrink-0 items-center gap-0.5'>
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                className='size-7 opacity-75 hover:opacity-100'
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleCopyText(mb.full_address, mb.id)
                                }}
                                title='复制邮箱地址'
                              >
                                {copiedId === mb.id ? (
                                  <Check className='size-3.5 text-emerald-500' />
                                ) : (
                                  <Copy className='size-3.5' />
                                )}
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    className='size-7 opacity-70 hover:opacity-100'
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <MoreHorizontal className='size-3.5' />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align='end' className='w-40'>
                                  <DropdownMenuItem
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleCopyText(mb.full_address, mb.id)
                                    }}
                                  >
                                    <Copy className='size-3.5' />
                                    复制地址
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={isReadOnlyKey || (!isPinned && cannotPin)}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleTogglePinMailbox(mb)
                                    }}
                                  >
                                    {isPinned ? <PinOff className='size-3.5' /> : <Pin className='size-3.5' />}
                                    {isPinned ? '取消永久固定' : '固定为永久邮箱'}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={isReadOnlyKey}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setRemarkTargetMailbox(mb)
                                    }}
                                  >
                                    <Tag className='size-3.5' />
                                    {hasRemark ? '编辑备注' : '添加备注'}
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    variant='destructive'
                                    disabled={isReadOnlyKey}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setDeleteTargetMailbox(mb)
                                    }}
                                  >
                                    <Trash2 className='size-3.5' />
                                    删除邮箱
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>

                          <div className='flex items-center justify-between gap-2 pt-0.5'>
                            {isPinned ? (
                              <span className='inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary'>
                                <InfinityIcon className='size-3.5' />
                                永久固定
                              </span>
                            ) : (
                              <div className='flex min-w-0 flex-1 items-center gap-2'>
                                <span
                                  className={cn(
                                    'inline-flex shrink-0 items-center gap-1 text-[11px] font-medium tabular-nums',
                                    ttl.expired
                                      ? 'text-destructive'
                                      : ttl.urgent
                                        ? 'text-destructive'
                                        : ttl.warning
                                          ? 'text-warning'
                                          : 'text-muted-foreground'
                                  )}
                                >
                                  <Clock className='size-3' />
                                  {ttl.label}
                                </span>
                                {!ttl.expired && (
                                  <div
                                    className='bg-muted/80 h-1.5 min-w-6 flex-1 overflow-hidden rounded-full'
                                    title={`剩余有效时长 ${ttl.progress}%`}
                                  >
                                    <div
                                      style={{ width: `${ttl.progress}%` }}
                                      className={cn(
                                        'h-full rounded-full transition-[width] duration-300',
                                        ttl.urgent
                                          ? 'bg-destructive'
                                          : ttl.warning
                                            ? 'bg-warning'
                                            : 'bg-success'
                                      )}
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            {!isPinned && !isReadOnlyKey && (
                              <RenewMailboxPopover
                                mailbox={mb}
                                expired={ttl.expired}
                                canPin={!cannotPin}
                                onRenewed={(updated) => {
                                  setMailboxes((prev) =>
                                    prev
                                      .map((item) => (item.id === updated.id ? updated : item))
                                      .sort(
                                        (a, b) =>
                                          Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned))
                                      )
                                  )
                                }}
                              />
                            )}
                            {isPinned && !isReadOnlyKey && (
                              <Button
                                size='sm'
                                variant='outline'
                                className='h-6 shrink-0 px-2 text-[11px]'
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleTogglePinMailbox(mb)
                                }}
                                title='取消永久固定'
                              >
                                <PinOff className='size-3' />
                                解除
                              </Button>
                            )}
                          </div>
                        </div>
                      </ContextMenuTrigger>

                      {/* Mailbox Right-Click Context Menu */}
                      <ContextMenuContent className='w-44'>
                        <ContextMenuItem onSelect={() => handleCopyText(mb.full_address, mb.id)}>
                          <Copy className='size-3.5' />
                          复制邮箱地址
                        </ContextMenuItem>
                        <ContextMenuItem
                          disabled={isReadOnlyKey || (!isPinned && cannotPin)}
                          onSelect={() => handleTogglePinMailbox(mb)}
                        >
                          {isPinned ? <PinOff className='size-3.5' /> : <Pin className='size-3.5' />}
                          {isPinned ? '取消永久固定' : '固定为永久邮箱'}
                        </ContextMenuItem>
                        <ContextMenuItem
                          disabled={isReadOnlyKey}
                          onSelect={() => setRemarkTargetMailbox(mb)}
                        >
                          <Tag className='size-3.5' />
                          {hasRemark ? '编辑备注' : '添加备注'}
                        </ContextMenuItem>
                        {!isPinned && !isReadOnlyKey && (
                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <RotateCw className='size-3.5' />
                              快捷续期
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent className='w-32'>
                              {RENEW_PRESETS.map((p) => (
                                <ContextMenuItem
                                  key={p.minutes}
                                  onSelect={() => handleQuickRenewMailbox(mb, p.minutes)}
                                >
                                  {ttl.expired ? p.label : `+${p.label}`}
                                </ContextMenuItem>
                              ))}
                              <ContextMenuSeparator />
                              <ContextMenuItem
                                disabled={cannotPin}
                                onSelect={() => handleTogglePinMailbox(mb)}
                              >
                                <InfinityIcon className='size-3.5' />
                                永久
                              </ContextMenuItem>
                            </ContextMenuSubContent>
                          </ContextMenuSub>
                        )}
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          variant='destructive'
                          disabled={isReadOnlyKey}
                          onSelect={() => setDeleteTargetMailbox(mb)}
                        >
                          <Trash2 className='size-3.5' />
                          删除邮箱
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  )
                })
              )}
            </div>
          </ScrollArea>
        </section>

        {/* ─── Pane 2: Emails List for Selected Mailbox (Only rendered when a mailbox is opened) ─── */}
        {selectedMailboxId && (
          <section
            className={cn(
              'flex min-h-0 flex-col',
              selectedEmailId && 'border-r',
              mobilePane !== 'emails' && 'hidden lg:flex'
            )}
          >
            <div className='flex flex-col gap-2.5 border-b p-3'>
              <div className='flex items-center justify-between gap-2'>
                <div className='flex min-w-0 items-center gap-1.5'>
                  <Button
                    size='icon-sm'
                    variant='ghost'
                    className='lg:hidden'
                    onClick={() => setMobilePane('mailboxes')}
                  >
                    <ArrowLeft className='size-4' />
                  </Button>
                  <div className='min-w-0'>
                    <div className='truncate text-sm font-semibold'>
                      收件箱
                      {emails.length > 0 && (
                        <span className='ml-1.5 text-xs font-normal text-muted-foreground'>
                          ({starredOnly ? `${filteredEmails.length}/${emails.length}` : emails.length})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className='flex shrink-0 items-center gap-1'>
                  {demo && selectedMailbox && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size='sm'
                          variant='secondary'
                          className='h-7 gap-1 px-2 text-xs'
                          onClick={handleSimulateDemoEmail}
                        >
                          <Sparkles className='size-3' />
                          模拟收件
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>发送一封带验证码的演示邮件到此邮箱</TooltipContent>
                    </Tooltip>
                  )}

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size='icon-sm'
                        variant={starredOnly ? 'secondary' : 'ghost'}
                        className='size-7'
                        onClick={() => setStarredOnly((v) => !v)}
                        aria-label='仅看收藏邮件'
                      >
                        <Star
                          className={cn(
                            'size-3.5',
                            starredOnly
                              ? 'fill-star text-star'
                              : 'text-muted-foreground'
                          )}
                        />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {starredOnly ? '显示全部邮件' : `仅查看已收藏邮件 (${starredCount})`}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size='icon-sm'
                        variant={autoRefresh ? 'secondary' : 'ghost'}
                        className='size-7'
                        onClick={() => setAutoRefresh((v) => !v)}
                      >
                        <span
                          className={cn(
                            'size-2 rounded-full',
                            autoRefresh ? 'bg-success animate-pulse' : 'bg-muted-foreground/40'
                          )}
                        />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {autoRefresh ? '自动轮询已开启（每 8 秒）' : '自动轮询已暂停'}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size='icon-sm'
                        variant='ghost'
                        className='size-7'
                        disabled={!selectedMailboxId || loadingEmails}
                        onClick={() => selectedMailboxId && loadEmailsForMailbox(selectedMailboxId, false, true)}
                      >
                        <RefreshCw className={cn('size-3.5', loadingEmails && 'animate-spin')} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>立即刷新邮件</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size='icon-sm'
                        variant='ghost'
                        className='size-7 text-muted-foreground hover:text-foreground'
                        onClick={handleCloseInbox}
                        aria-label='关闭收件箱'
                      >
                        <X className='size-3.5' />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>关闭收件箱面板</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              <SearchInput
                value={emailQuery}
                onChange={setEmailQuery}
                placeholder='搜索发件人或邮件主题...'
              />
            </div>

            <ScrollArea className='min-h-0 flex-1'>
              <div className='space-y-1 p-2'>
                {loadingEmails && emails.length === 0 ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className='space-y-2 rounded-lg p-3'>
                      <Skeleton className='h-3.5 w-1/2' />
                      <Skeleton className='h-4 w-5/6' />
                    </div>
                  ))
                ) : filteredEmails.length === 0 ? (
                  <div className='flex flex-col items-center justify-center px-5 py-14 text-center'>
                    <div className='bg-muted mb-3 flex size-10 items-center justify-center rounded-full'>
                      <MailOpen className='size-5 text-muted-foreground' />
                    </div>
                    <p className='text-sm font-medium'>
                      {starredOnly ? '暂无已收藏邮件' : '等待新邮件进入'}
                    </p>
                    <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
                      {starredOnly ? (
                        '右键点击任意邮件即可将其加入收藏'
                      ) : (
                        <>
                          向{' '}
                          <span className='font-mono text-foreground'>
                            {selectedMailbox?.full_address}
                          </span>{' '}
                          发送邮件后将自动显示在这里。
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  filteredEmails.map((item) => {
                    const sender = getSenderDisplay(item.sender)
                    const code = extractVerificationCode(item.subject, item.body_text)
                    const active = item.id === selectedEmailId
                    const starred = Boolean(item.is_starred)

                    return (
                      <ContextMenu key={item.id}>
                        <ContextMenuTrigger asChild>
                          <div
                            role='button'
                            tabIndex={0}
                            onClick={() => {
                              setSelectedEmailId(item.id)
                              setMobilePane('detail')
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                setSelectedEmailId(item.id)
                                setMobilePane('detail')
                              }
                            }}
                            className={cn(
                              'group relative flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-all',
                              active
                                ? 'border-primary/40 bg-accent/70 shadow-2xs'
                                : 'border-transparent hover:border-border hover:bg-muted/40'
                            )}
                          >
                            <div className='flex items-center justify-between gap-2'>
                              <div className='flex min-w-0 items-center gap-2'>
                                <Avatar className='size-6 border'>
                                  <AvatarFallback className='bg-primary/10 text-primary text-[11px] font-semibold'>
                                    {sender.initial}
                                  </AvatarFallback>
                                </Avatar>
                                <span className='truncate text-xs font-semibold text-foreground'>
                                  {sender.name}
                                </span>
                              </div>
                              <div className='flex shrink-0 items-center gap-1.5'>
                                {starred && (
                                  <Star className='size-3.5 fill-star text-star' />
                                )}
                                <span className='text-[11px] text-muted-foreground'>
                                  {formatRelativeTime(item.received_at)}
                                </span>
                              </div>
                            </div>

                            <div className='line-clamp-1 text-[13px] font-medium text-foreground'>
                              {item.subject || '(无主题)'}
                            </div>

                            <div className='flex items-center justify-between gap-2'>
                              <span className='text-[11px] text-muted-foreground'>
                                {formatBytes(item.size_bytes)}
                              </span>
                              {code && (
                                <Badge variant='success' className='font-mono text-[10px]'>
                                  验证码 {code}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </ContextMenuTrigger>

                        {/* Inbox Email Right-Click Context Menu */}
                        <ContextMenuContent className='w-48'>
                          <ContextMenuItem
                            disabled={isReadOnlyKey}
                            onSelect={() => handleToggleStar(item.id, !starred)}
                          >
                            <Star
                              className={cn(
                                'size-3.5',
                                starred && 'fill-star text-star'
                              )}
                            />
                            {starred ? '取消收藏' : '收藏邮件'}
                          </ContextMenuItem>
                          {code && (
                            <ContextMenuItem
                              onSelect={() => handleCopyText(code, `otp-${item.id}`, `验证码 ${code} 已复制`)}
                            >
                              <KeyRound className='size-3.5' />
                              复制验证码 ({code})
                            </ContextMenuItem>
                          )}
                          <ContextMenuItem
                            onSelect={() => handleCopyText(item.sender || '', `sender-${item.id}`, '发件人已复制')}
                          >
                            <Copy className='size-3.5' />
                            复制发件人
                          </ContextMenuItem>
                          <ContextMenuItem
                            onSelect={() => handleCopyText(item.subject || '', `subj-${item.id}`, '邮件主题已复制')}
                          >
                            <Copy className='size-3.5' />
                            复制邮件主题
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            variant='destructive'
                            disabled={isReadOnlyKey}
                            onSelect={() => handleDeleteEmail(item.id)}
                          >
                            <Trash2 className='size-3.5' />
                            删除邮件
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    )
                  })
                )}
              </div>
            </ScrollArea>
          </section>
        )}

        {/* ─── Pane 3: Email Reading Pane (Only rendered when an email is explicitly opened) ─── */}
        {selectedMailboxId && selectedEmailId && (
          <section
            className={cn(
              'bg-background flex min-h-0 flex-col',
              mobilePane !== 'detail' && 'hidden lg:flex'
            )}
          >
            {loadingDetail ? (
              <div className='space-y-4 p-6'>
                <Skeleton className='h-6 w-2/3' />
                <Skeleton className='h-4 w-1/3' />
                <Separator />
                <Skeleton className='h-64 w-full' />
              </div>
            ) : emailDetail ? (
              <>
                {/* Reading toolbar */}
                <div className='flex items-center justify-between gap-2 border-b px-4 py-2.5'>
                  <div className='flex items-center gap-2'>
                    <Button
                      size='sm'
                      variant='ghost'
                      className='h-7 px-2 lg:hidden'
                      onClick={() => setMobilePane('emails')}
                    >
                      <ArrowLeft className='size-4' />
                      返回列表
                    </Button>
                  </div>
                  <div className='flex items-center gap-1.5'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='h-7 px-2.5 text-xs'
                      disabled={isReadOnlyKey}
                      onClick={() => handleToggleStar(emailDetail.id, !emailDetail.is_starred)}
                    >
                      <Star
                        className={cn(
                          'size-3.5',
                          emailDetail.is_starred &&
                            'fill-star text-star'
                        )}
                      />
                      {emailDetail.is_starred ? '已收藏' : '收藏'}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size='sm' variant='outline' className='h-7 gap-1 px-2.5 text-xs'>
                          <Copy className='size-3.5' />
                          复制
                          <ChevronDown className='size-3 opacity-60' />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align='end' className='w-44'>
                        {(() => {
                          const otp = extractVerificationCode(emailDetail.subject, emailDetail.body_text)
                          return otp ? (
                            <>
                              <DropdownMenuItem
                                onClick={() => handleCopyText(otp, 'copy-otp', `验证码 ${otp} 已复制`)}
                              >
                                <KeyRound className='size-3.5' />
                                复制验证码 ({otp})
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          ) : null
                        })()}
                        <DropdownMenuItem
                          onClick={() => handleCopyText(emailDetail.sender || '', 'copy-sender', '发件人已复制')}
                        >
                          <Copy className='size-3.5' />
                          复制发件人
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleCopyText(emailDetail.subject || '', 'copy-subject', '邮件主题已复制')}
                        >
                          <Copy className='size-3.5' />
                          复制邮件主题
                        </DropdownMenuItem>
                        {selectedMailbox?.full_address && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleCopyText(selectedMailbox.full_address, 'copy-recipient', '收件人地址已复制')
                            }
                          >
                            <Copy className='size-3.5' />
                            复制收件人
                          </DropdownMenuItem>
                        )}
                        {emailDetail.body_text && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleCopyText(emailDetail.body_text, 'copy-body', '纯文本正文已复制')
                            }
                          >
                            <FileText className='size-3.5' />
                            复制纯文本正文
                          </DropdownMenuItem>
                        )}
                        {emailDetail.raw_message && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleCopyText(emailDetail.raw_message || '', 'copy-raw', '原始报文已复制')
                            }
                          >
                            <FileText className='size-3.5' />
                            复制原始报文
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => handleCopyText(emailDetail.id, 'copy-id', '邮件 ID 已复制')}
                        >
                          <Copy className='size-3.5' />
                          复制邮件 ID
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      size='sm'
                      variant='outline'
                      className='text-destructive hover:bg-destructive/10 hover:text-destructive h-7 px-2.5 text-xs'
                      disabled={isReadOnlyKey}
                      onClick={() => handleDeleteEmail(emailDetail.id)}
                    >
                      <Trash2 className='size-3.5' />
                      删除
                    </Button>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          className='size-7 text-muted-foreground hover:text-foreground'
                          onClick={handleCloseEmail}
                          aria-label='关闭邮件'
                        >
                          <X className='size-4' />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>关闭邮件阅读器</TooltipContent>
                    </Tooltip>
                  </div>
                </div>

                <ScrollArea className='min-h-0 flex-1'>
                  <div className='mx-auto max-w-3xl space-y-5 p-5 sm:p-6'>
                    <div className='space-y-3'>
                      <h1 className='text-lg leading-snug font-semibold tracking-tight text-foreground sm:text-xl'>
                        {emailDetail.subject || '(无主题)'}
                      </h1>

                      <div className='bg-muted/35 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5'>
                        <div className='flex min-w-0 items-center gap-2.5'>
                          <Avatar className='size-9 border'>
                            <AvatarFallback className='bg-primary/10 text-primary text-xs font-semibold'>
                              {getSenderDisplay(emailDetail.sender).initial}
                            </AvatarFallback>
                          </Avatar>
                          <div className='min-w-0'>
                            <div className='truncate text-sm font-medium text-foreground'>
                              {emailDetail.sender || '未知发件人'}
                            </div>
                            <div className='truncate text-xs text-muted-foreground'>
                              收件人：
                              <span className='font-mono text-foreground/80'>
                                {selectedMailbox?.full_address || '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className='ml-auto shrink-0 text-right text-xs text-muted-foreground'>
                          <div>{formatDateTime(emailDetail.received_at)}</div>
                          <div>{formatRelativeTime(emailDetail.received_at)}</div>
                        </div>
                      </div>
                    </div>

                    <EmailRenderer
                      id={emailDetail.id}
                      sender={emailDetail.sender}
                      recipient={selectedMailbox?.full_address}
                      receivedAt={emailDetail.received_at}
                      sizeBytes={emailDetail.size_bytes}
                      isStarred={Boolean(emailDetail.is_starred)}
                      subject={emailDetail.subject}
                      bodyHtml={emailDetail.body_html}
                      bodyText={emailDetail.body_text}
                      rawMessage={emailDetail.raw_message}
                    />
                  </div>
                </ScrollArea>
              </>
            ) : null}
          </section>
        )}
      </div>

      <CreateMailboxDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        domains={domains}
        onCreated={(mb) => {
          setMailboxes((prev) => [mb, ...prev])
          setSelectedMailboxId(mb.id)
          setMobilePane('emails')
        }}
      />

      <EditRemarkDialog
        mailbox={remarkTargetMailbox}
        onOpenChange={(open) => !open && setRemarkTargetMailbox(null)}
        onUpdated={(updated) => {
          setMailboxes((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
        }}
      />

      <AlertDialog
        open={Boolean(deleteTargetMailbox)}
        onOpenChange={(open) => !open && setDeleteTargetMailbox(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除临时邮箱？</AlertDialogTitle>
            <AlertDialogDescription>
              将永久删除{' '}
              <span className='font-mono font-medium text-foreground'>
                {deleteTargetMailbox?.full_address}
              </span>{' '}
              及其下的所有邮件，此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className='bg-destructive text-destructive-foreground hover:bg-destructive/90'
              onClick={handleDeleteMailbox}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
