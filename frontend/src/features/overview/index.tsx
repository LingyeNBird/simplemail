import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  ArrowRight,
  BookOpen,
  Clock,
  Globe,
  Inbox,
  KeyRound,
  Mail,
  Pin,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { usePrivacy } from '@/context/privacy-context'
import { api } from '@/lib/api'
import { cn, getRemainingInfo } from '@/lib/utils'
import type { Domain, Mailbox, Stats } from '@/types/api'
import { usePageSync } from '@/components/layout/keep-alive-pages'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { StatCard, StatCardSkeleton, type StatCardProps } from '@/components/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export function OverviewPage() {
  const { account } = useAuth()
  const { privacy } = usePrivacy()
  const navigate = useNavigate()
  const isAdmin = Boolean(account?.is_admin)

  const [mailboxes, setMailboxes] = React.useState<Mailbox[]>([])
  const [domains, setDomains] = React.useState<Domain[]>([])
  const [stats, setStats] = React.useState<Stats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)

  const loadOverview = React.useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    try {
      const [mbs, doms, st] = await Promise.all([
        api.listMailboxes(1, 100, { force: isRefresh }),
        api.listDomains({ force: isRefresh }),
        api.stats({ force: isRefresh }).catch(() => null),
      ])
      setMailboxes(mbs)
      setDomains(doms)
      setStats(st)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载概览数据失败')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  React.useEffect(() => {
    loadOverview(false)
  }, [loadOverview])

  usePageSync(['domains', 'mailboxes', 'stats', 'accounts'], () => {
    loadOverview(false)
  })

  const mailboxBreakdown = React.useMemo(() => {
    let pinned = 0
    let active = 0
    let expired = 0
    for (const mb of mailboxes) {
      if (mb.is_pinned) {
        pinned += 1
      } else if (getRemainingInfo(mb.expires_at).expired) {
        expired += 1
      } else {
        active += 1
      }
    }
    return { total: mailboxes.length, pinned, active, expired }
  }, [mailboxes])

  const domainBreakdown = React.useMemo(() => {
    let active = 0
    let pending = 0
    let disabled = 0
    const hostnames = new Set<string>()
    for (const d of domains) {
      if (d.hostname?.trim()) hostnames.add(d.hostname.trim().toLowerCase())
      if (d.status === 'pending') pending += 1
      else if (d.is_active) active += 1
      else disabled += 1
    }
    return {
      total: domains.length,
      active,
      pending,
      disabled,
      hostnameCount: hostnames.size,
    }
  }, [domains])

  const enabledPrivacyCount =
    Number(privacy.blockRemoteImages) +
    Number(privacy.stripTrackingParams) +
    Number(privacy.strictSandbox)

  const pendingCount = stats?.pending_domains ?? domainBreakdown.pending

  const kpiItems: Array<StatCardProps & { key: string }> = [
    {
      key: 'my-mailboxes',
      label: '我的临时邮箱',
      value: mailboxBreakdown.total.toLocaleString(),
      icon: Inbox,
      tone: 'primary',
      onClick: () => navigate('/'),
    },
    {
      key: 'domains',
      label: '可用域名池',
      value: (
        <span className='inline-flex items-baseline gap-1 leading-none'>
          <span>{domainBreakdown.active}</span>
          <span className='text-base leading-none font-normal text-muted-foreground'>
            / {domainBreakdown.total}
          </span>
        </span>
      ),
      icon: Globe,
      tone: 'info',
      onClick: () => navigate('/domains'),
    },
    {
      key: 'total-emails',
      label: '平台累计收件',
      value: stats?.total_emails !== undefined ? stats.total_emails.toLocaleString() : '—',
      icon: Mail,
      tone: 'success',
    },
    {
      key: 'active-mailboxes',
      label: '全站活跃邮箱',
      value: stats?.active_mailboxes !== undefined ? stats.active_mailboxes.toLocaleString() : '—',
      icon: Zap,
      tone: 'neutral',
    },
    ...(isAdmin
      ? ([
          {
            key: 'accounts',
            label: '账户总数',
            value: stats?.total_accounts !== undefined ? stats.total_accounts.toLocaleString() : '—',
            icon: Users,
            tone: 'neutral',
            onClick: () => navigate('/admin/accounts'),
          },
          {
            key: 'pending-domains',
            label: '待验证域名',
            value: pendingCount.toLocaleString(),
            icon: RefreshCw,
            tone: pendingCount > 0 ? 'warning' : 'success',
            onClick: () => navigate('/domains'),
          },
        ] satisfies Array<StatCardProps & { key: string }>)
      : []),
  ]

  const mbTotalSafe = Math.max(mailboxBreakdown.total, 1)
  const domTotalSafe = Math.max(domainBreakdown.total, 1)
  const activeUsed = mailboxBreakdown.pinned + mailboxBreakdown.active
  const activeCap = !isAdmin && account?.max_active_mailboxes != null ? account.max_active_mailboxes : null
  const pinnedCap = !isAdmin && account?.max_pinned_mailboxes != null ? account.max_pinned_mailboxes : null

  const mailboxSegments = [
    {
      key: 'pinned',
      count: mailboxBreakdown.pinned,
      className: 'bg-primary/85',
      title: `永久固定 ${mailboxBreakdown.pinned}`,
    },
    {
      key: 'active',
      count: mailboxBreakdown.active,
      className: 'bg-success/80',
      title: `倒计时活跃 ${mailboxBreakdown.active}`,
    },
    {
      key: 'expired',
      count: mailboxBreakdown.expired,
      className: 'bg-destructive/75',
      title: `已过期 ${mailboxBreakdown.expired}`,
    },
  ].filter((s) => s.count > 0)

  const domainSegments = [
    {
      key: 'active',
      count: domainBreakdown.active,
      className: 'bg-success/80',
      title: `已激活 ${domainBreakdown.active}`,
    },
    {
      key: 'pending',
      count: domainBreakdown.pending,
      className: 'bg-warning/85',
      title: `待验证 ${domainBreakdown.pending}`,
    },
    {
      key: 'disabled',
      count: domainBreakdown.disabled,
      className: 'bg-muted-foreground/35',
      title: `已禁用 ${domainBreakdown.disabled}`,
    },
  ].filter((s) => s.count > 0)

  return (
    <PageShell>
      <PageHeader
        title='概览'
        description='查看个人临时邮箱状态、域名池健康度与平台运行指标。'
        actions={
          <div className='flex items-center gap-2'>
            <Button
              size='sm'
              variant='outline'
              disabled={refreshing}
              onClick={() => loadOverview(true)}
            >
              <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
              刷新数据
            </Button>
            <Button size='sm' onClick={() => navigate('/')}>
              前往收件箱
              <ArrowRight className='size-3.5' />
            </Button>
          </div>
        }
      />

      {/* KPI Grid */}
      <div
        className={cn(
          'grid grid-cols-1 gap-3.5 sm:grid-cols-2',
          isAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
        )}
      >
        {loading
          ? Array.from({ length: isAdmin ? 6 : 4 }).map((_, i) => <StatCardSkeleton key={i} />)
          : kpiItems.map(({ key, ...props }) => <StatCard key={key} {...props} />)}
      </div>

      {/* Side-by-Side Fixed-Height Analytics Cards */}
      <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
        {/* Left: Personal Mailbox Breakdown */}
        <Card className='flex flex-col gap-0 overflow-hidden py-0 shadow-none'>
          <div className='flex items-center justify-between gap-3 px-5 pt-5 pb-4'>
            <div className='flex items-center gap-2'>
              <h2 className='text-section-title font-semibold tracking-tight'>我的邮箱状态分布</h2>
              {activeCap !== null && (
                <Badge variant='secondary' className='font-mono text-[11px]'>
                  活跃配额 {activeUsed} / {activeCap}
                </Badge>
              )}
            </div>
            <Button
              variant='ghost'
              size='sm'
              className='h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground'
              onClick={() => navigate('/')}
            >
              管理邮箱
              <ArrowRight className='size-3.5' />
            </Button>
          </div>

          <div className='flex-1 space-y-4 px-5 pb-5'>
            <div className='flex h-2 w-full gap-1'>
              {mailboxSegments.length > 0 ? (
                mailboxSegments.map((seg) => (
                  <div
                    key={seg.key}
                    style={{ width: `${(seg.count / mbTotalSafe) * 100}%` }}
                    className={cn('h-full rounded-full transition-all', seg.className)}
                    title={seg.title}
                  />
                ))
              ) : (
                <div className='bg-muted h-full w-full rounded-full' />
              )}
            </div>

            <div className='divide-y divide-border/50 text-sm'>
              <div className='flex items-center justify-between py-2.5 first:pt-1'>
                <span className='flex items-center gap-2.5 text-foreground/90'>
                  <span className='bg-primary/15 text-primary flex size-6 items-center justify-center rounded-md'>
                    <Pin className='size-3.5' />
                  </span>
                  永久固定
                </span>
                <span className='font-semibold tabular-nums'>
                  {mailboxBreakdown.pinned}
                  {pinnedCap !== null && (
                    <span className='text-xs font-normal text-muted-foreground'> / {pinnedCap}</span>
                  )}
                </span>
              </div>

              <div className='flex items-center justify-between py-2.5'>
                <span className='flex items-center gap-2.5 text-foreground/90'>
                  <span className='bg-success/15 text-success flex size-6 items-center justify-center rounded-md'>
                    <Clock className='size-3.5' />
                  </span>
                  倒计时活跃
                </span>
                <span className='font-semibold tabular-nums'>{mailboxBreakdown.active}</span>
              </div>

              <div className='flex items-center justify-between py-2.5 last:pb-0'>
                <span className='flex items-center gap-2.5 text-foreground/90'>
                  <span className='bg-destructive/15 text-destructive flex size-6 items-center justify-center rounded-md'>
                    <Clock className='size-3.5' />
                  </span>
                  已过期（可一键续期）
                </span>
                <span className='font-semibold tabular-nums'>{mailboxBreakdown.expired}</span>
              </div>
            </div>
          </div>

          <div className='bg-muted/25 mt-auto flex items-center justify-between gap-2 border-t px-5 py-3 text-xs'>
            <div className='flex items-center gap-2 text-muted-foreground'>
              <ShieldCheck className='size-4 text-success' />
              <span>全站邮件反追踪防护</span>
            </div>
            <div className='flex items-center gap-2'>
              <Badge
                variant={
                  enabledPrivacyCount === 3
                    ? 'success'
                    : enabledPrivacyCount > 0
                      ? 'warning'
                      : 'destructive'
                }
              >
                已启用 {enabledPrivacyCount} / 3 项
              </Badge>
              {isAdmin && (
                <Button
                  variant='ghost'
                  size='sm'
                  className='h-6 px-2 text-xs'
                  onClick={() => navigate('/admin/settings')}
                >
                  配置
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Right: Domain Pool Health */}
        <Card className='flex flex-col gap-0 overflow-hidden py-0 shadow-none'>
          <div className='flex items-center justify-between gap-3 px-5 pt-5 pb-4'>
            <h2 className='text-section-title font-semibold tracking-tight'>域名池健康度</h2>
            <Button
              variant='ghost'
              size='sm'
              className='h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground'
              onClick={() => navigate('/domains')}
            >
              查看域名池
              <ArrowRight className='size-3.5' />
            </Button>
          </div>

          <div className='flex-1 space-y-4 px-5 pb-5'>
            <div className='flex h-2 w-full gap-1'>
              {domainSegments.length > 0 ? (
                domainSegments.map((seg) => (
                  <div
                    key={seg.key}
                    style={{ width: `${(seg.count / domTotalSafe) * 100}%` }}
                    className={cn('h-full rounded-full transition-all', seg.className)}
                    title={seg.title}
                  />
                ))
              ) : (
                <div className='bg-muted h-full w-full rounded-full' />
              )}
            </div>

            <div className='divide-y divide-border/50 text-sm'>
              <div className='flex items-center justify-between py-2.5 first:pt-1'>
                <span className='flex items-center gap-2.5 text-foreground/90'>
                  <span className='bg-success/15 flex size-6 items-center justify-center rounded-md'>
                    <span className='bg-success size-2 rounded-full' />
                  </span>
                  已激活可用
                </span>
                <span className='font-semibold tabular-nums'>{domainBreakdown.active}</span>
              </div>

              <div className='flex items-center justify-between py-2.5'>
                <span className='flex items-center gap-2.5 text-foreground/90'>
                  <span className='bg-warning/15 flex size-6 items-center justify-center rounded-md'>
                    <span className='bg-warning size-2 rounded-full' />
                  </span>
                  待 MX 验证
                </span>
                <span
                  className={cn(
                    'font-semibold tabular-nums',
                    domainBreakdown.pending > 0 && 'text-warning'
                  )}
                >
                  {domainBreakdown.pending}
                </span>
              </div>

              <div className='flex items-center justify-between py-2.5 last:pb-0'>
                <span className='flex items-center gap-2.5 text-foreground/90'>
                  <span className='bg-muted flex size-6 items-center justify-center rounded-md text-muted-foreground'>
                    <Server className='size-3.5' />
                  </span>
                  已禁用
                </span>
                <span className='font-semibold tabular-nums'>{domainBreakdown.disabled}</span>
              </div>
            </div>
          </div>

          <div className='bg-muted/25 mt-auto flex flex-wrap items-center gap-1.5 border-t px-5 py-2.5'>
            <Button variant='ghost' size='sm' className='h-7 px-2.5 text-xs' onClick={() => navigate('/domains')}>
              <Globe className='size-3.5' />
              接入域名
            </Button>
            <Button variant='ghost' size='sm' className='h-7 px-2.5 text-xs' onClick={() => navigate('/api-keys')}>
              <KeyRound className='size-3.5' />
              API 密钥
            </Button>
            <Button variant='ghost' size='sm' className='h-7 px-2.5 text-xs' onClick={() => navigate('/api-docs')}>
              <BookOpen className='size-3.5' />
              API 文档
            </Button>
            {isAdmin && (
              <>
                <Button
                  variant='ghost'
                  size='sm'
                  className='h-7 px-2.5 text-xs'
                  onClick={() => navigate('/admin/retained-mails')}
                >
                  <Archive className='size-3.5' />
                  留存邮件
                </Button>
                <Button
                  variant='ghost'
                  size='sm'
                  className='h-7 px-2.5 text-xs'
                  onClick={() => navigate('/admin/settings')}
                >
                  <Settings className='size-3.5' />
                  系统设置
                </Button>
              </>
            )}
          </div>
        </Card>
      </div>
    </PageShell>
  )
}
