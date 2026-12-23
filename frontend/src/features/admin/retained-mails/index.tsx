import * as React from 'react'
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { copyToClipboard, formatBytes, formatDateTime, formatRelativeTime } from '@/lib/utils'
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
import { EmailRenderer } from '@/components/email-renderer'

export function AdminRetainedMailsPage() {
  const [items, setItems] = React.useState<RetainedMailSummary[]>([])
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const size = 20
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')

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

  usePageSync(['retained'], () => {
    loadList(page, false)
  })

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
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (m) =>
        m.recipient_address.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.subject || '').toLowerCase().includes(q)
    )
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(total / size))

  return (
    <PageShell>
      <PageHeader
        title='留存邮件'
        description='投递到不存在或已过期收件地址的邮件会自动留存，点击任意行在侧边抽屉直接预览。'
        actions={
          <Button size='sm' variant='outline' onClick={() => loadList(page, true)}>
            <RefreshCw className='size-4' />
            刷新列表
          </Button>
        }
      />

      <Card className='gap-0 py-0 overflow-hidden'>
        <div className='flex flex-wrap items-center justify-between gap-3 border-b p-4'>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder='搜索收件人、发件人或主题...'
            className='w-full sm:w-72'
          />
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <Archive className='size-3.5' />共 {total} 封留存邮件
          </div>
        </div>

        <CardContent className='p-0'>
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
                      <Button
                        size='icon-sm'
                        variant='ghost'
                        className='text-destructive hover:bg-destructive/10 hover:text-destructive'
                        onClick={(e) => {
                          e.stopPropagation()
                          setDeleteTarget(mail)
                        }}
                        title='删除留存邮件'
                      >
                        <Trash2 className='size-3.5' />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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

      {/* Slide-over Retained Mail Reader Sheet */}
      <Sheet open={Boolean(activeId)} onOpenChange={(o) => !o && setActiveId(null)}>
        <SheetContent className='w-full overflow-y-auto sm:max-w-2xl'>
          <SheetHeader className='border-b pb-4'>
            <div className='flex items-center gap-2'>
              <Badge variant='info'>已留存</Badge>
              <span className='text-xs text-muted-foreground'>
                {detail ? formatDateTime(detail.received_at) : ''}
              </span>
            </div>
            <SheetTitle className='pr-6 text-lg leading-snug'>
              {loadingDetail ? '加载中...' : detail?.subject || '(无主题)'}
            </SheetTitle>
            {detail && (
              <SheetDescription asChild>
                <div className='space-y-1 pt-1 text-xs'>
                  <div className='flex items-center gap-1.5'>
                    <span>收件人：</span>
                    <code className='font-mono text-foreground'>{detail.recipient_address}</code>
                    <button
                      type='button'
                      onClick={async () => {
                        if (await copyToClipboard(detail.recipient_address)) {
                          toast.success('已复制收件地址')
                        }
                      }}
                      className='text-muted-foreground hover:text-foreground'
                    >
                      <Copy className='size-3' />
                    </button>
                  </div>
                  <div>
                    发件人：<span className='text-foreground'>{detail.sender || '—'}</span>
                  </div>
                </div>
              </SheetDescription>
            )}
          </SheetHeader>

          <div className='p-5'>
            {loadingDetail ? (
              <div className='space-y-3'>
                <Skeleton className='h-10 w-full' />
                <Skeleton className='h-64 w-full' />
              </div>
            ) : detail ? (
              <div className='space-y-4'>
                <EmailRenderer
                  id={detail.id}
                  sender={detail.sender}
                  recipient={detail.recipient_address}
                  receivedAt={detail.received_at}
                  sizeBytes={detail.size_bytes}
                  subject={detail.subject}
                  bodyHtml={detail.body_html}
                  bodyText={detail.body_text}
                  rawMessage={detail.raw_message}
                />
                <Separator />
                <div className='flex justify-end'>
                  <Button
                    size='sm'
                    variant='destructive'
                    onClick={() => setDeleteTarget(detail)}
                  >
                    <Trash2 className='size-3.5' />
                    删除此留存邮件
                  </Button>
                </div>
              </div>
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
