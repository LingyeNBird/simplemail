import * as React from 'react'
import { Check, Copy, KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import type { APIKeyItem, CreateAPIKeyInput, Domain } from '@/types/api'
import { SearchInput } from '@/components/search-input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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

interface CreateApiKeyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  availableDomains: Domain[]
  onSubmit: (input: CreateAPIKeyInput) => Promise<APIKeyItem>
  title?: string
  description?: string
}

export function CreateApiKeyDialog({
  open,
  onOpenChange,
  availableDomains,
  onSubmit,
  title = '创建新 API Key',
  description = '为脚本或设备签发独立密钥，支持只读权限、域名子集限制与自动过期。',
}: CreateApiKeyDialogProps) {
  const { copiedId, copy } = useCopyFeedback()
  const [name, setName] = React.useState('')
  const [scope, setScope] = React.useState<'read_write' | 'read_only'>('read_write')
  const [domainMode, setDomainMode] = React.useState<'all' | 'subset'>('all')
  const [selectedDomainIds, setSelectedDomainIds] = React.useState<number[]>([])
  const [domainSearch, setDomainSearch] = React.useState('')
  const [expiryPreset, setExpiryPreset] = React.useState<'never' | '7d' | '30d' | '90d' | 'custom'>('never')
  const [customDate, setCustomDate] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [createdKey, setCreatedKey] = React.useState<APIKeyItem | null>(null)

  React.useEffect(() => {
    if (open) {
      setName('')
      setScope('read_write')
      setDomainMode('all')
      setSelectedDomainIds([])
      setDomainSearch('')
      setExpiryPreset('never')
      setCustomDate('')
      setCreatedKey(null)
    }
  }, [open])

  const filteredDomains = React.useMemo(() => {
    const q = domainSearch.trim().toLowerCase()
    if (!q) return availableDomains
    return availableDomains.filter((d) => d.domain.toLowerCase().includes(q))
  }, [availableDomains, domainSearch])

  const toggleDomain = (id: number) => {
    setSelectedDomainIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const computeExpiresAt = (): string | null => {
    const now = Date.now()
    if (expiryPreset === '7d') return new Date(now + 7 * 86400_000).toISOString()
    if (expiryPreset === '30d') return new Date(now + 30 * 86400_000).toISOString()
    if (expiryPreset === '90d') return new Date(now + 90 * 86400_000).toISOString()
    if (expiryPreset === 'custom' && customDate) {
      const dt = new Date(`${customDate}T23:59:59`)
      if (!Number.isNaN(dt.getTime())) return dt.toISOString()
    }
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (domainMode === 'subset' && selectedDomainIds.length === 0) {
      toast.warning('请至少勾选 1 个适用域名，或切换为「跟随账号全部」')
      return
    }
    setSubmitting(true)
    try {
      const created = await onSubmit({
        name: name.trim() || 'API 密钥',
        scope,
        allowed_domain_ids: domainMode === 'subset' ? selectedDomainIds : [],
        expires_at: computeExpiresAt(),
      })
      setCreatedKey(created)
      toast.success(`密钥「${created.name}」已创建`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建密钥失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <KeyRound className='size-4 text-primary' />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {createdKey ? (
          <div className='space-y-4'>
            <div className='bg-success/10 border-success/25 space-y-2.5 rounded-lg border p-4'>
              <div className='text-sm font-medium text-success'>
                密钥「{createdKey.name}」创建成功
              </div>
              <div className='bg-background flex items-center justify-between gap-2 rounded-md border px-3 py-2'>
                <code className='truncate font-mono text-xs'>{createdKey.key_value}</code>
                <Button
                  size='icon-sm'
                  variant='ghost'
                  onClick={() => copy(createdKey.key_value, 'created-key', 'API Key 已复制')}
                >
                  {copiedId === 'created-key' ? (
                    <Check className='size-3.5 text-success' />
                  ) : (
                    <Copy className='size-3.5' />
                  )}
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>完成</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className='space-y-4'>
            <div className='space-y-1.5'>
              <Label htmlFor='key-name' className='text-xs'>
                密钥名称
              </Label>
              <Input
                id='key-name'
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder='例如 GitHub Actions / 本地测试脚本'
                className='h-9 text-sm'
                autoFocus
              />
            </div>

            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1.5'>
                <Label className='text-xs'>访问权限</Label>
                <Select value={scope} onValueChange={(v) => setScope(v as 'read_write' | 'read_only')}>
                  <SelectTrigger className='h-9 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='read_write'>读写（完整权限）</SelectItem>
                    <SelectItem value='read_only'>仅只读（禁增删改）</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className='space-y-1.5'>
                <Label className='text-xs'>有效期</Label>
                <Select
                  value={expiryPreset}
                  onValueChange={(v) => setExpiryPreset(v as typeof expiryPreset)}
                >
                  <SelectTrigger className='h-9 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='never'>永不过期</SelectItem>
                    <SelectItem value='7d'>7 天</SelectItem>
                    <SelectItem value='30d'>30 天</SelectItem>
                    <SelectItem value='90d'>90 天</SelectItem>
                    <SelectItem value='custom'>指定日期</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {expiryPreset === 'custom' && (
              <div className='space-y-1.5'>
                <Label htmlFor='key-exp-date' className='text-xs'>
                  到期日期
                </Label>
                <Input
                  id='key-exp-date'
                  type='date'
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className='h-9 text-xs'
                  required
                />
              </div>
            )}

            <div className='space-y-2'>
              <Label className='text-xs'>适用域名范围</Label>
              <div className='bg-muted/60 grid grid-cols-2 rounded-lg p-0.5 text-xs'>
                <button
                  type='button'
                  onClick={() => setDomainMode('all')}
                  className={`rounded-md py-1.5 font-medium transition-colors ${
                    domainMode === 'all'
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  跟随账号全部
                </button>
                <button
                  type='button'
                  onClick={() => setDomainMode('subset')}
                  className={`rounded-md py-1.5 font-medium transition-colors ${
                    domainMode === 'subset'
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  仅限指定域名 {selectedDomainIds.length > 0 ? `(${selectedDomainIds.length})` : ''}
                </button>
              </div>

              {domainMode === 'subset' && (
                <div className='space-y-2 rounded-lg border p-2.5'>
                  {availableDomains.length > 5 && (
                    <SearchInput
                      value={domainSearch}
                      onChange={setDomainSearch}
                      placeholder='筛选可选域名...'
                    />
                  )}
                  <div className='max-h-40 space-y-1 overflow-y-auto pr-1'>
                    {filteredDomains.length === 0 ? (
                      <div className='py-4 text-center text-xs text-muted-foreground'>
                        暂无可选域名
                      </div>
                    ) : (
                      filteredDomains.map((d) => (
                        <label
                          key={d.id}
                          className='hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs'
                        >
                          <Checkbox
                            checked={selectedDomainIds.includes(d.id)}
                            onCheckedChange={() => toggleDomain(d.id)}
                          />
                          <span className='truncate font-mono'>{d.domain}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type='submit' disabled={submitting}>
                {submitting && <Loader2 className='size-4 animate-spin' />}
                创建密钥
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
