import * as React from 'react'
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FolderKanban,
  Globe,
  Inbox,
  KeyRound,
  Loader2,
  Pin,
  Plus,
  Save,
  Shield,
  SlidersHorizontal,
  Trash2,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { api } from '@/lib/api'
import { formatDateTime, getRemainingInfo } from '@/lib/utils'
import type { Account, APIKeyItem, Domain, DomainGroup, Mailbox } from '@/types/api'
import { CreateApiKeyDialog } from '@/components/create-api-key-dialog'
import { SearchInput } from '@/components/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface AccountDetailSheetProps {
  account: Account | null
  domains: Domain[]
  groups: DomainGroup[]
  onOpenChange: (open: boolean) => void
  onUpdated: (updated: Account) => void
}

function toDateInputValue(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function AccountDetailSheet({
  account,
  domains,
  groups,
  onOpenChange,
  onUpdated,
}: AccountDetailSheetProps) {
  const { account: currentActor } = useAuth()
  const { copiedId, copy } = useCopyFeedback()
  const isSelf = Boolean(account && currentActor && account.id === currentActor.id)

  const [tab, setTab] = React.useState('basic')
  const [saving, setSaving] = React.useState(false)

  // Editable fields
  const [remark, setRemark] = React.useState('')
  const [isAdmin, setIsAdmin] = React.useState(false)
  const [isActive, setIsActive] = React.useState(true)
  const [expiresDate, setExpiresDate] = React.useState('')

  const [groupIds, setGroupIds] = React.useState<number[]>([])
  const [domainIds, setDomainIds] = React.useState<number[]>([])
  const [domainSearch, setDomainSearch] = React.useState('')

  const [maxActive, setMaxActive] = React.useState('')
  const [maxPinned, setMaxPinned] = React.useState('')
  const [rateLimit, setRateLimit] = React.useState('')
  const [canSubmitDomain, setCanSubmitDomain] = React.useState(true)

  // Mailboxes & Keys sub-resources
  const [mailboxes, setMailboxes] = React.useState<Mailbox[]>([])
  const [keys, setKeys] = React.useState<APIKeyItem[]>([])
  const [loadingSub, setLoadingSub] = React.useState(false)
  const [revealedKeys, setRevealedKeys] = React.useState<Set<string>>(new Set())
  const [createKeyOpen, setCreateKeyOpen] = React.useState(false)

  // Admin create mailbox inline form
  const [newMbOpen, setNewMbOpen] = React.useState(false)
  const [newMbPrefix, setNewMbPrefix] = React.useState('')
  const [newMbDomain, setNewMbDomain] = React.useState('')
  const [newMbRemark, setNewMbRemark] = React.useState('')
  const [newMbPinned, setNewMbPinned] = React.useState(true)
  const [creatingMb, setCreatingMb] = React.useState(false)

  const loadSubResources = React.useCallback(async (acctId: string) => {
    setLoadingSub(true)
    try {
      const [mbs, ks] = await Promise.all([
        api.admin.listAccountMailboxes(acctId),
        api.admin.listAccountKeys(acctId),
      ])
      setMailboxes(mbs)
      setKeys(ks)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载名下资源失败')
    } finally {
      setLoadingSub(false)
    }
  }, [])

  React.useEffect(() => {
    if (!account) return
    setTab('basic')
    setRemark(account.remark || '')
    setIsAdmin(Boolean(account.is_admin))
    setIsActive(account.is_active !== false)
    setExpiresDate(toDateInputValue(account.expires_at))
    setGroupIds(account.group_ids || [])
    setDomainIds(account.domain_ids || [])
    setDomainSearch('')
    setMaxActive(
      account.max_active_mailboxes !== null && account.max_active_mailboxes !== undefined
        ? String(account.max_active_mailboxes)
        : ''
    )
    setMaxPinned(
      account.max_pinned_mailboxes !== null && account.max_pinned_mailboxes !== undefined
        ? String(account.max_pinned_mailboxes)
        : ''
    )
    setRateLimit(
      account.rate_limit !== null && account.rate_limit !== undefined ? String(account.rate_limit) : ''
    )
    setCanSubmitDomain(account.can_submit_domain !== false)
    setRevealedKeys(new Set())
    setNewMbOpen(false)
    loadSubResources(account.id)
  }, [account, loadSubResources])

  const activeDomains = React.useMemo(() => domains.filter((d) => d.is_active), [domains])

  React.useEffect(() => {
    if (newMbOpen && !newMbDomain && activeDomains.length > 0) {
      setNewMbDomain(activeDomains[0].domain)
    }
  }, [newMbOpen, newMbDomain, activeDomains])

  const filteredDomains = React.useMemo(() => {
    const q = domainSearch.trim().toLowerCase()
    if (!q) return domains
    return domains.filter((d) => d.domain.toLowerCase().includes(q))
  }, [domains, domainSearch])

  // Compute domains this target account can access (for scoping its new API keys)
  const accountAccessibleDomains = React.useMemo(() => {
    if (!account) return []
    if (isAdmin) return domains
    const allowed = new Set<number>(domainIds)
    for (const g of groups) {
      if (groupIds.includes(g.id)) {
        for (const did of g.domain_ids) allowed.add(did)
      }
    }
    for (const d of domains) {
      if (d.owner_account_id === account.id) allowed.add(d.id)
    }
    return domains.filter((d) => allowed.has(d.id))
  }, [account, isAdmin, domains, groups, groupIds, domainIds])

  const domainMap = React.useMemo(() => new Map(domains.map((d) => [d.id, d.domain])), [domains])

  if (!account) return null

  const handleSaveBasic = async () => {
    setSaving(true)
    try {
      const expiresAt = expiresDate ? new Date(`${expiresDate}T23:59:59`).toISOString() : null
      const updated = await api.admin.updateAccount(account.id, {
        remark,
        is_admin: isAdmin,
        is_active: isActive,
        clear_expires_at: !expiresDate,
        expires_at: expiresAt,
      })
      onUpdated(updated)
      toast.success('账号基本信息已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveDomains = async () => {
    setSaving(true)
    try {
      const updated = await api.admin.updateAccount(account.id, {
        group_ids: groupIds,
        domain_ids: domainIds,
      })
      onUpdated(updated)
      toast.success('域名空间授权已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存域名授权失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveQuotas = async () => {
    const parsedActive = maxActive.trim() === '' ? null : Number(maxActive.trim())
    const parsedPinned = maxPinned.trim() === '' ? null : Number(maxPinned.trim())
    const parsedRate = rateLimit.trim() === '' ? null : Number(rateLimit.trim())

    if (parsedActive !== null && (!Number.isInteger(parsedActive) || parsedActive < 0)) {
      toast.warning('活跃邮箱上限须为 >= 0 的整数，或留空表示不限')
      return
    }
    if (parsedPinned !== null && (!Number.isInteger(parsedPinned) || parsedPinned < 0)) {
      toast.warning('永久固定上限须为 >= 0 的整数，或留空表示不限')
      return
    }
    if (parsedRate !== null && (!Number.isInteger(parsedRate) || parsedRate <= 0)) {
      toast.warning('独立限速须为 > 0 的整数，或留空跟随全站默认')
      return
    }

    setSaving(true)
    try {
      const updated = await api.admin.updateAccount(account.id, {
        clear_max_active_mailboxes: parsedActive === null,
        max_active_mailboxes: parsedActive,
        clear_max_pinned_mailboxes: parsedPinned === null,
        max_pinned_mailboxes: parsedPinned,
        clear_rate_limit: parsedRate === null,
        rate_limit: parsedRate,
        can_submit_domain: canSubmitDomain,
      })
      onUpdated(updated)
      toast.success('配额与权限设置已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存配额失败')
    } finally {
      setSaving(false)
    }
  }

  const handleCreateMailbox = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreatingMb(true)
    try {
      const created = await api.admin.createMailboxForAccount(account.id, {
        address: newMbPrefix.trim() || undefined,
        domain: newMbDomain || undefined,
        remark: newMbRemark.trim() || undefined,
        is_pinned: newMbPinned,
      })
      setMailboxes((prev) => [created, ...prev])
      setNewMbPrefix('')
      setNewMbRemark('')
      setNewMbOpen(false)
      toast.success(`已为 ${account.username} 创建邮箱 ${created.full_address}`)
      onUpdated({
        ...account,
        active_mailboxes_count: (account.active_mailboxes_count || 0) + 1,
        pinned_mailboxes_count:
          (account.pinned_mailboxes_count || 0) + (created.is_pinned ? 1 : 0),
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '代建邮箱失败')
    } finally {
      setCreatingMb(false)
    }
  }

  const handleDeleteMailbox = async (mb: Mailbox) => {
    try {
      await api.admin.deleteMailboxForAccount(account.id, mb.id)
      setMailboxes((prev) => prev.filter((item) => item.id !== mb.id))
      toast.success(`已删除邮箱 ${mb.full_address}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除邮箱失败')
    }
  }

  const handleRevokeKey = async (k: APIKeyItem) => {
    try {
      await api.admin.deleteAccountKey(account.id, k.id)
      setKeys((prev) => prev.filter((item) => item.id !== k.id))
      toast.success(`已吊销密钥「${k.name}」`)
      onUpdated({ ...account, keys_count: Math.max(0, (account.keys_count || keys.length) - 1) })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '吊销密钥失败')
    }
  }

  return (
    <>
      <Sheet open={Boolean(account)} onOpenChange={onOpenChange}>
        <SheetContent className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-xl'>
          <SheetHeader className='border-b px-4 py-4 sm:px-5'>
            <div className='flex flex-wrap items-center gap-2 pr-6'>
              <SheetTitle className='text-lg'>{account.username}</SheetTitle>
              {isAdmin ? (
                <Badge variant='warning'>
                  <Shield className='size-3' />
                  管理员
                </Badge>
              ) : (
                <Badge variant='secondary'>普通用户</Badge>
              )}
              {!isActive && <Badge variant='destructive'>已冻结</Badge>}
            </div>
            <SheetDescription className='text-xs'>
              创建于 {formatDateTime(account.created_at)}
              {isSelf ? ' · 当前登录账号' : ''}
            </SheetDescription>
          </SheetHeader>

          <Tabs value={tab} onValueChange={setTab} className='flex min-h-0 flex-1 flex-col'>
            <div className='border-b px-4 py-2.5 sm:px-5'>
              <TabsList className='grid w-full grid-cols-4'>
                <TabsTrigger value='basic' className='gap-1 px-1.5 text-[11px] sm:px-2.5 sm:text-xs'>
                  <User className='hidden size-3.5 sm:inline' />
                  基本信息
                </TabsTrigger>
                <TabsTrigger value='domains' className='gap-1 px-1.5 text-[11px] sm:px-2.5 sm:text-xs'>
                  <Globe className='hidden size-3.5 sm:inline' />
                  域名授权
                </TabsTrigger>
                <TabsTrigger value='quotas' className='gap-1 px-1.5 text-[11px] sm:px-2.5 sm:text-xs'>
                  <SlidersHorizontal className='hidden size-3.5 sm:inline' />
                  配额权限
                </TabsTrigger>
                <TabsTrigger value='resources' className='gap-1 px-1.5 text-[11px] sm:px-2.5 sm:text-xs'>
                  <KeyRound className='hidden size-3.5 sm:inline' />
                  邮箱与密钥
                </TabsTrigger>
              </TabsList>
            </div>

            <div className='min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5'>
              {/* Tab 1: Basic Info */}
              <TabsContent value='basic' className='mt-0 space-y-4'>
                <div className='space-y-1.5'>
                  <Label htmlFor='acct-remark' className='text-xs'>
                    账号备注
                  </Label>
                  <Input
                    id='acct-remark'
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder='例如：研发测试同事 / GitHub CI 脚本'
                    maxLength={64}
                  />
                </div>

                <div className='flex items-center justify-between rounded-lg border p-3.5'>
                  <div className='space-y-0.5'>
                    <div className='text-sm font-medium'>管理员角色</div>
                    <p className='text-xs text-muted-foreground'>
                      管理员拥有全部域名、账户管理与系统设置权限，不受配额限制。
                    </p>
                  </div>
                  <Switch
                    checked={isAdmin}
                    disabled={isSelf}
                    onCheckedChange={setIsAdmin}
                    aria-label='切换管理员角色'
                  />
                </div>

                <div className='flex items-center justify-between rounded-lg border p-3.5'>
                  <div className='space-y-0.5'>
                    <div className='text-sm font-medium'>账号启用状态</div>
                    <p className='text-xs text-muted-foreground'>
                      关闭即冻结该账号，立即暂停登录与 API 请求，历史邮件与邮箱保留。
                    </p>
                  </div>
                  <Switch
                    checked={isActive}
                    disabled={isSelf}
                    onCheckedChange={setIsActive}
                    aria-label='切换账号启用状态'
                  />
                </div>

                <div className='space-y-1.5'>
                  <div className='flex items-center justify-between'>
                    <Label htmlFor='acct-expiry' className='text-xs'>
                      账号有效期（留空表示永不过期）
                    </Label>
                    {expiresDate && (
                      <button
                        type='button'
                        onClick={() => setExpiresDate('')}
                        className='text-xs text-muted-foreground hover:text-foreground'
                      >
                        清除有效期
                      </button>
                    )}
                  </div>
                  <Input
                    id='acct-expiry'
                    type='date'
                    value={expiresDate}
                    onChange={(e) => setExpiresDate(e.target.value)}
                  />
                </div>

                <div className='pt-2'>
                  <Button size='sm' onClick={handleSaveBasic} disabled={saving}>
                    {saving ? <Loader2 className='size-4 animate-spin' /> : <Save className='size-4' />}
                    保存基本信息
                  </Button>
                </div>
              </TabsContent>

              {/* Tab 2: Domain Authorization */}
              <TabsContent value='domains' className='mt-0 space-y-4'>
                {isAdmin ? (
                  <div className='bg-muted/35 rounded-lg border p-4 text-xs leading-relaxed text-muted-foreground'>
                    当前账号为<span className='font-medium text-foreground'>管理员</span>，默认可查看和使用全站所有域名（含未分组与私有域名）。如需按域名隔离，请先在「基本信息」中取消管理员角色。
                  </div>
                ) : (
                  <>
                    <div className='space-y-2'>
                      <div className='flex items-center gap-1.5 text-xs font-medium text-foreground'>
                        <FolderKanban className='size-3.5 text-primary' />
                        按域名分组授权（勾中即可见可用）
                      </div>
                      <div className='space-y-1.5'>
                        {groups.map((g) => (
                          <label
                            key={g.id}
                            className='hover:bg-muted/40 flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5'
                          >
                            <div className='flex min-w-0 items-center gap-2.5'>
                              <Checkbox
                                checked={groupIds.includes(g.id)}
                                onCheckedChange={(checked) =>
                                  setGroupIds((prev) =>
                                    checked
                                      ? Array.from(new Set([...prev, g.id]))
                                      : prev.filter((id) => id !== g.id)
                                  )
                                }
                              />
                              <div className='min-w-0'>
                                <div className='flex items-center gap-1.5 text-sm font-medium'>
                                  <span className='truncate'>{g.name}</span>
                                  {g.is_default && (
                                    <Badge variant='secondary' className='text-[10px]'>
                                      默认
                                    </Badge>
                                  )}
                                </div>
                                {g.description && (
                                  <div className='truncate text-xs text-muted-foreground'>
                                    {g.description}
                                  </div>
                                )}
                              </div>
                            </div>
                            <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
                              {g.domain_count} 个域
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <Separator />

                    <div className='space-y-2'>
                      <div className='flex items-center justify-between gap-2'>
                        <span className='text-xs font-medium text-foreground'>
                          额外指定单个域名（可选）
                        </span>
                        <span className='text-xs text-muted-foreground'>
                          已直选 {domainIds.length} 个
                        </span>
                      </div>
                      {domains.length > 6 && (
                        <SearchInput
                          value={domainSearch}
                          onChange={setDomainSearch}
                          placeholder='搜索域名...'
                        />
                      )}
                      <div className='max-h-52 space-y-1 overflow-y-auto rounded-lg border p-2'>
                        {filteredDomains.map((d) => {
                          const fromGroup = groups.some(
                            (g) => groupIds.includes(g.id) && g.domain_ids.includes(d.id)
                          )
                          const isOwner = d.owner_account_id === account.id
                          return (
                            <label
                              key={d.id}
                              className='hover:bg-muted/40 flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs'
                            >
                              <div className='flex min-w-0 items-center gap-2'>
                                <Checkbox
                                  checked={domainIds.includes(d.id)}
                                  onCheckedChange={(checked) =>
                                    setDomainIds((prev) =>
                                      checked
                                        ? Array.from(new Set([...prev, d.id]))
                                        : prev.filter((id) => id !== d.id)
                                    )
                                  }
                                />
                                <span className='truncate font-mono'>{d.domain}</span>
                              </div>
                              <div className='flex shrink-0 items-center gap-1'>
                                {fromGroup && <Badge variant='success' className='text-[10px]'>已通过分组</Badge>}
                                {isOwner && <Badge variant='info' className='text-[10px]'>自有域名</Badge>}
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </div>

                    <Button size='sm' onClick={handleSaveDomains} disabled={saving}>
                      {saving ? <Loader2 className='size-4 animate-spin' /> : <Save className='size-4' />}
                      保存域名授权
                    </Button>
                  </>
                )}
              </TabsContent>

              {/* Tab 3: Quotas & Permissions */}
              <TabsContent value='quotas' className='mt-0 space-y-4'>
                {isAdmin && (
                  <div className='bg-muted/35 rounded-lg border p-3 text-xs text-muted-foreground'>
                    提示：管理员不受下方配额限制；配置仍可保存，降级为普通用户后即生效。
                  </div>
                )}

                <div className='grid grid-cols-1 gap-3.5 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='q-active' className='text-xs'>
                      活跃邮箱上限
                    </Label>
                    <Input
                      id='q-active'
                      type='number'
                      min={0}
                      value={maxActive}
                      onChange={(e) => setMaxActive(e.target.value)}
                      placeholder='留空 = 不限，填 0 = 禁止自建'
                    />
                    <p className='text-[11px] text-muted-foreground'>
                      填 0 表示禁止该账号新建邮箱（仅能收看管理员代建邮箱）。
                    </p>
                  </div>

                  <div className='space-y-1.5'>
                    <Label htmlFor='q-pinned' className='text-xs'>
                      永久固定上限
                    </Label>
                    <Input
                      id='q-pinned'
                      type='number'
                      min={0}
                      value={maxPinned}
                      onChange={(e) => setMaxPinned(e.target.value)}
                      placeholder='留空 = 不限，填 0 = 禁止固定'
                    />
                    <p className='text-[11px] text-muted-foreground'>
                      控制最多可固定为永久邮箱的数量，0 表示禁用固定功能。
                    </p>
                  </div>
                </div>

                <div className='space-y-1.5'>
                  <Label htmlFor='q-rate' className='text-xs'>
                    独立 API 请求频率上限（次 / 窗口）
                  </Label>
                  <Input
                    id='q-rate'
                    type='number'
                    min={1}
                    value={rateLimit}
                    onChange={(e) => setRateLimit(e.target.value)}
                    placeholder='留空 = 跟随全站默认限流'
                  />
                </div>

                <div className='flex items-center justify-between rounded-lg border p-3.5'>
                  <div className='space-y-0.5'>
                    <div className='text-sm font-medium'>允许自行提交域名</div>
                    <p className='text-xs text-muted-foreground'>
                      开启后该用户可自行提交自有域名进行 MX 验证，通过后自动归属其本人私有。
                    </p>
                  </div>
                  <Switch
                    checked={canSubmitDomain}
                    onCheckedChange={setCanSubmitDomain}
                    aria-label='允许自行提交域名'
                  />
                </div>

                <Button size='sm' onClick={handleSaveQuotas} disabled={saving}>
                  {saving ? <Loader2 className='size-4 animate-spin' /> : <Save className='size-4' />}
                  保存配额与权限
                </Button>
              </TabsContent>

              {/* Tab 4: Mailboxes & API Keys */}
              <TabsContent value='resources' className='mt-0 space-y-5'>
                {loadingSub ? (
                  <div className='flex justify-center py-10'>
                    <Loader2 className='size-5 animate-spin text-muted-foreground' />
                  </div>
                ) : (
                  <>
                    {/* Section A: Account's Mailboxes (Admin Assign / Create) */}
                    <div className='space-y-2.5'>
                      <div className='flex items-center justify-between'>
                        <div className='flex items-center gap-1.5 text-sm font-semibold'>
                          <Inbox className='size-4 text-primary' />
                          名下邮箱 ({mailboxes.length})
                        </div>
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 text-xs'
                          onClick={() => setNewMbOpen((v) => !v)}
                        >
                          <Plus className='size-3.5' />
                          代建指定邮箱
                        </Button>
                      </div>

                      {newMbOpen && (
                        <form
                          onSubmit={handleCreateMailbox}
                          className='bg-muted/30 space-y-3 rounded-lg border p-3'
                        >
                          <div className='grid grid-cols-2 gap-2'>
                            <Input
                              value={newMbPrefix}
                              onChange={(e) => setNewMbPrefix(e.target.value)}
                              placeholder='前缀（留空随机）'
                              className='h-8 text-xs font-mono'
                            />
                            <Select value={newMbDomain} onValueChange={setNewMbDomain}>
                              <SelectTrigger className='h-8 text-xs'>
                                <SelectValue placeholder='选择激活域名' />
                              </SelectTrigger>
                              <SelectContent>
                                {activeDomains.map((d) => (
                                  <SelectItem key={d.id} value={d.domain}>
                                    @{d.domain}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className='flex flex-wrap items-center justify-between gap-2'>
                            <Input
                              value={newMbRemark}
                              onChange={(e) => setNewMbRemark(e.target.value)}
                              placeholder='可选备注（如：接码专用）'
                              className='h-8 flex-1 text-xs'
                            />
                            <label className='flex items-center gap-1.5 text-xs'>
                              <Checkbox
                                checked={newMbPinned}
                                onCheckedChange={(c) => setNewMbPinned(Boolean(c))}
                              />
                              永久固定
                            </label>
                          </div>
                          <div className='flex justify-end gap-1.5'>
                            <Button
                              type='button'
                              size='sm'
                              variant='ghost'
                              className='h-7 text-xs'
                              onClick={() => setNewMbOpen(false)}
                            >
                              取消
                            </Button>
                            <Button type='submit' size='sm' className='h-7 text-xs' disabled={creatingMb}>
                              {creatingMb && <Loader2 className='size-3 animate-spin' />}
                              确认代建
                            </Button>
                          </div>
                        </form>
                      )}

                      {mailboxes.length === 0 ? (
                        <div className='rounded-lg border border-dashed py-5 text-center text-xs text-muted-foreground'>
                          该账号名下暂无邮箱
                        </div>
                      ) : (
                        <div className='divide-y rounded-lg border'>
                          {mailboxes.map((mb) => {
                            const ttl = getRemainingInfo(mb.expires_at)
                            return (
                              <div
                                key={mb.id}
                                className='flex items-center justify-between gap-2 px-3 py-2 text-xs'
                              >
                                <div className='min-w-0'>
                                  <div className='flex items-center gap-1.5 font-mono font-medium'>
                                    <span className='truncate'>{mb.full_address}</span>
                                    {mb.is_pinned && (
                                      <Badge variant='secondary' className='gap-0.5 text-[10px] text-primary'>
                                        <Pin className='size-2.5' />
                                        永久
                                      </Badge>
                                    )}
                                  </div>
                                  <div className='mt-0.5 text-[11px] text-muted-foreground'>
                                    {mb.remark ? `${mb.remark} · ` : ''}
                                    {mb.is_pinned ? '永不过期' : ttl.label}
                                  </div>
                                </div>
                                <Button
                                  size='icon-sm'
                                  variant='ghost'
                                  className='text-destructive hover:bg-destructive/10 hover:text-destructive size-7'
                                  onClick={() => handleDeleteMailbox(mb)}
                                  title='删除邮箱'
                                >
                                  <Trash2 className='size-3.5' />
                                </Button>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <Separator />

                    {/* Section B: Multi API Keys */}
                    <div className='space-y-2.5'>
                      <div className='flex items-center justify-between'>
                        <div className='flex items-center gap-1.5 text-sm font-semibold'>
                          <KeyRound className='size-4 text-primary' />
                          API 密钥 ({keys.length})
                        </div>
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 text-xs'
                          onClick={() => setCreateKeyOpen(true)}
                        >
                          <Plus className='size-3.5' />
                          新建密钥
                        </Button>
                      </div>

                      {keys.length === 0 ? (
                        <div className='rounded-lg border border-dashed py-5 text-center text-xs text-muted-foreground'>
                          暂无 API 密钥
                        </div>
                      ) : (
                        <div className='divide-y rounded-lg border'>
                          {keys.map((k) => {
                            const revealed = revealedKeys.has(k.id)
                            const expired = Boolean(
                              k.expires_at && new Date(k.expires_at).getTime() < Date.now()
                            )
                            const scopeNames = (k.allowed_domain_ids || [])
                              .map((id) => domainMap.get(id) || `#${id}`)
                              .slice(0, 2)
                            return (
                              <div key={k.id} className='space-y-1.5 px-3 py-2.5 text-xs'>
                                <div className='flex items-center justify-between gap-2'>
                                  <div className='flex flex-wrap items-center gap-1.5'>
                                    <span className='font-medium text-foreground'>{k.name}</span>
                                    <Badge
                                      variant={k.scope === 'read_only' ? 'info' : 'secondary'}
                                      className='text-[10px]'
                                    >
                                      {k.scope === 'read_only' ? '只读' : '读写'}
                                    </Badge>
                                    {k.allowed_domain_ids.length > 0 && (
                                      <Badge variant='outline' className='text-[10px]'>
                                        限 {scopeNames.join(', ')}
                                        {k.allowed_domain_ids.length > 2
                                          ? ` +${k.allowed_domain_ids.length - 2}`
                                          : ''}
                                      </Badge>
                                    )}
                                    {expired && (
                                      <Badge variant='destructive' className='text-[10px]'>
                                        已过期
                                      </Badge>
                                    )}
                                  </div>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    className='text-destructive hover:bg-destructive/10 hover:text-destructive size-6'
                                    onClick={() => handleRevokeKey(k)}
                                    title='吊销此密钥'
                                  >
                                    <Trash2 className='size-3.5' />
                                  </Button>
                                </div>
                                <div className='flex items-center justify-between gap-2'>
                                  <code className='truncate font-mono text-[11px] text-muted-foreground'>
                                    {revealed ? k.key_value : `${k.key_value.slice(0, 12)}••••••••`}
                                  </code>
                                  <div className='flex shrink-0 items-center gap-0.5'>
                                    <Button
                                      size='icon-sm'
                                      variant='ghost'
                                      className='size-6'
                                      onClick={() =>
                                        setRevealedKeys((prev) => {
                                          const next = new Set(prev)
                                          if (next.has(k.id)) next.delete(k.id)
                                          else next.add(k.id)
                                          return next
                                        })
                                      }
                                    >
                                      {revealed ? <EyeOff className='size-3' /> : <Eye className='size-3' />}
                                    </Button>
                                    <Button
                                      size='icon-sm'
                                      variant='ghost'
                                      className='size-6'
                                      onClick={() => copy(k.key_value, k.id, '密钥已复制')}
                                    >
                                      {copiedId === k.id ? (
                                        <Check className='size-3 text-success' />
                                      ) : (
                                        <Copy className='size-3' />
                                      )}
                                    </Button>
                                  </div>
                                </div>
                                {k.expires_at && (
                                  <div className='text-[11px] text-muted-foreground'>
                                    到期：{formatDateTime(k.expires_at)}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </SheetContent>
      </Sheet>

      <CreateApiKeyDialog
        open={createKeyOpen}
        onOpenChange={setCreateKeyOpen}
        availableDomains={accountAccessibleDomains}
        title={`为 ${account.username} 创建 API Key`}
        onSubmit={async (input) => {
          const created = await api.admin.createAccountKey(account.id, input)
          setKeys((prev) => [...prev, created])
          onUpdated({ ...account, keys_count: (account.keys_count || keys.length) + 1 })
          return created
        }}
      />
    </>
  )
}
