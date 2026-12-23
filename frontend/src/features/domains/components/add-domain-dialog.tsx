import * as React from 'react'
import { CheckCircle2, Cloud, Copy, Loader2, ShieldAlert, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { copyToClipboard } from '@/lib/utils'
import type { DNSRecord } from '@/types/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface AddDomainDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isAdmin: boolean
  smtpIp: string
  knownHostnames: string[]
  onSuccess: () => void
}

export function AddDomainDialog({
  open,
  onOpenChange,
  isAdmin,
  smtpIp,
  knownHostnames,
  onSuccess,
}: AddDomainDialogProps) {
  const [tab, setTab] = React.useState<'mx' | 'cf' | 'manual'>('mx')

  // Shared form state
  const [domain, setDomain] = React.useState('')
  const [hostname, setHostname] = React.useState('')
  const [cfZone, setCfZone] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState('')
  const [canForceManual, setCanForceManual] = React.useState(false)
  const [resultBox, setResultBox] = React.useState<{
    title: string
    message: string
    status: 'active' | 'pending'
    dnsRecords?: DNSRecord[]
  } | null>(null)

  React.useEffect(() => {
    if (open) {
      setDomain('')
      setHostname(knownHostnames[0] || '')
      setCfZone('')
      setErrorMsg('')
      setCanForceManual(false)
      setResultBox(null)
      setTab('mx')
    }
  }, [open, knownHostnames])

  const previewDns: DNSRecord[] = React.useMemo(() => {
    const d = domain.trim() || 'example.com'
    const ip = smtpIp || '<服务器公网 IP>'
    const hn = hostname.trim()
    if (hn) {
      return [
        { type: 'MX', host: '@', value: hn, priority: 10 },
        { type: 'TXT', host: '@', value: `v=spf1 ip4:${ip} ~all` },
      ]
    }
    return [
      { type: 'MX', host: '@', value: `mail.${d}`, priority: 10 },
      { type: 'A', host: `mail.${d}`, value: ip },
      { type: 'TXT', host: '@', value: `v=spf1 ip4:${ip} ~all` },
    ]
  }, [domain, hostname, smtpIp])

  const handleMXSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!domain.trim()) return
    setLoading(true)
    setErrorMsg('')
    try {
      const res = await api.submitDomain({
        domain: domain.trim().toLowerCase(),
        hostname: hostname.trim() || undefined,
      })
      toast.success(res.status === 'active' ? `域名 ${domain} 已立即激活` : `域名 ${domain} 已加入验证队列`)
      setResultBox({
        title: res.status === 'active' ? 'MX 验证通过，已立即激活' : '已加入自动 MX 验证队列',
        message: res.message,
        status: res.status === 'active' ? 'active' : 'pending',
        dnsRecords: res.dns_required,
      })
      onSuccess()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '提交失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCFCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!domain.trim() || !hostname.trim()) {
      setErrorMsg('请填写完整子域名与 MX 目标主机名')
      return
    }
    setLoading(true)
    setErrorMsg('')
    try {
      const res = await api.admin.cfCreate({
        domain: domain.trim().toLowerCase(),
        hostname: hostname.trim(),
        zone: cfZone.trim() || undefined,
      })
      toast.success(`已为 ${domain} 创建 Cloudflare MX 记录`)
      setResultBox({
        title: 'Cloudflare MX 记录已创建',
        message: res.message,
        status: res.domain?.status === 'active' ? 'active' : 'pending',
      })
      onSuccess()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cloudflare 创建失败')
    } finally {
      setLoading(false)
    }
  }

  const handleManualImport = async (force: boolean) => {
    if (!domain.trim()) return
    setLoading(true)
    setErrorMsg('')
    try {
      if (force) {
        const res = await api.admin.addDomain({
          domain: domain.trim().toLowerCase(),
          hostname: hostname.trim() || undefined,
        })
        toast.success(`已强制添加域名 ${domain}`)
        setResultBox({
          title: '域名已添加到域名池',
          message: res.instructions,
          status: 'active',
          dnsRecords: res.dns_records,
        })
      } else {
        await api.admin.mxImport({
          domain: domain.trim().toLowerCase(),
          hostname: hostname.trim() || undefined,
          force: false,
        })
        toast.success(`MX 检测通过，${domain} 已导入`)
        setResultBox({
          title: 'MX 验证通过并已导入',
          message: `域名 ${domain} 已立即激活，Postfix 将在 60 秒内自动同步。`,
          status: 'active',
        })
      }
      onSuccess()
    } catch (err) {
      setCanForceManual(true)
      setErrorMsg(err instanceof Error ? err.message : 'MX 检测未通过')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>添加域名到域名池</DialogTitle>
          <DialogDescription>
            {isAdmin
              ? '支持自动 MX 验证队列、Cloudflare API 一键建解析或管理员手动强制导入。'
              : '提交域名后系统立即检测 MX 记录，未生效则每 30 秒自动轮询直至激活。'}
          </DialogDescription>
        </DialogHeader>

        {resultBox ? (
          <div className='space-y-4 py-2'>
            <div className='bg-muted/40 flex items-start gap-3 rounded-lg border p-4'>
              <CheckCircle2 className='mt-0.5 size-5 shrink-0 text-emerald-600' />
              <div className='space-y-1'>
                <div className='flex items-center gap-2'>
                  <span className='font-semibold text-sm'>{resultBox.title}</span>
                  <Badge variant={resultBox.status === 'active' ? 'success' : 'warning'}>
                    {resultBox.status === 'active' ? '已激活' : '等待验证'}
                  </Badge>
                </div>
                <p className='text-xs leading-relaxed text-muted-foreground'>{resultBox.message}</p>
              </div>
            </div>

            {resultBox.dnsRecords && resultBox.dnsRecords.length > 0 && (
              <div className='rounded-lg border overflow-hidden'>
                <div className='bg-muted/50 border-b px-3 py-2 text-xs font-medium'>
                  请在 DNS 服务商处确认以下记录
                </div>
                <div className='divide-y text-xs'>
                  {resultBox.dnsRecords.map((rec, i) => (
                    <div key={i} className='grid grid-cols-[52px_1fr_1.4fr_32px] items-center gap-2 px-3 py-2 font-mono'>
                      <Badge variant='outline' className='w-fit font-mono text-[10px]'>
                        {rec.type}
                      </Badge>
                      <span className='truncate text-muted-foreground'>{rec.host}</span>
                      <span className='truncate text-foreground'>{rec.value}</span>
                      <Button
                        size='icon-sm'
                        variant='ghost'
                        className='size-6'
                        onClick={async () => {
                          if (await copyToClipboard(rec.value)) toast.success('已复制记录值')
                        }}
                      >
                        <Copy className='size-3' />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>完成</Button>
            </DialogFooter>
          </div>
        ) : (
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as 'mx' | 'cf' | 'manual')
              setErrorMsg('')
              setCanForceManual(false)
            }}
          >
            {isAdmin && (
              <TabsList className='grid w-full grid-cols-3'>
                <TabsTrigger value='mx' className='text-xs'>
                  <Zap className='size-3.5' />
                  MX 自动验证
                </TabsTrigger>
                <TabsTrigger value='cf' className='text-xs'>
                  <Cloud className='size-3.5' />
                  Cloudflare 创建
                </TabsTrigger>
                <TabsTrigger value='manual' className='text-xs'>
                  <ShieldAlert className='size-3.5' />
                  手动 / 强制导入
                </TabsTrigger>
              </TabsList>
            )}

            {/* Tab 1: MX Auto Verify */}
            <TabsContent value='mx' className='mt-4'>
              <form onSubmit={handleMXSubmit} className='space-y-4'>
                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label>域名 *</Label>
                    <Input
                      placeholder='mail.example.com'
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className='font-mono text-sm'
                      autoFocus
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label>MX 目标主机名（可选）</Label>
                    <Input
                      placeholder='mx1.example.com'
                      value={hostname}
                      onChange={(e) => setHostname(e.target.value)}
                      className='font-mono text-sm'
                    />
                  </div>
                </div>

                {knownHostnames.length > 0 && (
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <span className='text-[11px] text-muted-foreground'>常用主机名：</span>
                    {knownHostnames.map((h) => (
                      <button
                        key={h}
                        type='button'
                        onClick={() => setHostname(h)}
                        className='bg-muted hover:bg-accent rounded px-2 py-0.5 font-mono text-[11px] transition-colors'
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                )}

                <div className='rounded-lg border overflow-hidden'>
                  <div className='bg-muted/50 border-b px-3 py-1.5 text-xs font-medium text-muted-foreground'>
                    所需 DNS 记录预览
                  </div>
                  <div className='divide-y text-xs font-mono'>
                    {previewDns.map((rec, i) => (
                      <div key={i} className='grid grid-cols-[48px_1fr_1.5fr_36px] items-center gap-2 px-3 py-2'>
                        <span className='font-semibold text-foreground'>{rec.type}</span>
                        <span className='truncate text-muted-foreground'>{rec.host}</span>
                        <span className='truncate text-foreground'>{rec.value}</span>
                        <span className='text-right text-muted-foreground'>{rec.priority ?? '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {errorMsg && (
                  <div className='bg-destructive/10 text-destructive rounded-md px-3 py-2 text-xs'>
                    {errorMsg}
                  </div>
                )}

                <DialogFooter>
                  <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
                    取消
                  </Button>
                  <Button type='submit' disabled={loading || !domain.trim()}>
                    {loading && <Loader2 className='size-4 animate-spin' />}
                    提交并检测 MX
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>

            {/* Tab 2: Cloudflare Auto Create */}
            {isAdmin && (
              <TabsContent value='cf' className='mt-4'>
                <form onSubmit={handleCFCreate} className='space-y-4'>
                  <div className='space-y-1.5'>
                    <Label>完整子域名 *</Label>
                    <Input
                      placeholder='sub.yourdomain.com'
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className='font-mono text-sm'
                    />
                    <p className='text-xs text-muted-foreground'>
                      需确保主域名已托管在 Cloudflare，且在系统设置中配置了具备 Zone:DNS:Edit 权限的 API Token。
                    </p>
                  </div>
                  <div className='grid gap-3 sm:grid-cols-2'>
                    <div className='space-y-1.5'>
                      <Label>MX 目标主机名 *</Label>
                      <Input
                        placeholder='mx1.yourdomain.com'
                        value={hostname}
                        onChange={(e) => setHostname(e.target.value)}
                        className='font-mono text-sm'
                      />
                    </div>
                    <div className='space-y-1.5'>
                      <Label>Cloudflare Zone（可选）</Label>
                      <Input
                        placeholder='留空则自动提取主域名'
                        value={cfZone}
                        onChange={(e) => setCfZone(e.target.value)}
                        className='font-mono text-sm'
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className='bg-destructive/10 text-destructive rounded-md px-3 py-2 text-xs'>
                      {errorMsg}
                    </div>
                  )}

                  <DialogFooter>
                    <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
                      取消
                    </Button>
                    <Button type='submit' disabled={loading || !domain.trim() || !hostname.trim()}>
                      {loading && <Loader2 className='size-4 animate-spin' />}
                      调用 CF 创建 MX 并加入池
                    </Button>
                  </DialogFooter>
                </form>
              </TabsContent>
            )}

            {/* Tab 3: Manual / Force Import */}
            {isAdmin && (
              <TabsContent value='manual' className='mt-4'>
                <div className='space-y-4'>
                  <div className='grid gap-3 sm:grid-cols-2'>
                    <div className='space-y-1.5'>
                      <Label>域名 *</Label>
                      <Input
                        placeholder='example.com'
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        className='font-mono text-sm'
                      />
                    </div>
                    <div className='space-y-1.5'>
                      <Label>MX 目标主机名（可选）</Label>
                      <Input
                        placeholder='mail.example.com'
                        value={hostname}
                        onChange={(e) => setHostname(e.target.value)}
                        className='font-mono text-sm'
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className='bg-amber-500/10 border-amber-500/30 rounded-md border px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300'>
                      {errorMsg}
                    </div>
                  )}

                  <DialogFooter>
                    <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
                      取消
                    </Button>
                    <Button
                      type='button'
                      variant='secondary'
                      disabled={loading || !domain.trim()}
                      onClick={() => handleManualImport(false)}
                    >
                      {loading && <Loader2 className='size-4 animate-spin' />}
                      检测 MX 并导入
                    </Button>
                    <Button
                      type='button'
                      variant={canForceManual ? 'default' : 'outline'}
                      disabled={loading || !domain.trim()}
                      onClick={() => handleManualImport(true)}
                    >
                      跳过检测强制添加
                    </Button>
                  </DialogFooter>
                </div>
              </TabsContent>
            )}
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  )
}
