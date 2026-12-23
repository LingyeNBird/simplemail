import * as React from 'react'
import { Dices, Loader2, MailPlus } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { copyToClipboard } from '@/lib/utils'
import type { Domain, Mailbox } from '@/types/api'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface CreateMailboxDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  domains: Domain[]
  defaultDomain?: string
  onCreated: (mailbox: Mailbox) => void
}

function makeRandomLocalPart() {
  const words = ['mint', 'swift', 'nova', 'echo', 'amber', 'atlas', 'pulse', 'drift']
  const w = words[Math.floor(Math.random() * words.length)]
  const n = Math.floor(1000 + Math.random() * 9000)
  return `${w}-${n}`
}

export function CreateMailboxDialog({
  open,
  onOpenChange,
  domains,
  defaultDomain,
  onCreated,
}: CreateMailboxDialogProps) {
  const activeDomains = React.useMemo(() => domains.filter((d) => d.is_active), [domains])
  const [address, setAddress] = React.useState('')
  const [remark, setRemark] = React.useState('')
  const [selectedDomain, setSelectedDomain] = React.useState('__random__')
  const [submitting, setSubmitting] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState('')

  React.useEffect(() => {
    if (open) {
      setAddress('')
      setRemark('')
      setErrorMsg('')
      if (defaultDomain && activeDomains.some((d) => d.domain === defaultDomain)) {
        setSelectedDomain(defaultDomain)
      } else {
        setSelectedDomain('__random__')
      }
    }
  }, [open, defaultDomain, activeDomains])

  const previewDomain =
    selectedDomain === '__random__'
      ? activeDomains[0]?.domain || 'random-domain'
      : selectedDomain
  const previewAddress = `${address.trim() || 'random-xxxx'}@${previewDomain}`

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setErrorMsg('')
    try {
      const payload: { address?: string; domain?: string; remark?: string } = {}
      if (address.trim()) payload.address = address.trim()
      if (selectedDomain !== '__random__') payload.domain = selectedDomain
      if (remark.trim()) payload.remark = remark.trim()
      const mb = await api.createMailbox(payload)
      const copied = await copyToClipboard(mb.full_address)
      toast.success(copied ? `已创建并复制：${mb.full_address}` : `已创建：${mb.full_address}`)
      onCreated(mb)
      onOpenChange(false)
    } catch (err) {
      const msg = err instanceof Error ? err.message : '创建邮箱失败'
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <MailPlus className='size-4' />
            自定义临时邮箱
          </DialogTitle>
          <DialogDescription>
            指定自定义前缀和域名，留空则自动随机生成；创建后会自动复制邮箱地址。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className='space-y-4'>
          <div className='space-y-2'>
            <Label htmlFor='mb-prefix'>邮箱前缀（@ 之前）</Label>
            <div className='flex gap-2'>
              <Input
                id='mb-prefix'
                placeholder='留空则随机生成'
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value)
                  if (errorMsg) setErrorMsg('')
                }}
                autoComplete='off'
                autoFocus
                className='font-mono text-sm'
              />
              <Button
                type='button'
                variant='outline'
                size='icon'
                onClick={() => {
                  setAddress(makeRandomLocalPart())
                  if (errorMsg) setErrorMsg('')
                }}
                title='随机填充前缀'
              >
                <Dices className='size-4' />
              </Button>
            </div>
            <p className='text-xs text-muted-foreground'>支持字母、数字、连字符和下划线</p>
          </div>

          <div className='space-y-2'>
            <Label>选择域名</Label>
            <Select
              value={selectedDomain}
              onValueChange={(v) => {
                setSelectedDomain(v)
                if (errorMsg) setErrorMsg('')
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder='随机选取可用域名' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='__random__'>随机选取（可用池 {activeDomains.length} 个）</SelectItem>
                {activeDomains.map((d) => (
                  <SelectItem key={d.id} value={d.domain} className='font-mono text-xs'>
                    @{d.domain}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className='space-y-2'>
            <Label htmlFor='mb-remark'>备注用途（可选）</Label>
            <Input
              id='mb-remark'
              placeholder='例如：Stripe 联调、OpenAI 注册'
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              maxLength={64}
            />
          </div>

          <div className='bg-muted/50 rounded-lg border px-3.5 py-2.5'>
            <div className='text-[11px] text-muted-foreground'>地址预览</div>
            <div className='mt-0.5 truncate font-mono text-sm font-medium text-foreground'>
              {previewAddress}
            </div>
          </div>

          {errorMsg && (
            <div className='bg-destructive/10 border-destructive/25 text-destructive rounded-md border px-3 py-2 text-xs leading-relaxed'>
              {errorMsg}
            </div>
          )}

          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type='submit' disabled={submitting || activeDomains.length === 0}>
              {submitting && <Loader2 className='size-4 animate-spin' />}
              创建并复制
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
