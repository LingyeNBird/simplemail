import * as React from 'react'
import { Check, Copy, Eye, EyeOff, Globe, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { api } from '@/lib/api'
import { formatDateTime } from '@/lib/utils'
import type { APIKeyItem, Domain } from '@/types/api'
import { CreateApiKeyDialog } from '@/components/create-api-key-dialog'
import { usePageSync } from '@/components/layout/keep-alive-pages'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { SearchInput } from '@/components/search-input'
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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export function ApiKeysPage() {
  const { apiKey, account } = useAuth()
  const isReadOnlyKey = account?.current_key?.scope === 'read_only'
  const { copiedId, copy } = useCopyFeedback()

  const [keys, setKeys] = React.useState<APIKeyItem[]>([])
  const [domains, setDomains] = React.useState<Domain[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [revealedIds, setRevealedIds] = React.useState<Record<string, boolean>>({})
  const [createOpen, setCreateOpen] = React.useState(false)
  const [revokeTarget, setRevokeTarget] = React.useState<APIKeyItem | null>(null)

  const loadData = React.useCallback(async (force = false) => {
    try {
      const [keyList, domList] = await Promise.all([
        api.listKeys({ force }),
        api.listDomains({ force }),
      ])
      setKeys(keyList)
      setDomains(domList)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载密钥列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  usePageSync(['keys', 'domains'], () => {
    loadData(false)
  })

  const domainMap = React.useMemo(() => {
    const m = new Map<number, string>()
    for (const d of domains) m.set(d.id, d.domain)
    return m
  }, [domains])

  const filteredKeys = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return keys
    return keys.filter((k) => (k.name || '').toLowerCase().includes(q))
  }, [keys, search])

  const handleRevoke = async () => {
    if (!revokeTarget) return
    const target = revokeTarget
    setRevokeTarget(null)
    try {
      await api.deleteKey(target.id)
      setKeys((prev) => prev.filter((k) => k.id !== target.id))
      toast.success(`密钥「${target.name}」已吊销`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '吊销密钥失败')
    }
  }

  return (
    <PageShell>
      <PageHeader
        title='API 密钥'
        description='为脚本与设备签发独立的 API 密钥，支持只读权限、限定域名范围与有效期。'
        actions={
          <Button
            size='sm'
            disabled={isReadOnlyKey}
            onClick={() => setCreateOpen(true)}
            title={isReadOnlyKey ? '只读密钥无法签发新密钥' : undefined}
          >
            <Plus className='size-4' />
            创建新密钥
          </Button>
        }
      />

      <Card className='gap-0 overflow-hidden py-0'>
        <div className='flex flex-wrap items-center justify-between gap-3 border-b p-4'>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder='搜索密钥名称...'
            className='w-full sm:w-64'
          />
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <KeyRound className='size-3.5' />共 {keys.length} 把密钥
          </div>
        </div>

        <CardContent className='p-0'>
          {/* Mobile Card List (< md) */}
          <div className='divide-y md:hidden'>
            {loading ? (
              <div className='py-12 text-center'>
                <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
              </div>
            ) : filteredKeys.length === 0 ? (
              <div className='py-12 text-center text-sm text-muted-foreground'>
                {keys.length === 0 ? '暂无 API 密钥' : '暂无匹配的密钥'}
              </div>
            ) : (
              filteredKeys.map((k) => {
                const isCurrent = k.key_value === apiKey || k.id === account?.current_key?.id
                const revealed = Boolean(revealedIds[k.id])
                const expired = Boolean(k.expires_at && new Date(k.expires_at).getTime() <= Date.now())
                const domIds = k.allowed_domain_ids || []
                const domNames = domIds.map((id) => domainMap.get(id) || `#${id}`)

                return (
                  <div key={k.id} className='space-y-2 p-3.5'>
                    <div className='flex items-start justify-between gap-2'>
                      <div className='min-w-0 space-y-1'>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <span className='text-sm font-medium text-foreground'>
                            {k.name || 'API 密钥'}
                          </span>
                          {isCurrent && (
                            <Badge variant='info' className='text-[10px]'>
                              当前使用
                            </Badge>
                          )}
                          <Badge
                            variant={k.scope === 'read_only' ? 'warning' : 'secondary'}
                            className='text-[10px]'
                          >
                            {k.scope === 'read_only' ? '仅只读' : '读写'}
                          </Badge>
                        </div>
                        <div className='flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground'>
                          {domIds.length > 0 ? (
                            <Badge variant='outline' className='gap-1 text-[10px]'>
                              <Globe className='size-2.5' />
                              限 {domIds.length === 1 ? domNames[0] : `${domIds.length} 个域名`}
                            </Badge>
                          ) : (
                            <span>全部可用域名</span>
                          )}
                          <span>·</span>
                          {k.expires_at ? (
                            <span className={expired ? 'text-destructive' : undefined}>
                              {expired ? '已过期' : `至 ${formatDateTime(k.expires_at)}`}
                            </span>
                          ) : (
                            <span>永不过期</span>
                          )}
                        </div>
                      </div>

                      <div className='flex shrink-0 items-center gap-0.5'>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          className='size-7'
                          onClick={() =>
                            setRevealedIds((prev) => ({ ...prev, [k.id]: !prev[k.id] }))
                          }
                        >
                          {revealed ? <EyeOff className='size-3.5' /> : <Eye className='size-3.5' />}
                        </Button>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          className='size-7'
                          onClick={() => copy(k.key_value, `key-${k.id}`, 'API Key 已复制')}
                        >
                          {copiedId === `key-${k.id}` ? (
                            <Check className='size-3.5 text-success' />
                          ) : (
                            <Copy className='size-3.5' />
                          )}
                        </Button>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          className='text-muted-foreground hover:text-destructive size-7'
                          disabled={isReadOnlyKey || isCurrent || keys.length <= 1}
                          onClick={() => setRevokeTarget(k)}
                        >
                          <Trash2 className='size-3.5' />
                        </Button>
                      </div>
                    </div>

                    <code className='bg-muted/40 block break-all rounded border px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground'>
                      {revealed ? k.key_value : `${k.key_value.slice(0, 12)}${'•'.repeat(12)}`}
                    </code>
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
                <TableHead className='pl-4'>名称</TableHead>
                <TableHead>权限与域名范围</TableHead>
                <TableHead>密钥</TableHead>
                <TableHead className='hidden md:table-cell'>有效期</TableHead>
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
              ) : filteredKeys.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className='py-12 text-center text-sm text-muted-foreground'>
                    {keys.length === 0 ? '暂无 API 密钥' : '暂无匹配的密钥'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredKeys.map((k) => {
                  const isCurrent = k.key_value === apiKey || k.id === account?.current_key?.id
                  const revealed = Boolean(revealedIds[k.id])
                  const expired = Boolean(k.expires_at && new Date(k.expires_at).getTime() <= Date.now())
                  const domIds = k.allowed_domain_ids || []
                  const domNames = domIds.map((id) => domainMap.get(id) || `#${id}`)

                  return (
                    <TableRow key={k.id}>
                      <TableCell className='pl-4'>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <span className='font-medium text-foreground'>{k.name || 'API 密钥'}</span>
                          {isCurrent && (
                            <Badge variant='info' className='text-[10px]'>
                              当前使用
                            </Badge>
                          )}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <Badge
                            variant={k.scope === 'read_only' ? 'warning' : 'secondary'}
                            className='text-[10px]'
                          >
                            {k.scope === 'read_only' ? '仅只读' : '读写'}
                          </Badge>
                          {domIds.length > 0 ? (
                            <Badge
                              variant='outline'
                              className='gap-1 text-[10px]'
                              title={domNames.join(', ')}
                            >
                              <Globe className='size-2.5' />
                              限 {domIds.length === 1 ? domNames[0] : `${domIds.length} 个域名`}
                            </Badge>
                          ) : (
                            <span className='text-xs text-muted-foreground'>全部可用域名</span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell>
                        <code className='font-mono text-xs text-muted-foreground'>
                          {revealed ? k.key_value : `${k.key_value.slice(0, 12)}${'•'.repeat(12)}`}
                        </code>
                      </TableCell>

                      <TableCell className='hidden text-xs md:table-cell'>
                        {k.expires_at ? (
                          <Badge variant={expired ? 'destructive' : 'outline'} className='text-[10px]'>
                            {expired ? '已过期' : `至 ${formatDateTime(k.expires_at)}`}
                          </Badge>
                        ) : (
                          <span className='text-muted-foreground'>永不过期</span>
                        )}
                      </TableCell>

                      <TableCell className='pr-4 text-right'>
                        <div className='inline-flex items-center gap-1'>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            className='size-7'
                            title={revealed ? '隐藏密钥' : '显示密钥'}
                            onClick={() =>
                              setRevealedIds((prev) => ({ ...prev, [k.id]: !prev[k.id] }))
                            }
                          >
                            {revealed ? <EyeOff className='size-3.5' /> : <Eye className='size-3.5' />}
                          </Button>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            className='size-7'
                            title='复制密钥'
                            onClick={() => copy(k.key_value, `key-${k.id}`, 'API Key 已复制')}
                          >
                            {copiedId === `key-${k.id}` ? (
                              <Check className='size-3.5 text-success' />
                            ) : (
                              <Copy className='size-3.5' />
                            )}
                          </Button>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            className='text-muted-foreground hover:text-destructive size-7'
                            disabled={isReadOnlyKey || isCurrent || keys.length <= 1}
                            title={
                              isReadOnlyKey
                                ? '只读密钥无法吊销密钥'
                                : isCurrent
                                  ? '无法吊销当前正在登录使用的密钥'
                                  : keys.length <= 1
                                    ? '至少保留 1 把密钥'
                                    : '吊销此密钥'
                            }
                            onClick={() => setRevokeTarget(k)}
                          >
                            <Trash2 className='size-3.5' />
                          </Button>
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

      <CreateApiKeyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        availableDomains={domains}
        onSubmit={async (input) => {
          const created = await api.createKey(input)
          setKeys((prev) => [...prev, created])
          return created
        }}
      />

      <AlertDialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>吊销密钥「{revokeTarget?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              吊销后使用该密钥的所有脚本和客户端将立即失效，此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className='bg-destructive text-destructive-foreground hover:bg-destructive/90'
              onClick={handleRevoke}
            >
              确认吊销
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
