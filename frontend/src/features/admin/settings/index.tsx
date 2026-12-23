import * as React from 'react'
import {
  Check,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/auth-context'
import { api } from '@/lib/api'
import { cn, copyToClipboard } from '@/lib/utils'
import type { AdminSettings, Domain } from '@/types/api'
import { usePageSync } from '@/components/layout/keep-alive-pages'
import { PageHeader } from '@/components/layout/page-header'
import { PageShell } from '@/components/layout/page-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

type SectionId = 'general' | 'mail' | 'infra' | 'privacy'

const SECTIONS: Array<{
  id: SectionId
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'general', label: '常规与注册', icon: Settings },
  { id: 'mail', label: '邮箱与配额', icon: Mail },
  { id: 'infra', label: 'SMTP 与 Cloudflare', icon: Cloud },
  { id: 'privacy', label: '隐私与安全', icon: ShieldCheck },
]

function parsePatternsText(raw?: string): string {
  if (!raw) return ''
  try {
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.join('\n') : ''
  } catch {
    return ''
  }
}

function serializePatternsText(text: string): string {
  const lines = text
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  return JSON.stringify(lines)
}

export function AdminSettingsPage() {
  const { apiKey, refreshPublicSettings } = useAuth()
  const [section, setSection] = React.useState<SectionId>('general')
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)

  const [initial, setInitial] = React.useState<AdminSettings>({})
  const [form, setForm] = React.useState<AdminSettings>({})
  const [domains, setDomains] = React.useState<Domain[]>([])

  const [showCfToken, setShowCfToken] = React.useState(false)
  const [showAdminKey, setShowAdminKey] = React.useState(false)
  const [copiedAdminKey, setCopiedAdminKey] = React.useState(false)

  React.useEffect(() => {
    let active = true
    Promise.all([api.admin.getSettings(), api.listDomains().catch(() => [])])
      .then(([s, d]) => {
        if (!active) return
        const normalized: AdminSettings = {
          registration_open: s.registration_open === 'true' ? 'true' : 'false',
          site_title: s.site_title || 'Simple Mail',
          announcement: s.announcement || '',
          smtp_server_ip: s.smtp_server_ip || '',
          cf_api_token: s.cf_api_token || '',
          default_domain: s.default_domain || '',
          mailbox_ttl_minutes: s.mailbox_ttl_minutes || '30',
          max_mailboxes_per_user: s.max_mailboxes_per_user || '5',
          retained_domain_patterns: parsePatternsText(s.retained_domain_patterns),
          privacy_block_remote_images: s.privacy_block_remote_images === 'false' ? 'false' : 'true',
          privacy_strip_tracking_params:
            s.privacy_strip_tracking_params === 'false' ? 'false' : 'true',
          privacy_strict_sandbox: s.privacy_strict_sandbox === 'false' ? 'false' : 'true',
        }
        setInitial(normalized)
        setForm(normalized)
        setDomains(d)
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : '加载系统设置失败')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  usePageSync(['domains'], () => {
    api.listDomains().then(setDomains).catch(() => {})
  })

  const dirtyKeys = React.useMemo(() => {
    return Object.keys(form).filter((k) => (form[k] ?? '') !== (initial[k] ?? ''))
  }, [form, initial])

  const isDirty = dirtyKeys.length > 0

  const handleSave = async () => {
    if (!isDirty) return
    setSaving(true)
    try {
      const patch: Record<string, string> = {}
      for (const k of dirtyKeys) {
        patch[k] =
          k === 'retained_domain_patterns'
            ? serializePatternsText(form[k] ?? '')
            : (form[k] ?? '')
      }
      await api.admin.saveSettings(patch)
      setInitial({ ...form })
      await refreshPublicSettings()
      toast.success('系统设置已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存设置失败')
    } finally {
      setSaving(false)
    }
  }

  const activeDomains = React.useMemo(() => domains.filter((d) => d.is_active), [domains])
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  return (
    <PageShell size='narrow'>
      <PageHeader
        title='系统设置'
        description='管理站点外观、公开注册策略、临时邮箱生命周期与 Cloudflare 集成凭证。'
        actions={
          <div className='flex items-center gap-2'>
            {isDirty && (
              <Button
                size='sm'
                variant='outline'
                onClick={() => setForm({ ...initial })}
                disabled={saving}
              >
                <RotateCcw className='size-3.5' />
                还原更改
              </Button>
            )}
            <Button size='sm' onClick={handleSave} disabled={!isDirty || saving}>
              {saving ? <Loader2 className='size-4 animate-spin' /> : <Save className='size-4' />}
              保存更改 {isDirty ? `(${dirtyKeys.length})` : ''}
            </Button>
          </div>
        }
      />

      <Separator />

      {loading ? (
        <div className='flex justify-center py-16'>
          <Loader2 className='size-6 animate-spin text-muted-foreground' />
        </div>
      ) : (
        <div className='grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]'>
          {/* Sub-navigation: 2x2 grid on mobile (all 4 visible), vertical list on desktop */}
          <nav className='grid grid-cols-2 gap-1.5 md:flex md:flex-col md:gap-1'>
            {SECTIONS.map((item) => (
              <button
                key={item.id}
                type='button'
                onClick={() => setSection(item.id)}
                className={cn(
                  'flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors md:gap-2.5 md:border-transparent md:px-3 md:text-sm',
                  section === item.id
                    ? 'border-primary/30 bg-accent text-accent-foreground md:border-transparent'
                    : 'border-border/60 text-muted-foreground hover:bg-muted/60 hover:text-foreground md:border-transparent'
                )}
              >
                <item.icon className='size-3.5 shrink-0 md:size-4' />
                <span className='truncate'>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Settings Form Panel */}
          <div
            key={section}
            className='animate-in fade-in-0 min-w-0 space-y-5 duration-150 motion-reduce:animate-none'
          >
            {section === 'general' && (
              <Card>
                <CardHeader>
                  <CardTitle className='text-base'>常规与注册策略</CardTitle>
                  <CardDescription>配置平台品牌名称、全站公告和公开自助注册开关。</CardDescription>
                </CardHeader>
                <CardContent className='space-y-5'>
                  <div className='flex items-center justify-between gap-4 rounded-lg border p-4'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='reg-open-switch' className='text-sm font-medium'>
                        开放公开注册
                      </Label>
                      <p className='text-xs text-muted-foreground'>
                        开启后，访客可在登录页自行创建账户并获取 API Key。
                      </p>
                    </div>
                    <Switch
                      id='reg-open-switch'
                      checked={form.registration_open === 'true'}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({ ...p, registration_open: checked ? 'true' : 'false' }))
                      }
                    />
                  </div>

                  <div className='space-y-2'>
                    <Label htmlFor='site-title'>站点名称</Label>
                    <Input
                      id='site-title'
                      value={form.site_title || ''}
                      onChange={(e) => setForm((p) => ({ ...p, site_title: e.target.value }))}
                      placeholder='Simple Mail'
                    />
                    <p className='text-xs text-muted-foreground'>显示在侧边栏头部、浏览器标签与登录页。</p>
                  </div>

                  <div className='space-y-2'>
                    <Label htmlFor='site-announcement'>全站公告</Label>
                    <Textarea
                      id='site-announcement'
                      rows={3}
                      value={form.announcement || ''}
                      onChange={(e) => setForm((p) => ({ ...p, announcement: e.target.value }))}
                      placeholder='留空则不展示顶部公告栏'
                    />
                    <p className='text-xs text-muted-foreground'>将在已登录用户的顶部栏以可关闭横幅展示。</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {section === 'mail' && (
              <Card>
                <CardHeader>
                  <CardTitle className='text-base'>邮箱生命周期与配额</CardTitle>
                  <CardDescription>控制默认域名偏好、自动过期时长与单账户最大邮箱数。</CardDescription>
                </CardHeader>
                <CardContent className='space-y-5'>
                  <div className='space-y-2'>
                    <Label>默认邮箱域名</Label>
                    <Select
                      value={form.default_domain || '__none__'}
                      onValueChange={(v) =>
                        setForm((p) => ({ ...p, default_domain: v === '__none__' ? '' : v }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder='随机选择可用域名' />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='__none__'>不指定（随机选取）</SelectItem>
                        {activeDomains.map((d) => (
                          <SelectItem key={d.id} value={d.domain} className='font-mono text-xs'>
                            {d.domain}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className='text-xs text-muted-foreground'>
                      在「自定义临时邮箱」弹窗中优先预选该域名。
                    </p>
                  </div>

                  <div className='grid gap-4 sm:grid-cols-2'>
                    <div className='space-y-2'>
                      <Label htmlFor='ttl-mins'>邮箱默认有效期（分钟）</Label>
                      <Input
                        id='ttl-mins'
                        type='number'
                        min={0}
                        value={form.mailbox_ttl_minutes || ''}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, mailbox_ttl_minutes: e.target.value }))
                        }
                        placeholder='30'
                      />
                      <p className='text-xs text-muted-foreground'>填 0 表示永不过期，推荐 30 分钟。</p>
                    </div>

                    <div className='space-y-2'>
                      <Label htmlFor='max-mb'>每账户邮箱上限</Label>
                      <Input
                        id='max-mb'
                        type='number'
                        min={1}
                        value={form.max_mailboxes_per_user || ''}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, max_mailboxes_per_user: e.target.value }))
                        }
                        placeholder='5'
                      />
                      <p className='text-xs text-muted-foreground'>单个账户同时持有的活跃邮箱数量上限。</p>
                    </div>
                  </div>

                  <Separator />

                  <div className='space-y-2'>
                    <Label htmlFor='retained-patterns'>留存邮件域名匹配规则（可选）</Label>
                    <Textarea
                      id='retained-patterns'
                      rows={4}
                      value={form.retained_domain_patterns || ''}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, retained_domain_patterns: e.target.value }))
                      }
                      placeholder={'*.example.com\nmydomain.org\n*'}
                      className='font-mono text-xs'
                    />
                    <div className='space-y-0.5 text-xs text-muted-foreground'>
                      <p>每行一条规则，用于补充 Postfix 收信面，命中的未注册地址邮件将进入「留存邮件」（留空则不启用）：</p>
                      <p>
                        • <code className='font-mono'>*</code> 接收所有发往本机的域名邮件 ·{' '}
                        <code className='font-mono'>*.example.com</code> 接收主域及所有子域 ·{' '}
                        <code className='font-mono'>example.com</code> 仅精确匹配该域名
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {section === 'infra' && (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle className='text-base'>SMTP 与 Cloudflare 集成</CardTitle>
                    <CardDescription>
                      用于 DNS MX/SPF 记录自动校验与 Cloudflare 子域名自动创建。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className='space-y-5'>
                    <div className='space-y-2'>
                      <Label htmlFor='smtp-ip'>SMTP 服务器公网 IP</Label>
                      <Input
                        id='smtp-ip'
                        value={form.smtp_server_ip || ''}
                        onChange={(e) => setForm((p) => ({ ...p, smtp_server_ip: e.target.value }))}
                        placeholder='203.0.113.42'
                        className='font-mono text-sm'
                      />
                      <p className='text-xs text-muted-foreground'>
                        用于生成 SPF 记录提示以及后台自动验证域名 MX 指向。
                      </p>
                    </div>

                    <div className='space-y-2'>
                      <Label htmlFor='cf-token'>Cloudflare API Token</Label>
                      <div className='relative'>
                        <Input
                          id='cf-token'
                          type={showCfToken ? 'text' : 'password'}
                          value={form.cf_api_token || ''}
                          onChange={(e) => setForm((p) => ({ ...p, cf_api_token: e.target.value }))}
                          placeholder='输入具备 Zone:DNS:Edit 权限的 Token'
                          className='pr-10 font-mono text-sm'
                        />
                        <button
                          type='button'
                          onClick={() => setShowCfToken((v) => !v)}
                          className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2'
                        >
                          {showCfToken ? <EyeOff className='size-4' /> : <Eye className='size-4' />}
                        </button>
                      </div>
                      <p className='text-xs text-muted-foreground'>
                        配置后可在「域名池与接入」页一键创建或清理 Cloudflare MX DNS 记录。
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className='text-base'>运行环境与管理员凭证</CardTitle>
                    <CardDescription>当前节点端点信息与管理员 API Key（只读）。</CardDescription>
                  </CardHeader>
                  <CardContent className='space-y-4 text-xs'>
                    <div className='bg-muted/40 grid gap-2 rounded-lg border p-3.5 font-mono'>
                      <div className='flex justify-between gap-2'>
                        <span className='text-muted-foreground'>SMTP_SERVER_IP</span>
                        <span>{form.smtp_server_ip || '<未设置>'}</span>
                      </div>
                      <div className='flex justify-between gap-2'>
                        <span className='text-muted-foreground'>API Endpoint</span>
                        <span>{origin}/api</span>
                      </div>
                      <div className='flex justify-between gap-2'>
                        <span className='text-muted-foreground'>Admin Key Path</span>
                        <span>/data/admin.key</span>
                      </div>
                    </div>

                    <div className='space-y-1.5'>
                      <Label className='text-xs'>当前管理员 API Key</Label>
                      <div className='bg-muted/40 flex items-center justify-between gap-2 rounded-lg border px-3 py-2'>
                        <code className='truncate font-mono text-xs'>
                          {showAdminKey ? apiKey : `${apiKey.slice(0, 12)}••••••••••••••••`}
                        </code>
                        <div className='flex items-center gap-1'>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            className='size-7'
                            onClick={() => setShowAdminKey((v) => !v)}
                          >
                            {showAdminKey ? <EyeOff className='size-3.5' /> : <Eye className='size-3.5' />}
                          </Button>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            className='size-7'
                            onClick={async () => {
                              if (await copyToClipboard(apiKey)) {
                                setCopiedAdminKey(true)
                                toast.success('管理员 API Key 已复制')
                                setTimeout(() => setCopiedAdminKey(false), 1800)
                              }
                            }}
                          >
                            {copiedAdminKey ? (
                              <Check className='size-3.5 text-emerald-600' />
                            ) : (
                              <Copy className='size-3.5' />
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {section === 'privacy' && (
              <Card>
                <CardHeader>
                  <CardTitle className='flex items-center gap-2 text-base'>
                    <ShieldCheck className='size-4 text-success' />
                    邮件反追踪与阅读隔离
                  </CardTitle>
                  <CardDescription className='mt-1'>
                    配置保存在服务端数据库并对全站用户统一生效，拦截与净化逻辑在前端执行，无需图片代理服务器。
                  </CardDescription>
                </CardHeader>
                <CardContent className='space-y-4'>
                  <div className='flex items-center justify-between gap-4 rounded-lg border p-4'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='privacy-block-remote' className='text-sm font-medium'>
                        拦截远程图片与追踪像素
                      </Label>
                      <p className='text-xs leading-relaxed text-muted-foreground'>
                        通过严格 CSP 与 DOM 预处理默认阻断 1×1 透明追踪像素、外链图片与外部 CSS，防止发件方获取邮件打开时间、公网 IP 及设备指纹；阅读单封邮件时可按需临时放行。
                      </p>
                    </div>
                    <Switch
                      id='privacy-block-remote'
                      checked={form.privacy_block_remote_images !== 'false'}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({
                          ...p,
                          privacy_block_remote_images: checked ? 'true' : 'false',
                        }))
                      }
                    />
                  </div>

                  <div className='flex items-center justify-between gap-4 rounded-lg border p-4'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='privacy-strip-links' className='text-sm font-medium'>
                        净化链接追踪参数 & 隐藏 Referer
                      </Label>
                      <p className='text-xs leading-relaxed text-muted-foreground'>
                        自动移除邮件超链接中的 <code className='font-mono'>utm_*</code>、
                        <code className='font-mono'>fbclid</code>、<code className='font-mono'>gclid</code>、
                        <code className='font-mono'>mc_eid</code> 等营销追踪参数，并强制新窗口打开与{' '}
                        <code className='font-mono'>no-referrer</code>。
                      </p>
                    </div>
                    <Switch
                      id='privacy-strip-links'
                      checked={form.privacy_strip_tracking_params !== 'false'}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({
                          ...p,
                          privacy_strip_tracking_params: checked ? 'true' : 'false',
                        }))
                      }
                    />
                  </div>

                  <div className='flex items-center justify-between gap-4 rounded-lg border p-4'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='privacy-strict-sandbox' className='text-sm font-medium'>
                        严格 iframe 沙箱隔离
                      </Label>
                      <p className='text-xs leading-relaxed text-muted-foreground'>
                        移除邮件预览容器的 <code className='font-mono'>allow-same-origin</code>{' '}
                        权限并始终禁用脚本执行，彻底杜绝恶意邮件读取本地存储中的 API Key。
                      </p>
                    </div>
                    <Switch
                      id='privacy-strict-sandbox'
                      checked={form.privacy_strict_sandbox !== 'false'}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({
                          ...p,
                          privacy_strict_sandbox: checked ? 'true' : 'false',
                        }))
                      }
                    />
                  </div>

                  <div className='flex flex-wrap items-center justify-between gap-2 pt-2'>
                    <span className='text-xs text-muted-foreground'>
                      修改开关后点击右上角「保存更改」同步至服务端，换浏览器或设备依然保持一致。
                    </span>
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          privacy_block_remote_images: 'true',
                          privacy_strip_tracking_params: 'true',
                          privacy_strict_sandbox: 'true',
                        }))
                      }
                    >
                      <RotateCcw className='size-3.5' />
                      恢复默认
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </PageShell>
  )
}
