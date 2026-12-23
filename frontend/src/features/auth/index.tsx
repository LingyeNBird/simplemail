import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Shield,
  Sparkles,
  User,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { resolveSiteTitle } from '@/config/navigation'
import { useAuth } from '@/context/auth-context'
import { api } from '@/lib/api'
import { copyToClipboard } from '@/lib/utils'
import { BrandLogo } from '@/components/brand-logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ThemeSwitch } from '@/components/theme-switch'

export function AuthPage() {
  const { publicSettings, backendOnline, loginWithKey, enterDemoMode } = useAuth()
  const navigate = useNavigate()

  const [tab, setTab] = React.useState<'login' | 'register'>('login')
  const [apiKeyInput, setApiKeyInput] = React.useState('')
  const [showKey, setShowKey] = React.useState(false)
  const [regUsername, setRegUsername] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [createdKey, setCreatedKey] = React.useState<string | null>(null)
  const [copiedNewKey, setCopiedNewKey] = React.useState(false)

  const siteTitle = resolveSiteTitle(publicSettings.site_title)
  const canRegister = publicSettings.registration_open

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!apiKeyInput.trim()) {
      toast.warning('请输入 API Key')
      return
    }
    setSubmitting(true)
    try {
      const acct = await loginWithKey(apiKeyInput, { demo: false })
      toast.success(`欢迎回来，${acct.username}`)
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '登录失败，请检查 API Key')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!regUsername.trim()) {
      toast.warning('请输入用户名')
      return
    }
    setSubmitting(true)
    try {
      const res = await api.register({ username: regUsername.trim() })
      setCreatedKey(res.api_key)
      toast.success('注册成功，请立即保存您的 API Key')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '注册失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDemoEnter = async (role: 'admin' | 'user') => {
    setSubmitting(true)
    try {
      await enterDemoMode(role)
      toast.success(`已进入演示模式（${role === 'admin' ? '管理员' : '普通用户'}）`)
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '无法启动演示模式')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className='bg-background relative grid min-h-svh lg:grid-cols-2'>
      <div className='absolute top-4 right-4 z-10'>
        <ThemeSwitch />
      </div>

      {/* Left Brand Showcase Panel */}
      <div className='bg-[#21222c] text-[#f8f8f2] relative hidden flex-col justify-between overflow-hidden border-r border-[#44475a]/60 p-10 lg:flex'>
        <div
          className='pointer-events-none absolute inset-0 opacity-[0.07]'
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className='relative flex items-center gap-3'>
          <BrandLogo className='size-10' />
          <div>
            <div className='text-base font-semibold tracking-tight'>{siteTitle}</div>
            <div className='text-xs text-zinc-400'>自托管轻量临时邮箱平台</div>
          </div>
        </div>

        <div className='relative max-w-md space-y-6'>
          <h1 className='text-3xl leading-tight font-semibold tracking-tight'>
            更顺手的一次性邮箱工作台，告别反复跳转。
          </h1>
          <p className='text-sm leading-relaxed text-zinc-400'>
            在一个分栏界面内完成随机生成、一键复制、实时收件与验证码提取，同时原生集成多域名池、Cloudflare MX 自动配置与开发者 API。
          </p>

          <div className='grid gap-3 pt-2'>
            {[
              { icon: Zap, title: '三栏分屏收件体验', desc: '左侧切换邮箱，中间实时收信，右侧自动高亮识别 OTP 验证码。' },
              { icon: Globe, title: '多域名池与 MX 自动验证', desc: '支持后台定时巡检与 Cloudflare API 一键创建子域名解析。' },
              { icon: KeyRound, title: 'API First 自动化友好', desc: '全接口 Bearer Token 鉴权，内置 cURL / Python / JS 即抄即用。' },
            ].map((item) => (
              <div
                key={item.title}
                className='flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5'
              >
                <item.icon className='mt-0.5 size-4 shrink-0 text-zinc-300' />
                <div>
                  <div className='text-sm font-medium text-zinc-100'>{item.title}</div>
                  <div className='mt-0.5 text-xs text-zinc-400'>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className='relative text-xs text-zinc-500'>
          Single-Container · Nginx + Go API + Postfix + SQLite
        </div>
      </div>

      {/* Right Auth Card Panel */}
      <div className='flex items-center justify-center p-6 sm:p-10'>
        <div className='w-full max-w-[420px] space-y-5'>
          <div className='flex items-center gap-2.5 lg:hidden'>
            <BrandLogo className='size-9' />
            <div>
              <div className='font-semibold'>{siteTitle}</div>
              <div className='text-xs text-muted-foreground'>临时邮箱工作台</div>
            </div>
          </div>

          <Card className='shadow-sm'>
            <CardHeader className='space-y-1'>
              <CardTitle className='text-xl'>登录 {siteTitle}</CardTitle>
              <CardDescription>使用 API Key 进入工作台，或注册一个新账户。</CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              {createdKey ? (
                <div className='space-y-4'>
                  <div className='bg-emerald-500/10 border-emerald-500/25 rounded-lg border p-4 space-y-2'>
                    <div className='text-sm font-semibold text-emerald-700 dark:text-emerald-400'>
                      账户创建成功！
                    </div>
                    <p className='text-xs text-muted-foreground'>
                      请立即复制并保存您的 API Key，关闭此页面后将无法再次查看完整明文。
                    </p>
                    <div className='bg-background flex items-center justify-between gap-2 rounded-md border px-3 py-2'>
                      <code className='truncate font-mono text-xs'>{createdKey}</code>
                      <Button
                        size='icon-sm'
                        variant='ghost'
                        onClick={async () => {
                          if (await copyToClipboard(createdKey)) {
                            setCopiedNewKey(true)
                            toast.success('API Key 已复制')
                          }
                        }}
                      >
                        {copiedNewKey ? (
                          <Check className='size-3.5 text-emerald-600' />
                        ) : (
                          <Copy className='size-3.5' />
                        )}
                      </Button>
                    </div>
                  </div>
                  <Button
                    className='w-full'
                    onClick={async () => {
                      await loginWithKey(createdKey, { demo: !backendOnline })
                      navigate('/', { replace: true })
                    }}
                  >
                    立即使用该密钥登录
                    <ArrowRight className='size-4' />
                  </Button>
                </div>
              ) : (
                <Tabs value={tab} onValueChange={(v) => setTab(v as 'login' | 'register')}>
                  <TabsList className='grid w-full grid-cols-2'>
                    <TabsTrigger value='login'>API Key 登录</TabsTrigger>
                    <TabsTrigger value='register' disabled={!canRegister && backendOnline}>
                      注册账户
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value='login' className='mt-4'>
                    <form onSubmit={handleLogin} className='space-y-4'>
                      <div className='space-y-2'>
                        <Label htmlFor='api-key-input'>API Key</Label>
                        <div className='relative'>
                          <Input
                            id='api-key-input'
                            type={showKey ? 'text' : 'password'}
                            placeholder='tm_xxxxxxxxxxxxxxxx'
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            className='pr-10 font-mono text-sm'
                            autoFocus
                          />
                          <button
                            type='button'
                            onClick={() => setShowKey((v) => !v)}
                            className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2'
                            aria-label='切换密钥显示'
                          >
                            {showKey ? <EyeOff className='size-4' /> : <Eye className='size-4' />}
                          </button>
                        </div>
                        <p className='text-xs text-muted-foreground'>
                          管理员默认密钥位于容器内 <code className='font-mono'>/data/admin.key</code>
                        </p>
                      </div>
                      <Button type='submit' className='w-full' disabled={submitting}>
                        {submitting && <Loader2 className='size-4 animate-spin' />}
                        进入工作台
                      </Button>
                    </form>
                  </TabsContent>

                  <TabsContent value='register' className='mt-4'>
                    <form onSubmit={handleRegister} className='space-y-4'>
                      <div className='space-y-2'>
                        <Label htmlFor='reg-username'>用户名</Label>
                        <Input
                          id='reg-username'
                          placeholder='例如 alex_dev（2–64 位）'
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                        />
                        <p className='text-xs text-muted-foreground'>
                          注册后将立即为您签发专属 API Key。
                        </p>
                      </div>
                      <Button type='submit' className='w-full' disabled={submitting}>
                        {submitting && <Loader2 className='size-4 animate-spin' />}
                        创建账户并获取 API Key
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>
              )}

              <div className='relative py-1'>
                <Separator />
                <span className='bg-card text-muted-foreground absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-2 text-[11px]'>
                  {backendOnline ? '或体验本地交互演示' : '当前未检测到后端 API · 交互预览'}
                </span>
              </div>

              <div className='bg-muted/45 space-y-2.5 rounded-lg border p-3.5'>
                <div className='flex items-center justify-between gap-2'>
                  <span className='flex items-center gap-1.5 text-xs font-medium'>
                    <Sparkles className='size-3.5 text-primary' />
                    一键进入演示工作台
                  </span>
                  {!backendOnline && <Badge variant='info'>本地预览就绪</Badge>}
                </div>
                <p className='text-xs leading-relaxed text-muted-foreground'>
                  无需启动 Go / Postfix 后端即可完整体验分栏收件箱、验证码识别、域名管理与系统设置。
                </p>
                <div className='grid grid-cols-2 gap-2'>
                  <Button
                    type='button'
                    size='sm'
                    variant={backendOnline ? 'outline' : 'default'}
                    onClick={() => handleDemoEnter('admin')}
                    disabled={submitting}
                  >
                    <Shield className='size-3.5' />
                    管理员体验
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    onClick={() => handleDemoEnter('user')}
                    disabled={submitting}
                  >
                    <User className='size-3.5' />
                    普通用户
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
