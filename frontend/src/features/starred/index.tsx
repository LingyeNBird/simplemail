import * as React from 'react'
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  RefreshCw,
  Star,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { api } from '@/lib/api'
import { cn, formatBytes, formatRelativeTime } from '@/lib/utils'
import type { StarredEmailDetail, StarredEmailSummary } from '@/types/api'
import { EmailCopyMenu, EmailDetailView } from '@/components/email-detail-view'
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

type SourceFilter = 'all' | 'mailbox' | 'retained'

export function StarredEmailsPage() {
  const { account } = useAuth()
  const isAdmin = Boolean(account?.is_admin)
  const isReadOnlyKey = account?.current_key?.scope === 'read_only'

  const [items, setItems] = React.useState<StarredEmailSummary[]>([])
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const size = 50
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [sourceFilter, setSourceFilter] = React.useState<SourceFilter>('all')

  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [detail, setDetail] = React.useState<StarredEmailDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = React.useState(false)

  const loadList = React.useCallback(
    async (targetPage = page, force = false) => {
      setLoading(true)
      try {
        const res = await api.listStarredEmails(targetPage, size, { force })
        setItems(res.data || [])
        setTotal(res.total || 0)
        setPage(res.page || targetPage)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '加载收藏邮件失败')
      } finally {
        setLoading(false)
      }
    },
    [page]
  )

  React.useEffect(() => {
    loadList(page)
  }, [page, loadList])

  usePageSync(['starred', 'mailboxes', 'retained'], () => {
    loadList(page, false)
  })

  const openDetail = async (id: string) => {
    setActiveId(id)
    setDetail(null)
    setLoadingDetail(true)
    try {
      const mail = await api.getStarredEmail(id)
      setDetail(mail)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '读取收藏邮件详情失败')
      setActiveId(null)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleUnstar = async (id: string) => {
    try {
      await api.removeStarredEmail(id)
      setItems((prev) => prev.filter((item) => item.id !== id))
      setTotal((prev) => Math.max(0, prev - 1))
      if (activeId === id) {
        setActiveId(null)
        setDetail(null)
      }
      toast.success('已取消收藏')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '取消收藏失败')
    }
  }

  const filtered = React.useMemo(() => {
    let list = items
    if (sourceFilter !== 'all') {
      list = list.filter((m) => m.source_type === sourceFilter)
    }
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (m) =>
        (m.subject || '').toLowerCase().includes(q) ||
        (m.sender || '').toLowerCase().includes(q) ||
        (m.mailbox_address || '').toLowerCase().includes(q) ||
        (m.mailbox_remark || '').toLowerCase().includes(q)
    )
  }, [items, search, sourceFilter])

  const counts = React.useMemo(() => {
    const mailbox = items.filter((m) => m.source_type === 'mailbox').length
    const retained = items.filter((m) => m.source_type === 'retained').length
    return { all: items.length, mailbox, retained }
  }, [items])

  const totalPages = Math.max(1, Math.ceil(total / size))

  return (
    <PageShell>
      <PageHeader
        title='收藏邮件'
        description='汇总查看所有已收藏的邮件与归属邮箱；即使原邮箱过期或删除，已收藏内容仍会保留。'
        actions={
          <Button size='sm' variant='outline' className='w-fit' onClick={() => loadList(page, true)}>
            <RefreshCw className='size-4' />
            刷新列表
          </Button>
        }
      />

      <Card className='gap-0 overflow-hidden py-0'>
        <div className='flex flex-col gap-2.5 border-b p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4'>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder='搜索主题、发件人或所属邮箱...'
            className='w-full sm:w-64'
          />
          <div className='flex flex-wrap items-center justify-between gap-2 sm:flex-1 sm:justify-end'>
            {isAdmin && (
              <div className='bg-muted/60 inline-flex items-center rounded-md p-0.5'>
                {(
                  [
                    { id: 'all', label: `全部 ${counts.all}` },
                    { id: 'mailbox', label: `临时邮箱 ${counts.mailbox}` },
                    { id: 'retained', label: `留存邮件 ${counts.retained}` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type='button'
                    onClick={() => setSourceFilter(tab.id)}
                    className={`rounded-sm px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      sourceFilter === tab.id
                        ? 'bg-background text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            <div className='flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground'>
              <Star className='size-3.5 fill-star text-star' />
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
              <div className='py-14 text-center text-sm text-muted-foreground'>
                {items.length === 0 ? '暂无收藏邮件，可在收件箱或留存邮件中点星标收藏' : '暂无匹配的收藏邮件'}
              </div>
            ) : (
              filtered.map((mail) => (
                <div
                  key={mail.id}
                  className='hover:bg-muted/30 flex items-start justify-between gap-2 p-3.5 transition-colors'
                  onClick={() => openDetail(mail.id)}
                >
                  <div className='min-w-0 flex-1 space-y-1.5'>
                    <div className='line-clamp-1 text-sm font-medium text-foreground'>
                      {mail.subject || '(无主题)'}
                    </div>

                    <div className='flex flex-wrap items-center gap-1.5 text-[11px]'>
                      {mail.source_type === 'retained' ? (
                        <Badge variant='info' className='gap-1 text-[10px]'>
                          <Archive className='size-2.5' />
                          留存
                        </Badge>
                      ) : (
                        <Badge variant='secondary' className='gap-1 text-[10px]'>
                          <Inbox className='size-2.5' />
                          {mail.mailbox_remark || '临时邮箱'}
                        </Badge>
                      )}
                      <span className='truncate font-mono text-foreground/80'>
                        {mail.mailbox_address || '—'}
                      </span>
                      {mail.mailbox_deleted && (
                        <Badge variant='outline' className='text-[10px] text-muted-foreground'>
                          原邮箱已删
                        </Badge>
                      )}
                    </div>

                    <div className='flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground'>
                      <span className='max-w-[180px] truncate'>{mail.sender || '—'}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(mail.received_at)}</span>
                      <span>·</span>
                      <span>{formatBytes(mail.size_bytes)}</span>
                    </div>
                  </div>

                  <Button
                    size='icon-sm'
                    variant='ghost'
                    className='size-7 shrink-0'
                    disabled={isReadOnlyKey}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleUnstar(mail.id)
                    }}
                    title='取消收藏'
                  >
                    <Star className='size-3.5 fill-star text-star' />
                  </Button>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className='hidden md:block'>
            <Table>
              <TableHeader>
                <TableRow className='hover:bg-transparent'>
                  <TableHead className='pl-4'>主题与发件人</TableHead>
                  <TableHead>所属邮箱</TableHead>
                  <TableHead>大小</TableHead>
                  <TableHead>接收时间</TableHead>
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
                    <TableCell colSpan={5} className='py-14 text-center text-sm text-muted-foreground'>
                      {items.length === 0
                        ? '暂无收藏邮件，可在收件箱或留存邮件中点星标收藏'
                        : '暂无匹配的收藏邮件'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((mail) => (
                    <TableRow
                      key={mail.id}
                      className='cursor-pointer'
                      onClick={() => openDetail(mail.id)}
                    >
                      <TableCell className='max-w-[320px] pl-4'>
                        <div className='truncate text-sm font-medium text-foreground'>
                          {mail.subject || '(无主题)'}
                        </div>
                        <div className='truncate text-xs text-muted-foreground'>
                          {mail.sender || '未知发件人'}
                        </div>
                      </TableCell>

                      <TableCell className='max-w-[280px]'>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          {mail.source_type === 'retained' ? (
                            <Badge variant='info' className='gap-1 text-[10px]'>
                              <Archive className='size-2.5' />
                              留存邮件
                            </Badge>
                          ) : mail.mailbox_remark ? (
                            <Badge variant='secondary' className='max-w-[140px] truncate text-[10px]'>
                              {mail.mailbox_remark}
                            </Badge>
                          ) : null}
                          {mail.mailbox_deleted && (
                            <Badge variant='outline' className='text-[10px] text-muted-foreground'>
                              原邮箱已删
                            </Badge>
                          )}
                        </div>
                        <div className='mt-0.5 truncate font-mono text-xs text-foreground/85'>
                          {mail.mailbox_address || '—'}
                        </div>
                      </TableCell>

                      <TableCell className='text-xs text-muted-foreground tabular-nums'>
                        {formatBytes(mail.size_bytes)}
                      </TableCell>

                      <TableCell className='text-xs text-muted-foreground'>
                        {formatRelativeTime(mail.received_at)}
                      </TableCell>

                      <TableCell className='pr-4 text-right'>
                        <Button
                          size='icon-sm'
                          variant='ghost'
                          disabled={isReadOnlyKey}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleUnstar(mail.id)
                          }}
                          title='取消收藏'
                        >
                          <Star className='size-3.5 fill-star text-star' />
                        </Button>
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

      {/* Slide-over Starred Mail Reader Sheet (reusing unified EmailDetailView + EmailCopyMenu) */}
      <Sheet open={Boolean(activeId)} onOpenChange={(o) => !o && setActiveId(null)}>
        <SheetContent className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-2xl'>
          <SheetHeader className='sr-only'>
            <SheetTitle>{loadingDetail ? '加载中...' : detail?.subject || '(无主题)'}</SheetTitle>
            <SheetDescription>收藏邮件阅读器</SheetDescription>
          </SheetHeader>

          <div className='flex items-center justify-between gap-2 border-b py-2.5 pr-11 pl-4'>
            <div className='flex min-w-0 items-center gap-1.5'>
              {detail?.source_type === 'retained' ? (
                <Badge variant='info' className='shrink-0'>
                  留存邮件
                </Badge>
              ) : (
                <Badge variant='secondary' className='max-w-[160px] truncate'>
                  {detail?.mailbox_remark || '临时邮箱'}
                </Badge>
              )}
              {detail?.mailbox_deleted && (
                <Badge variant='outline' className='shrink-0 text-[10px] text-muted-foreground'>
                  原邮箱已删
                </Badge>
              )}
            </div>
            {detail && (
              <div className='flex shrink-0 items-center gap-1.5'>
                <Button
                  size='sm'
                  variant='outline'
                  className='h-7 px-2 text-xs sm:px-2.5'
                  disabled={isReadOnlyKey}
                  onClick={() => handleUnstar(detail.id)}
                  aria-label='取消收藏'
                >
                  <Star className={cn('size-3.5 fill-star text-star')} />
                  <span className='hidden sm:inline'>已收藏</span>
                </Button>
                <EmailCopyMenu
                  id={detail.id}
                  sender={detail.sender}
                  recipient={detail.mailbox_address}
                  subject={detail.subject}
                  bodyText={detail.body_text}
                  rawMessage={detail.raw_message}
                />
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
                recipient={detail.mailbox_address}
                receivedAt={detail.received_at}
                sizeBytes={detail.size_bytes}
                isStarred={true}
                subject={detail.subject}
                bodyHtml={detail.body_html}
                bodyText={detail.body_text}
                rawMessage={detail.raw_message}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </PageShell>
  )
}
