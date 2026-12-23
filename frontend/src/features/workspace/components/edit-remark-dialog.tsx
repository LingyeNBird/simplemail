import * as React from 'react'
import { Loader2, Tag } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import type { Mailbox } from '@/types/api'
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

interface EditRemarkDialogProps {
  mailbox: Mailbox | null
  onOpenChange: (open: boolean) => void
  onUpdated: (mailbox: Mailbox) => void
}

export function EditRemarkDialog({ mailbox, onOpenChange, onUpdated }: EditRemarkDialogProps) {
  const [remark, setRemark] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (mailbox) {
      setRemark(mailbox.remark || '')
    }
  }, [mailbox])

  const handleSave = async (e?: React.FormEvent, overrideVal?: string) => {
    e?.preventDefault()
    if (!mailbox) return
    const nextVal = (overrideVal ?? remark).trim()
    setSaving(true)
    try {
      const updated = await api.updateMailboxRemark(mailbox.id, nextVal)
      onUpdated(updated)
      toast.success(nextVal ? `备注已更新为「${nextVal}」` : '已清空邮箱备注')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存备注失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={Boolean(mailbox)} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <Tag className='size-4' />
            {mailbox?.remark ? '编辑邮箱备注' : '添加邮箱备注'}
          </DialogTitle>
          <DialogDescription>
            为 <span className='font-mono text-foreground'>{mailbox?.full_address}</span>{' '}
            设置用途名称，保存后将作为该邮箱的主标题展示。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className='space-y-4'>
          <div className='space-y-2'>
            <Label htmlFor='edit-mb-remark'>备注名称</Label>
            <Input
              id='edit-mb-remark'
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder='例如：GitHub 注册、Stripe 支付联调...'
              maxLength={64}
              autoFocus
            />
          </div>

          <DialogFooter className='flex-row items-center justify-between gap-2'>
            {mailbox?.remark ? (
              <Button
                type='button'
                variant='outline'
                className='text-destructive hover:bg-destructive/10 hover:text-destructive'
                onClick={() => handleSave(undefined, '')}
                disabled={saving}
              >
                清除备注
              </Button>
            ) : (
              <div />
            )}
            <div className='flex items-center gap-2'>
              <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type='submit' disabled={saving}>
                {saving && <Loader2 className='size-4 animate-spin' />}
                保存备注
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
