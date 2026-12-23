import * as React from 'react'
import {
  Check,
  Code2,
  Copy,
  FileText,
  Globe,
  Info,
  KeyRound,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react'
import { usePrivacy } from '@/context/privacy-context'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { processEmailHtml } from '@/lib/email-privacy'
import {
  extractVerificationCode,
  formatBytes,
  formatDateTime,
  formatRelativeTime,
} from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface EmailRendererProps {
  id?: string
  sender?: string
  recipient?: string
  receivedAt?: string
  sizeBytes?: number
  isStarred?: boolean
  subject?: string
  bodyHtml?: string
  bodyText?: string
  rawMessage?: string
}

function parseRawHeaders(raw?: string): Array<{ key: string; value: string }> {
  if (!raw?.trim()) return []
  const headerBlock = raw.split(/\r?\n\r?\n/)[0] || ''
  const lines = headerBlock.split(/\r?\n/)
  const headers: Array<{ key: string; value: string }> = []
  for (const line of lines) {
    if (!line.trim()) continue
    if (/^\s+/.test(line) && headers.length > 0) {
      headers[headers.length - 1].value += ' ' + line.trim()
      continue
    }
    const idx = line.indexOf(':')
    if (idx > 0) {
      const key = line.slice(0, idx).trim()
      const value = line.slice(idx + 1).trim()
      if (key && value) headers.push({ key, value })
    }
  }
  return headers.slice(0, 12)
}

export function EmailRenderer({
  id,
  sender,
  recipient,
  receivedAt,
  sizeBytes,
  isStarred,
  subject,
  bodyHtml,
  bodyText,
  rawMessage,
}: EmailRendererProps) {
  const { privacy } = usePrivacy()
  const { copiedId, copy } = useCopyFeedback(2000)
  const copiedCode = copiedId === 'otp'
  const [antiTrackingDisabled, setAntiTrackingDisabled] = React.useState(false)
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null)
  const [iframeHeight, setIframeHeight] = React.useState(440)

  const hasHtml = Boolean(bodyHtml?.trim())
  const [tab, setTab] = React.useState(hasHtml ? 'html' : 'text')

  React.useEffect(() => {
    setAntiTrackingDisabled(false)
    setTab(hasHtml ? 'html' : 'text')
  }, [hasHtml, bodyHtml, bodyText])

  const processed = React.useMemo(() => {
    if (!hasHtml) return null
    return processEmailHtml(bodyHtml || '', privacy, { disableAntiTracking: antiTrackingDisabled })
  }, [hasHtml, bodyHtml, privacy, antiTrackingDisabled])

  const verificationCode = React.useMemo(
    () => extractVerificationCode(subject, bodyText),
    [subject, bodyText]
  )

  const stats = React.useMemo(() => {
    const text = bodyText || ''
    const html = bodyHtml || ''
    const raw = rawMessage || ''
    const encoder = new TextEncoder()

    const textChars = text.length
    const textLines = text ? text.split(/\r?\n/).length : 0
    const textBytes = encoder.encode(text).length
    const htmlChars = html.length
    const htmlBytes = encoder.encode(html).length
    const rawLines = raw ? raw.split(/\r?\n/).length : 0
    const rawBytes = encoder.encode(raw).length

    let linkCount = 0
    let imgCount = 0
    if (html) {
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html')
        linkCount = doc.querySelectorAll('a[href]').length
        imgCount = doc.querySelectorAll('img').length
      } catch {}
    }

    const headers = parseRawHeaders(raw)
    const receivedDate = receivedAt ? new Date(receivedAt) : null
    const receivedFull =
      receivedDate && !Number.isNaN(receivedDate.getTime())
        ? receivedDate.toLocaleString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : '—'
    const receivedIso =
      receivedDate && !Number.isNaN(receivedDate.getTime()) ? receivedDate.toISOString() : '—'

    return {
      textChars,
      textLines,
      textBytes,
      htmlChars,
      htmlBytes,
      rawLines,
      rawBytes,
      linkCount,
      imgCount,
      headers,
      receivedFull,
      receivedIso,
      totalBytes: sizeBytes ?? (rawBytes || htmlBytes || textBytes),
    }
  }, [bodyText, bodyHtml, rawMessage, receivedAt, sizeBytes])

  const handleCopyCode = async () => {
    if (!verificationCode) return
    await copy(verificationCode, 'otp', `验证码 ${verificationCode} 已复制`)
  }

  const handleIframeLoad = () => {
    if (privacy.strictSandbox) return
    try {
      const doc = iframeRef.current?.contentDocument
      if (doc?.body) {
        const nextH = Math.max(340, Math.min(doc.body.scrollHeight + 36, 1600))
        setIframeHeight(nextH)
      }
    } catch {
      // Cross-origin or strict sandbox fallback
    }
  }

  const sandboxValue = privacy.strictSandbox
    ? 'allow-popups allow-popups-to-escape-sandbox'
    : 'allow-same-origin allow-popups allow-popups-to-escape-sandbox'

  const totalMitigated = processed
    ? processed.blockedTrackers +
      processed.blockedImages +
      processed.blockedExternalCss +
      processed.cleanedLinks
    : 0

  const showShieldBadge = hasHtml && processed && (totalMitigated > 0 || antiTrackingDisabled)

  return (
    <div className='flex flex-col gap-3'>
      {verificationCode && (
        <div className='bg-success/8 border-success/25 dark:bg-success/10 dark:border-success/30 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5'>
          <div className='flex items-center gap-2.5'>
            <div className='bg-success/15 text-success flex size-8 items-center justify-center rounded-md'>
              <KeyRound className='size-4' />
            </div>
            <div>
              <div className='text-xs text-muted-foreground'>已自动识别验证码</div>
              <div className='font-mono text-lg font-bold tracking-[0.2em] text-foreground'>
                {verificationCode}
              </div>
            </div>
          </div>
          <Button size='sm' variant='outline' onClick={handleCopyCode} className='bg-background shrink-0'>
            {copiedCode ? <Check className='size-3.5 text-success' /> : <Copy className='size-3.5' />}
            {copiedCode ? (
              '已复制'
            ) : (
              <>
                <span className='sm:hidden'>复制</span>
                <span className='hidden sm:inline'>一键复制验证码</span>
              </>
            )}
          </Button>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab} className='w-full'>
        <div className='flex items-center justify-between gap-1.5 sm:gap-2'>
          <TabsList className='h-8 max-w-full'>
            {hasHtml && (
              <TabsTrigger value='html' className='h-7 px-2 text-xs sm:px-2.5'>
                <Globe className='hidden size-3.5 sm:inline' />
                <span className='sm:hidden'>HTML</span>
                <span className='hidden sm:inline'>HTML 视图</span>
              </TabsTrigger>
            )}
            <TabsTrigger value='text' className='h-7 px-2 text-xs sm:px-2.5'>
              <FileText className='hidden size-3.5 sm:inline' />
              纯文本
            </TabsTrigger>
            {rawMessage && (
              <TabsTrigger value='raw' className='h-7 px-2 text-xs sm:px-2.5'>
                <Code2 className='hidden size-3.5 sm:inline' />
                <span className='sm:hidden'>原文</span>
                <span className='hidden sm:inline'>原始报文</span>
              </TabsTrigger>
            )}
            <TabsTrigger value='info' className='h-7 px-2 text-xs sm:px-2.5'>
              <Info className='hidden size-3.5 sm:inline' />
              信息
            </TabsTrigger>
          </TabsList>

          {showShieldBadge && processed && tab === 'html' && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type='button'
                  aria-label='查看反追踪防护详情'
                  className={
                    antiTrackingDisabled
                      ? 'border-destructive/40 bg-destructive/12 text-destructive hover:bg-destructive/18 inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-medium transition-colors'
                      : 'border-success/30 bg-success/10 text-success hover:bg-success/15 inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-medium transition-colors'
                  }
                >
                  {antiTrackingDisabled ? (
                    <ShieldOff className='size-3.5' />
                  ) : (
                    <ShieldCheck className='size-3.5' />
                  )}
                  {!antiTrackingDisabled && totalMitigated > 0 && (
                    <span className='font-mono text-[11px] tabular-nums'>{totalMitigated}</span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align='end' className='w-72 space-y-3 p-3.5'>
                <div className='flex items-center gap-2'>
                  {antiTrackingDisabled ? (
                    <ShieldOff className='size-4 text-destructive' />
                  ) : (
                    <ShieldCheck className='size-4 text-success' />
                  )}
                  <span className='text-sm font-semibold'>
                    {antiTrackingDisabled ? '当前邮件已关闭反追踪' : '反追踪防护详情'}
                  </span>
                </div>

                {antiTrackingDisabled ? (
                  <p className='text-xs leading-relaxed text-muted-foreground'>
                    已允许加载远程图片与追踪像素，并保留原始追踪链接，可能向发件方暴露你的公网 IP 与打开记录。
                  </p>
                ) : (
                  <div className='space-y-1.5 text-xs'>
                    {processed.blockedTrackers > 0 && (
                      <div className='flex items-center justify-between'>
                        <span className='text-muted-foreground'>拦截追踪像素</span>
                        <span className='font-mono font-medium'>{processed.blockedTrackers} 项</span>
                      </div>
                    )}
                    {processed.blockedImages > 0 && (
                      <div className='flex items-center justify-between'>
                        <span className='text-muted-foreground'>阻止远程图片/媒体</span>
                        <span className='font-mono font-medium'>{processed.blockedImages} 项</span>
                      </div>
                    )}
                    {processed.blockedExternalCss > 0 && (
                      <div className='flex items-center justify-between'>
                        <span className='text-muted-foreground'>拦截外链样式</span>
                        <span className='font-mono font-medium'>{processed.blockedExternalCss} 项</span>
                      </div>
                    )}
                    {processed.cleanedLinks > 0 && (
                      <div className='flex items-center justify-between'>
                        <span className='text-muted-foreground'>净化追踪链接参数</span>
                        <span className='font-mono font-medium'>{processed.cleanedLinks} 条</span>
                      </div>
                    )}
                  </div>
                )}

                {antiTrackingDisabled ? (
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    className='h-7 w-full text-xs'
                    onClick={() => setAntiTrackingDisabled(false)}
                  >
                    <ShieldCheck className='size-3.5' />
                    恢复反追踪
                  </Button>
                ) : (
                  <Button
                    type='button'
                    size='sm'
                    variant='destructive'
                    className='h-7 w-full text-xs'
                    onClick={() => setAntiTrackingDisabled(true)}
                  >
                    <ShieldOff className='size-3.5' />
                    关闭反追踪
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          )}
        </div>

        {hasHtml && processed && (
          <TabsContent value='html' className='mt-2'>
            <div className='overflow-hidden rounded-lg border bg-white'>
              <iframe
                key={`${sandboxValue}-${antiTrackingDisabled}`}
                ref={iframeRef}
                title='email-html-preview'
                srcDoc={processed.html}
                sandbox={sandboxValue}
                referrerPolicy='no-referrer'
                onLoad={handleIframeLoad}
                style={{ height: privacy.strictSandbox ? '480px' : `${iframeHeight}px` }}
                className='w-full border-0 bg-white'
              />
            </div>
          </TabsContent>
        )}

        <TabsContent value='text' className='mt-2'>
          <div className='bg-muted/30 rounded-lg border p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap break-words text-foreground'>
            {bodyText?.trim() || '（该邮件没有纯文本内容）'}
          </div>
        </TabsContent>

        {rawMessage && (
          <TabsContent value='raw' className='mt-2'>
            <pre className='bg-muted/40 max-h-[520px] overflow-auto rounded-lg border p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-muted-foreground'>
              {rawMessage}
            </pre>
          </TabsContent>
        )}

        <TabsContent value='info' className='mt-2'>
          <div className='space-y-4'>
            {/* Unified Key-Value Stats & Metadata Table */}
            <div className='rounded-lg border overflow-hidden'>
              <div className='bg-muted/40 border-b px-3.5 py-2 text-xs font-medium text-muted-foreground'>
                统计与元数据
              </div>
              <div className='divide-y text-xs'>
                {[
                  {
                    label: '邮件总大小',
                    value: `${formatBytes(stats.totalBytes)}（${stats.totalBytes.toLocaleString()} Bytes）`,
                    mono: true,
                  },
                  {
                    label: '纯文本长度',
                    value: `${stats.textChars.toLocaleString()} 字 · ${stats.textLines} 行 · ${formatBytes(stats.textBytes)}`,
                    mono: false,
                  },
                  {
                    label: 'HTML 体积',
                    value: hasHtml
                      ? `${formatBytes(stats.htmlBytes)} · ${stats.htmlChars.toLocaleString()} 字符`
                      : '无（纯文本邮件）',
                    mono: false,
                  },
                  {
                    label: '原始报文',
                    value: rawMessage ? `${formatBytes(stats.rawBytes)} · ${stats.rawLines} 行` : '无',
                    mono: false,
                  },
                  {
                    label: '元素与反追踪',
                    value: `${stats.linkCount} 个链接 · ${stats.imgCount} 张图片${totalMitigated > 0 ? ` · 已处理 ${totalMitigated} 项追踪元素` : ''}`,
                    mono: false,
                  },
                  { label: '主题长度', value: `${(subject || '').length} 字符`, mono: false },
                  {
                    label: '接收时间（本地）',
                    value: receivedAt ? `${stats.receivedFull}（${formatRelativeTime(receivedAt)}）` : '—',
                    mono: false,
                  },
                  { label: '接收时间（UTC）', value: stats.receivedIso, mono: true },
                  { label: '发件人', value: sender || '—', mono: true },
                  { label: '收件人', value: recipient || '—', mono: true },
                  { label: '邮件 ID', value: id || '—', mono: true },
                  {
                    label: '验证码识别',
                    value: verificationCode || '未检测到',
                    mono: Boolean(verificationCode),
                  },
                  ...(typeof isStarred === 'boolean'
                    ? [{ label: '收藏状态', value: isStarred ? '已收藏' : '未收藏', mono: false }]
                    : []),
                ].map((row) => (
                  <div
                    key={row.label}
                    className='grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2.5 px-3 py-2 sm:grid-cols-[116px_minmax(0,1fr)] sm:gap-3 sm:px-3.5'
                  >
                    <span className='text-muted-foreground'>{row.label}</span>
                    <span
                      className={`break-all text-foreground ${row.mono ? 'font-mono text-[11px]' : ''}`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Parsed MIME Headers (if raw_message present) */}
            {stats.headers.length > 0 && (
              <div className='rounded-lg border overflow-hidden'>
                <div className='bg-muted/40 border-b px-3.5 py-2 text-xs font-medium text-muted-foreground'>
                  解析的 MIME 报文头（{stats.headers.length}）
                </div>
                <div className='divide-y text-xs'>
                  {stats.headers.map((h, i) => (
                    <div
                      key={`${h.key}-${i}`}
                      className='grid grid-cols-[96px_minmax(0,1fr)] items-start gap-2.5 px-3 py-2 sm:grid-cols-[116px_minmax(0,1fr)] sm:gap-3 sm:px-3.5'
                    >
                      <span className='font-mono text-[11px] font-medium text-muted-foreground break-all'>
                        {h.key}
                      </span>
                      <span className='font-mono text-[11px] text-foreground break-all'>
                        {h.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
