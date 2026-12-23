import * as React from 'react'
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Settings2,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { api } from '@/lib/api'
import { formatDateTime } from '@/lib/utils'
import type { Account, Domain, DomainGroup } from '@/types/api'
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
import { usePageSync } from '@/components/layout/keep-alive-pages'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { SearchInput } from '@/components/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AccountDetailSheet } from '@/features/admin/accounts/components/account-detail-sheet'

export function AdminAccountsPage() {
  const { account: currentActor } = useAuth()
  const { copiedId, copy } = useCopyFeedback()

  const [accounts, setAccounts] = React.useState<Account[]>([])
  const [domains, setDomains] = React.useState<Domain[]>([])
  const [groups, setGroups] = React.useState<DomainGroup[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')

  const [editingAccount, setEditingAccount] = React.useState<Account | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<Account | null>(null)

  // Create account dialog state (plain defaults, no presets)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [newUsername, setNewUsername] = React.useState('')
  const [newRemark, setNewRemark] = React.useState('')
  const [newIsAdmin, setNewIsAdmin] = React.useState(false)
  const [newGroupIds, setNewGroupIds] = React.useState<number[]>([])
  const [newMaxActive, setNewMaxActive] = React.useState('')
  const [newMaxPinned, setNewMaxPinned] = React.useState('')
  const [newCanSubmit, setNewCanSubmit] = React.useState(true)
  const [creating, setCreating] = React.useState(false)
  const [createdAccount, setCreatedAccount] = React.useState<{
    username: string
    api_key: string
  } | null>(null)

  const loadData = React.useCallback(async (force = false) => {
    try {
      const [accts, doms, grps] = await Promise.all([
        api.admin.listAccounts(1, 100, { force }),
        api.listDomains({ force }),
        api.admin.listDomainGroups({ force }),
      ])
      setAccounts(accts)
      setDomains(doms)
      setGroups(grps)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载账户列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  usePageSync(['accounts', 'domains', 'domainGroups', 'keys'], () => {
    loadData(false)
  })

  const groupNameMap = React.useMemo(
    () => new Map(groups.map((g) => [g.id, g.name])),
    [groups]
  )

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return accounts
    return accounts.filter(
      (a) =>
        a.username.toLowerCase().includes(q) ||
        (a.remark || '').toLowerCase().includes(q)
    )
  }, [accounts, search])

  const openCreateDialog = () => {
    const defGroup = groups.find((g) => g.is_default)
    setNewUsername('')
    setNewRemark('')
    setNewIsAdmin(false)
    setNewGroupIds(defGroup ? [defGroup.id] : [])
    setNewMaxActive('')
    setNewMaxPinned('')
    setNewCanSubmit(true)
    setCreatedAccount(null)
    setCreateOpen(true)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newUsername.trim()) return
    const parsedActive = newMaxActive.trim() === '' ? null : Number(newMaxActive.trim())
    const parsedPinned = newMaxPinned.trim() === '' ? null : Number(newMaxPinned.trim())
    if (parsedActive !== null && (!Number.isInteger(parsedActive) || parsedActive < 0)) {
      toast.warning('活跃邮箱上限须为 >= 0 的整数')
      return
    }
    if (parsedPinned !== null && (!Number.isInteger(parsedPinned) || parsedPinned < 0)) {
      toast.warning('永久固定上限须为 >= 0 的整数')
      return
    }

    setCreating(true)
    try {
      const res = await api.admin.createAccount({
        username: newUsername.trim(),
        remark: newRemark.trim(),
        is_admin: newIsAdmin,
        group_ids: newIsAdmin ? [] : newGroupIds,
        max_active_mailboxes: parsedActive,
        max_pinned_mailboxes: parsedPinned,
        can_submit_domain: newCanSubmit,
      })
      setCreatedAccount({ username: res.username, api_key: res.api_key })
      toast.success(`账户 ${res.username} 已创建`)
      loadData(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建账户失败')
    } finally {
      setCreating(false)
    }
  }

  const handleToggleActive = async (acct: Account, nextActive: boolean) => {
    try {
      const updated = await api.admin.updateAccount(acct.id, { is_active: nextActive })
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      toast.success(nextActive ? `已解冻账户 ${acct.username}` : `已冻结账户 ${acct.username}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新状态失败')
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await api.admin.deleteAccount(target.id)
      setAccounts((prev) => prev.filter((a) => a.id !== target.id))
      if (editingAccount?.id === target.id) setEditingAccount(null)
      toast.success(`已删除账户 ${target.username}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除账户失败')
    }
  }

  const formatDomainSummary = (acct: Account) => {
    if (acct.is_admin) return { label: '全部域名', tone: 'secondary' as const }
    const gids = acct.group_ids || []
    const dids = acct.domain_ids || []
    if (gids.length === 0 && dids.length === 0) {
      return { label: '未分配域名', tone: 'outline' as const }
    }
    if (gids.length === 1 && dids.length === 0) {
      return { label: groupNameMap.get(gids[0]) || '1 个分组', tone: 'info' as const }
    }
    const parts: string[] = []
    if (gids.length > 0) parts.push(`${gids.length} 组`)
    if (dids.length > 0) parts.push(`${dids.length} 域`)
    return { label: parts.join(' + '), tone: 'info' as const }
  }

  return (
    <PageShell>
      <PageHeader
        title='账户管理'
        description='管理多账户角色、冻结/有效期、域名分组授权、配额上限与多把 API Key。'
        actions={
          <Button size='sm' onClick={openCreateDialog}>
            <UserPlus className='size-4' />
            创建账户
          </Button>
        }
      />

      <Card className='gap-0 py-0 overflow-hidden'>
        <div className='flex flex-wrap items-center justify-between gap-3 border-b p-4'>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder='搜索用户名或备注...'
            className='w-full sm:w-64'
          />
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <Users className='size-3.5' />共 {accounts.length} 个账户
          </div>
        </div>

        <CardContent className='p-0'>
          {/* Mobile Card List (< md) */}
          <div className='divide-y md:hidden'>
            {loading ? (
              <div className='py-12 text-center'>
                <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
              </div>
            ) : filtered.length === 0 ? (
              <div className='py-12 text-center text-sm text-muted-foreground'>暂无匹配账户</div>
            ) : (
              filtered.map((acct) => {
                const isSelf = currentActor?.id === acct.id
                const isExpired = Boolean(
                  acct.expires_at && new Date(acct.expires_at).getTime() < Date.now()
                )
                const domSummary = formatDomainSummary(acct)
                const activeCap =
                  acct.max_active_mailboxes !== null && acct.max_active_mailboxes !== undefined
                    ? acct.max_active_mailboxes === 0
                      ? '禁建'
                      : `${acct.active_mailboxes_count ?? 0}/${acct.max_active_mailboxes}`
                    : `${acct.active_mailboxes_count ?? 0}/∞`
                const pinCap =
                  acct.max_pinned_mailboxes !== null && acct.max_pinned_mailboxes !== undefined
                    ? acct.max_pinned_mailboxes === 0
                      ? '禁固'
                      : `${acct.pinned_mailboxes_count ?? 0}/${acct.max_pinned_mailboxes}`
                    : `${acct.pinned_mailboxes_count ?? 0}/∞`

                return (
                  <div
                    key={acct.id}
                    className='hover:bg-muted/30 flex flex-col gap-2.5 p-3.5 transition-colors'
                    onClick={() => setEditingAccount(acct)}
                  >
                    <div className='flex items-start justify-between gap-2'>
                      <div className='flex min-w-0 items-center gap-2.5'>
                        <Avatar className='size-8 shrink-0 border'>
                          <AvatarFallback className='bg-primary/10 text-primary text-xs font-semibold'>
                            {acct.username.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className='min-w-0'>
                          <div className='flex flex-wrap items-center gap-1.5 font-medium'>
                            <span className='truncate text-sm'>{acct.username}</span>
                            {isSelf && (
                              <Badge variant='outline' className='text-[10px]'>
                                当前
                              </Badge>
                            )}
                            {acct.is_admin ? (
                              <Badge variant='warning' className='text-[10px]'>
                                管理员
                              </Badge>
                            ) : (
                              <Badge variant='secondary' className='text-[10px]'>
                                普通用户
                              </Badge>
                            )}
                          </div>
                          <div className='truncate text-xs text-muted-foreground'>
                            {acct.remark || `创建于 ${formatDateTime(acct.created_at)}`}
                          </div>
                        </div>
                      </div>

                      <div
                        className='flex shrink-0 items-center gap-1.5'
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Switch
                          checked={acct.is_active !== false}
                          disabled={isSelf}
                          onCheckedChange={(checked) => handleToggleActive(acct, checked)}
                          aria-label={`切换 ${acct.username} 启用状态`}
                        />
                        {!isSelf && (
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            className='text-destructive hover:bg-destructive/10 hover:text-destructive size-7'
                            onClick={() => setDeleteTarget(acct)}
                            title='删除账户'
                          >
                            <Trash2 className='size-3.5' />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
                      <div className='flex flex-wrap items-center gap-1.5'>
                        <Badge variant={domSummary.tone} className='text-[10px]'>
                          {domSummary.label}
                        </Badge>
                        {isExpired ? (
                          <Badge variant='destructive' className='text-[10px]'>
                            已过期
                          </Badge>
                        ) : acct.is_active === false ? (
                          <Badge variant='destructive' className='text-[10px]'>
                            已冻结
                          </Badge>
                        ) : null}
                      </div>
                      <div className='flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums'>
                        <span>邮箱 {activeCap}</span>
                        <span className='opacity-40'>·</span>
                        <span>固定 {pinCap}</span>
                        <span className='opacity-40'>·</span>
                        <span className='inline-flex items-center gap-0.5'>
                          <KeyRound className='size-3' />
                          {acct.keys_count ?? 1}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className='hidden md:block'>
          <Table>
            <TableHeader>
              <TableRow className='hover:bg-transparent'>
                <TableHead className='pl-4'>用户</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>域名空间</TableHead>
                <TableHead className='hidden md:table-cell'>配额与密钥</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className='pr-4 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className='py-12 text-center'>
                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className='py-12 text-center text-sm text-muted-foreground'>
                    暂无匹配账户
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((acct) => {
                  const isSelf = currentActor?.id === acct.id
                  const isExpired = Boolean(
                    acct.expires_at && new Date(acct.expires_at).getTime() < Date.now()
                  )
                  const domSummary = formatDomainSummary(acct)
                  const activeCap =
                    acct.max_active_mailboxes !== null && acct.max_active_mailboxes !== undefined
                      ? acct.max_active_mailboxes === 0
                        ? '禁建'
                        : `${acct.active_mailboxes_count ?? 0}/${acct.max_active_mailboxes}`
                      : `${acct.active_mailboxes_count ?? 0}/∞`
                  const pinCap =
                    acct.max_pinned_mailboxes !== null && acct.max_pinned_mailboxes !== undefined
                      ? acct.max_pinned_mailboxes === 0
                        ? '禁固'
                        : `${acct.pinned_mailboxes_count ?? 0}/${acct.max_pinned_mailboxes}`
                      : `${acct.pinned_mailboxes_count ?? 0}/∞`

                  return (
                    <TableRow
                      key={acct.id}
                      className='cursor-pointer'
                      onClick={() => setEditingAccount(acct)}
                    >
                      <TableCell className='pl-4'>
                        <div className='flex items-center gap-2.5'>
                          <Avatar className='size-8 border'>
                            <AvatarFallback className='bg-primary/10 text-primary text-xs font-semibold'>
                              {acct.username.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className='min-w-0'>
                            <div className='flex items-center gap-1.5 font-medium'>
                              <span className='truncate'>{acct.username}</span>
                              {isSelf && (
                                <Badge variant='outline' className='text-[10px]'>
                                  当前
                                </Badge>
                              )}
                            </div>
                            <div className='truncate text-xs text-muted-foreground'>
                              {acct.remark || `创建于 ${formatDateTime(acct.created_at)}`}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {acct.is_admin ? (
                          <Badge variant='warning'>
                            <Shield className='size-3' />
                            管理员
                          </Badge>
                        ) : (
                          <Badge variant='secondary'>普通用户</Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        <Badge variant={domSummary.tone}>{domSummary.label}</Badge>
                      </TableCell>

                      <TableCell className='hidden md:table-cell'>
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums'>
                          <span>邮箱 {activeCap}</span>
                          <span className='opacity-40'>·</span>
                          <span>固定 {pinCap}</span>
                          <span className='opacity-40'>·</span>
                          <span className='inline-flex items-center gap-1'>
                            <KeyRound className='size-3' />
                            {acct.keys_count ?? 1}
                          </span>
                        </div>
                      </TableCell>

                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className='flex items-center gap-2'>
                          <Switch
                            checked={acct.is_active !== false}
                            disabled={isSelf}
                            onCheckedChange={(checked) => handleToggleActive(acct, checked)}
                            aria-label={`切换 ${acct.username} 启用状态`}
                          />
                          {isExpired ? (
                            <Badge variant='destructive' className='text-[10px]'>
                              已过期
                            </Badge>
                          ) : acct.is_active === false ? (
                            <span className='text-xs text-destructive'>已冻结</span>
                          ) : (
                            <span className='text-xs text-muted-foreground'>正常</span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className='pr-4 text-right' onClick={(e) => e.stopPropagation()}>
                        <div className='inline-flex items-center gap-1'>
                          <Button
                            size='sm'
                            variant='ghost'
                            className='h-8 px-2.5 text-xs'
                            onClick={() => setEditingAccount(acct)}
                          >
                            <Settings2 className='size-3.5' />
                            配置
                          </Button>
                          {!isSelf && (
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              className='text-destructive hover:bg-destructive/10 hover:text-destructive size-8'
                              onClick={() => setDeleteTarget(acct)}
                              title='删除账户'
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
      </Card>

      {/* Account Detail Drawer */}
      <AccountDetailSheet
        account={editingAccount}
        domains={domains}
        groups={groups}
        onOpenChange={(open) => !open && setEditingAccount(null)}
        onUpdated={(updated) => {
          setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
          setEditingAccount(updated)
        }}
      />

      {/* Create Account Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>创建新账户</DialogTitle>
            <DialogDescription>创建后系统将自动签发主 API Key，后续可在抽屉中增配多把密钥。</DialogDescription>
          </DialogHeader>

          {createdAccount ? (
            <div className='space-y-4'>
              <div className='bg-success/10 border-success/25 space-y-2 rounded-lg border p-4'>
                <div className='text-sm font-medium text-success'>
                  账户 {createdAccount.username} 创建成功
                </div>
                <div className='bg-background flex items-center justify-between gap-2 rounded border px-3 py-2'>
                  <code className='truncate font-mono text-xs'>{createdAccount.api_key}</code>
                  <Button
                    size='icon-sm'
                    variant='ghost'
                    onClick={() => copy(createdAccount.api_key, 'new-acct', 'API Key 已复制')}
                  >
                    {copiedId === 'new-acct' ? (
                      <Check className='size-3.5 text-success' />
                    ) : (
                      <Copy className='size-3.5' />
                    )}
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => setCreateOpen(false)}>完成</Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleCreate} className='space-y-4'>
              <div className='grid grid-cols-2 gap-3'>
                <div className='space-y-1.5'>
                  <Label htmlFor='new-username' className='text-xs'>
                    用户名
                  </Label>
                  <Input
                    id='new-username'
                    placeholder='2–64 位字符'
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='new-remark' className='text-xs'>
                    备注（可选）
                  </Label>
                  <Input
                    id='new-remark'
                    placeholder='用途或归属人'
                    value={newRemark}
                    onChange={(e) => setNewRemark(e.target.value)}
                  />
                </div>
              </div>

              <div className='flex items-center justify-between rounded-lg border px-3 py-2.5'>
                <span className='text-xs font-medium'>设为管理员</span>
                <Switch checked={newIsAdmin} onCheckedChange={setNewIsAdmin} />
              </div>

              {!newIsAdmin && (
                <>
                  <div className='space-y-1.5'>
                    <Label className='text-xs'>可用域名分组</Label>
                    <div className='flex flex-wrap gap-2'>
                      {groups.map((g) => (
                        <label
                          key={g.id}
                          className='hover:bg-muted/40 flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs'
                        >
                          <Checkbox
                            checked={newGroupIds.includes(g.id)}
                            onCheckedChange={(checked) =>
                              setNewGroupIds((prev) =>
                                checked
                                  ? Array.from(new Set([...prev, g.id]))
                                  : prev.filter((id) => id !== g.id)
                              )
                            }
                          />
                          <span>{g.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className='grid grid-cols-2 gap-3'>
                    <div className='space-y-1.5'>
                      <Label htmlFor='new-max-active' className='text-xs'>
                        活跃邮箱上限
                      </Label>
                      <Input
                        id='new-max-active'
                        type='number'
                        min={0}
                        placeholder='留空不限，0=禁建'
                        value={newMaxActive}
                        onChange={(e) => setNewMaxActive(e.target.value)}
                        className='h-8 text-xs'
                      />
                    </div>
                    <div className='space-y-1.5'>
                      <Label htmlFor='new-max-pinned' className='text-xs'>
                        永久固定上限
                      </Label>
                      <Input
                        id='new-max-pinned'
                        type='number'
                        min={0}
                        placeholder='留空不限，0=禁固'
                        value={newMaxPinned}
                        onChange={(e) => setNewMaxPinned(e.target.value)}
                        className='h-8 text-xs'
                      />
                    </div>
                  </div>

                  <div className='flex items-center justify-between rounded-lg border px-3 py-2.5'>
                    <span className='text-xs font-medium'>允许自行提交域名</span>
                    <Switch checked={newCanSubmit} onCheckedChange={setNewCanSubmit} />
                  </div>
                </>
              )}

              <DialogFooter>
                <Button type='button' variant='outline' onClick={() => setCreateOpen(false)}>
                  取消
                </Button>
                <Button type='submit' disabled={creating || newUsername.trim().length < 2}>
                  {creating && <Loader2 className='size-4 animate-spin' />}
                  确认创建
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除账户 {deleteTarget?.username}？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后该账户名下的所有 API Key 将立即失效，其创建的临时邮箱数据也会一并清理。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className='bg-destructive text-destructive-foreground hover:bg-destructive/90'
              onClick={handleDelete}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
