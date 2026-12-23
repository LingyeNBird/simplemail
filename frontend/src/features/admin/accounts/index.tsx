import * as React from 'react'
import { Check, Copy, Eye, EyeOff, Loader2, Shield, Trash2, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { api } from '@/lib/api'
import { formatDateTime } from '@/lib/utils'
import type { Account } from '@/types/api'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export function AdminAccountsPage() {
  const [accounts, setAccounts] = React.useState<Account[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [revealedIds, setRevealedIds] = React.useState<Set<string>>(new Set())
  const { copiedId, copy } = useCopyFeedback()

  const [createOpen, setCreateOpen] = React.useState(false)
  const [newUsername, setNewUsername] = React.useState('')
  const [creating, setCreating] = React.useState(false)
  const [createdAccount, setCreatedAccount] = React.useState<{
    username: string
    api_key: string
  } | null>(null)

  const [deleteTarget, setDeleteTarget] = React.useState<Account | null>(null)

  const loadAccounts = React.useCallback(async (force = false) => {
    try {
      const list = await api.admin.listAccounts(1, 100, { force })
      setAccounts(list)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载账户列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadAccounts()
  }, [loadAccounts])

  usePageSync(['accounts'], () => {
    loadAccounts(false)
  })

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return accounts
    return accounts.filter((a) => a.username.toLowerCase().includes(q))
  }, [accounts, search])

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleCopy = async (text: string, id: string) => {
    await copy(text, id, 'API Key 已复制')
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newUsername.trim()) return
    setCreating(true)
    try {
      const res = await api.admin.createAccount({ username: newUsername.trim() })
      setCreatedAccount({ username: res.username, api_key: res.api_key })
      toast.success(`账户 ${res.username} 已创建`)
      loadAccounts()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建账户失败')
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await api.admin.deleteAccount(target.id)
      setAccounts((prev) => prev.filter((a) => a.id !== target.id))
      toast.success(`已删除账户 ${target.username}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除账户失败')
    }
  }

  return (
    <PageShell size='narrow'>
      <PageHeader
        title='账户管理'
        description='创建团队成员或自动化脚本专用账户，集中管理 API Key。'
        actions={
          <Button
            size='sm'
            onClick={() => {
              setNewUsername('')
              setCreatedAccount(null)
              setCreateOpen(true)
            }}
          >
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
            placeholder='搜索用户名...'
            className='w-full sm:w-64'
          />
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <Users className='size-3.5' />共 {accounts.length} 个账户
          </div>
        </div>

        <CardContent className='p-0'>
          <Table>
            <TableHeader>
              <TableRow className='hover:bg-transparent'>
                <TableHead className='pl-4'>用户</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>API Key</TableHead>
                <TableHead className='hidden sm:table-cell'>创建时间</TableHead>
                <TableHead className='pr-4 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className='py-12 text-center'>
                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className='py-12 text-center text-sm text-muted-foreground'>
                    暂无匹配账户
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((acct) => {
                  const key = acct.api_key || ''
                  const revealed = revealedIds.has(acct.id)
                  return (
                    <TableRow key={acct.id}>
                      <TableCell className='pl-4'>
                        <div className='flex items-center gap-2.5'>
                          <Avatar className='size-8 border'>
                            <AvatarFallback className='bg-primary/10 text-primary text-xs font-semibold'>
                              {acct.username.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className='font-medium'>{acct.username}</span>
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
                        {key ? (
                          <div className='inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1'>
                            <code className='font-mono text-xs'>
                              {revealed ? key : `${key.slice(0, 10)}••••••••`}
                            </code>
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              className='size-6'
                              onClick={() => toggleReveal(acct.id)}
                              title={revealed ? '隐藏' : '显示'}
                            >
                              {revealed ? <EyeOff className='size-3' /> : <Eye className='size-3' />}
                            </Button>
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              className='size-6'
                              onClick={() => handleCopy(key, acct.id)}
                              title='复制密钥'
                            >
                              {copiedId === acct.id ? (
                                <Check className='size-3 text-success' />
                              ) : (
                                <Copy className='size-3' />
                              )}
                            </Button>
                          </div>
                        ) : (
                          <span className='text-xs text-muted-foreground'>—</span>
                        )}
                      </TableCell>
                      <TableCell className='hidden text-xs text-muted-foreground sm:table-cell'>
                        {formatDateTime(acct.created_at)}
                      </TableCell>
                      <TableCell className='pr-4 text-right'>
                        {!acct.is_admin ? (
                          <Button
                            size='sm'
                            variant='ghost'
                            className='text-destructive hover:bg-destructive/10 hover:text-destructive h-8 px-2.5 text-xs'
                            onClick={() => setDeleteTarget(acct)}
                          >
                            <Trash2 className='size-3.5' />
                            删除
                          </Button>
                        ) : (
                          <span className='text-xs text-muted-foreground'>系统保护</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Account Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>创建新账户</DialogTitle>
            <DialogDescription>创建后系统将自动签发唯一的 API Key。</DialogDescription>
          </DialogHeader>

          {createdAccount ? (
            <div className='space-y-4'>
              <div className='bg-success/10 border-success/25 rounded-lg border p-4 space-y-2'>
                <div className='text-sm font-medium text-success'>
                  账户 {createdAccount.username} 创建成功
                </div>
                <div className='bg-background flex items-center justify-between gap-2 rounded border px-3 py-2'>
                  <code className='truncate font-mono text-xs'>{createdAccount.api_key}</code>
                  <Button
                    size='icon-sm'
                    variant='ghost'
                    onClick={() => handleCopy(createdAccount.api_key, 'new-acct')}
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
              <div className='space-y-2'>
                <Label htmlFor='new-username'>用户名</Label>
                <Input
                  id='new-username'
                  placeholder='例如 qa_automation（2–64 位）'
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  autoFocus
                />
              </div>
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
              删除后该账户的 API Key 将立即失效，其名下的临时邮箱数据也会一并清理。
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
