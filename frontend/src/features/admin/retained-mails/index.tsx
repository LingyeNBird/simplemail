import * as React from 'react'
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { api } from '@/lib/api'
import { cn, formatBytes, formatRelativeTime } from '@/lib/utils'
import type { RetainedMailDetail, RetainedMailSummary } from '@/types/api'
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
import { usePageSync } from '@/components/layout/keep-alive-pages'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { SearchInput } from '@/components/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmailCopyMenu, EmailDetailView } from '@/components/email-detail-view'

export function AdminRetainedMailsPage() {
  const { account } = useAuth()
  const isReadOnlyKey = account?.current_key?.scope === 'read_only'
  const [items, setItems] = React.useState<RetainedMailSummary[]>([])
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const size = 20
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [starredOnly, setStarredOnly] = React.useState(false)

  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [detail, setDetail] = React.useState<RetainedMailDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = React.useState(false)

  const [deleteTarget, setDeleteTarget] = React.useState<RetainedMailSummary | null>(null)

  const loadList = React.useCallback(async (targetPage = page, force = false) => {
    setLoading(true)
    try {
      const res = await api.admin.listRetainedMails(targetPage, size, { force })
      setItems(res.data || [])
      setTotal(res.total || 0)
      setPage(res.page || targetPage)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载留存邮件失败')
    } finally {
      setLoading(false)
    }
  }, [page])

  React.useEffect(() => {
    loadList(page)
  }, [page, loadList])

  usePageSync(['retained', 'starred'], () => {
    loadList(page, false)
  })

  const handleToggleStar = async (id: string, nextStarred: boolean) => {
    setItems((prev) =>
      prev.map((m) => (m.id === id ? { ...m, is_starred: nextStarred } : m))
    )
    setDetail((prev) =>
      prev && prev.id === id ? { ...prev, is_starred: nextStarred } : prev
    )
    try {
      await api.admin.toggleRetainedMailStar(id, nextStarred)
      toast.success(nextStarred ? '已收藏留存邮件' : '已取消收藏')
    } catch (err) {
      setItems((prev) =>
        prev.map((m) => (m.id === id ? { ...m, is_starred: !nextStarred } : m))
      )
      setDetail((prev) =>
        prev && prev.id === id ? { ...prev, is_starred: !nextStarred } : prev
      )
      toast.error(err instanceof Error ? err.message : '更新收藏状态失败')
    }
  }

  const openDetail = async (id: string) => {
    setActiveId(id)
    setDetail(null)
    setLoadingDetail(true)
    try {
      const m = await api.admin.getRetainedMail(id)
      setDetail(m)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '读取留存邮件详情失败')
      setActiveId(null)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await api.admin.deleteRetainedMail(target.id)
      if (activeId === target.id) setActiveId(null)
      toast.success('留存邮件已删除')
      loadList(page)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const filtered = React.useMemo(() => {
    let list = items
    if (starredOnly) {
      list = list.filter((m) => m.is_starred)
    }
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (m) =>
        m.recipient_address.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.subject || '').toLowerCase().includes(q)
    )
  }, [items, search, starredOnly])

  const totalPages = Math.max(1, Math.ceil(total / size))

  return (
    <PageShell>
      <PageHeader
        title='留存邮件'
        description='投递到不存在或已过期收件地址的邮件会自动留存，点击任意行在侧边抽屉直接预览。'
        actions={
          <Button size='sm' variant='outline' className='w-fit' onClick={() => loadList(page, true)}>
            <RefreshCw className='size-4' />
            刷新列表
          </Button>
        }
      />

      <Card className='gap-0 py-0 overflow-hidden'>
        <div className='flex flex-col gap-2.5 border-b p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4'>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder='搜索收件人、发件人或主题...'
            className='w-full sm:w-64'
          />
          <div className='flex flex-wrap items-center justify-between gap-2 sm:flex-1 sm:justify-end'>
            <Button
              size='sm'
              variant={starredOnly ? 'secondary' : 'outline'}
              className='h-8 gap-1.5 px-2.5 text-xs whitespace-nowrap'
              onClick={() => setStarredOnly((v) => !v)}
            >
              <Star className={cn('size-3.5', starredOnly && 'fill-star text-star')} />
              仅看收藏
            </Button>
            <div className='flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground'>
              <Archive className='size-3.5' />
              共 {total} 封
            </div>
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
              <div className='py-14 text-center text-sm text-muted-foreground'>暂无留存邮件</div>
            ) : (
              filtered.map((mail) => (
                <div
                  key={mail.id}
                  className='hover:bg-muted/30 flex items-start justify-between gap-2 p-3.5 transition-colors'
                  onClick={() => openDetail(mail.id)}
                >
                  <div className='min-w-0 flex-1 space-y-1'>
                    <div className='line-clamp-1 text-sm font-medium text-foreground'>
                      {mail.subject || '(无主题)'}
                    </div>
                    <div className='truncate font-mono text-[11px] text-foreground/80'>
                      收件：{mail.recipient_address}
                    </div>
                    <div className='flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground'>
                      <span className='max-w-[180px] truncate'>{mail.sender || '—'}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(mail.received_at)}</span>
                      <span>·</span>
                      <span>{formatBytes(mail.size_bytes)}</span>
                    </div>
                  </div>
                  <div className='flex shrink-0 items-center gap-0.5'>
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      className='size-7'
                      disabled={isReadOnlyKey}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleToggleStar(mail.id, !mail.is_starred)
                      }}
                      title={mail.is_starred ? '取消收藏' : '收藏邮件'}
                    >
                      <Star
                        className={cn(
                          'size-3.5',
                          mail.is_starred ? 'fill-star text-star' : 'text-muted-foreground'
                        )}
                      />
                    </Button>
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      className='text-destructive hover:bg-destructive/10 hover:text-destructive size-7'
                      disabled={isReadOnlyKey}
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeleteTarget(mail)
                      }}
                      title='删除留存邮件'
                    >
                      <Trash2 className='size-3.5' />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className='hidden md:block'>
          <Table>
            <TableHeader>
              <TableRow className='hover:bg-transparent'>
                <TableHead className='pl-4'>目标收件地址</TableHead>
                <TableHead>发件人</TableHead>
                <TableHead>主题</TableHead>
                <TableHead className='hidden md:table-cell'>大小</TableHead>
                <TableHead className='hidden sm:table-cell'>接收时间</TableHead>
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
                  <TableCell colSpan={6} className='py-14 text-center text-sm text-muted-foreground'>
                    暂无留存邮件
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((mail) => (
                  <TableRow
                    key={mail.id}
                    className='cursor-pointer'
                    onClick={() => openDetail(mail.id)}
                  >
                    <TableCell className='pl-4 font-mono text-xs font-medium'>
                      {mail.recipient_address}
                    </TableCell>
                    <TableCell className='max-w-[200px] truncate text-xs text-muted-foreground'>
                      {mail.sender || '—'}
                    </TableCell>
                    <TableCell className='max-w-[260px] truncate text-sm font-medium'>
                      {mail.subject || '(无主题)'}
                    </TableCell>
                    <TableCell className='hidden text-xs text-muted-foreground md:table-cell'>
                      {formatBytes(mail.size_bytes)}
                    </TableCell>
                    <TableCell className='hidden text-xs text-muted-foreground sm:table-cell'>
                      {formatRelativeTime(mail.received_at)}
                    </TableCell>
                    <TableCell className='pr-4 text-right'>
                      <div className='inline-flex items-center gap-0.5'>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          disabled={isReadOnlyKey}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleToggleStar(mail.id, !mail.is_starred)
                          }}
                          title={mail.is_starred ? '取消收藏' : '收藏邮件'}
                        >
                          <Star
                            className={cn(
                              'size-3.5',
                              mail.is_starred ? 'fill-star text-star' : 'text-muted-foreground'
                            )}
                          />
                        </Button>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          className='text-destructive hover:bg-destructive/10 hover:text-destructive'
                          disabled={isReadOnlyKey}
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeleteTarget(mail)
                          }}
                          title='删除留存邮件'
                        >
                          <Trash2 className='size-3.5' />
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

        {totalPages > 1 && (
          <div className='flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground'>
            <span>
              第 {page} / {totalPages} 页
            </span>
            <div className='flex items-center gap-1.5'>
              <Button
                size='sm'
                variant='outline'
                className='h-7 px-2.5 text-xs'
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className='size-3.5' />
                上一页
              </Button>
              <Button
                size='sm'
                variant='outline'
                className='h-7 px-2.5 text-xs'
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                下一页
                <ChevronRight className='size-3.5' />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Slide-over Retained Mail Reader Sheet (reusing unified EmailDetailView + EmailCopyMenu) */}
      <Sheet open={Boolean(activeId)} onOpenChange={(o) => !o && setActiveId(null)}>
        <SheetContent className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-2xl'>
          <SheetHeader className='sr-only'>
            <SheetTitle>{loadingDetail ? '加载中...' : detail?.subject || '(无主题)'}</SheetTitle>
            <SheetDescription>留存邮件阅读器</SheetDescription>
          </SheetHeader>

          {/* Unified Reading Toolbar matching WorkspacePage */}
          <div className='flex items-center justify-between gap-2 border-b py-2.5 pr-11 pl-4'>
            <Badge variant='info'>已留存</Badge>
            {detail && (
              <div className='flex items-center gap-1.5'>
                <Button
                  size='sm'
                  variant='outline'
                  className='h-7 px-2 text-xs sm:px-2.5'
                  disabled={isReadOnlyKey}
                  onClick={() => handleToggleStar(detail.id, !detail.is_starred)}
                  aria-label={detail.is_starred ? '已收藏' : '收藏'}
                >
                  <Star
                    className={cn('size-3.5', detail.is_starred && 'fill-star text-star')}
                  />
                  <span className='hidden sm:inline'>
                    {detail.is_starred ? '已收藏' : '收藏'}
                  </span>
                </Button>
                <EmailCopyMenu
                  id={detail.id}
                  sender={detail.sender}
                  recipient={detail.recipient_address}
                  subject={detail.subject}
                  bodyText={detail.body_text}
                  rawMessage={detail.raw_message}
                />
                <Button
                  size='sm'
                  variant='outline'
                  className='text-destructive hover:bg-destructive/10 hover:text-destructive h-7 px-2 text-xs sm:px-2.5'
                  disabled={isReadOnlyKey}
                  onClick={() => setDeleteTarget(detail)}
                  aria-label='删除留存邮件'
                >
                  <Trash2 className='size-3.5' />
                  <span className='hidden sm:inline'>删除</span>
                </Button>
              </div>
            )}
          </div>

          <div className='min-h-0 flex-1 overflow-y-auto'>
            {loadingDetail ? (
              <div className='space-y-4 p-5 sm:p-6'>
                <Skeleton className='h-6 w-2/3' />
                <Skeleton className='h-14 w-full' />
                <Separator />
                <Skeleton className='h-64 w-full' />
              </div>
            ) : detail ? (
              <EmailDetailView
                id={detail.id}
                sender={detail.sender}
                recipient={detail.recipient_address}
                receivedAt={detail.received_at}
                sizeBytes={detail.size_bytes}
                isStarred={Boolean(detail.is_starred)}
                subject={detail.subject}
                bodyHtml={detail.body_html}
                bodyText={detail.body_text}
                rawMessage={detail.raw_message}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除留存邮件？</AlertDialogTitle>
            <AlertDialogDescription>
              将永久删除发往{' '}
              <span className='font-mono text-foreground'>{deleteTarget?.recipient_address}</span>{' '}
              的留存邮件。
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
