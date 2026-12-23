import * as React from 'react'
import { ChevronDown, Copy, FileText, KeyRound } from 'lucide-react'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { extractVerificationCode, formatDateTime, formatRelativeTime } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EmailRenderer } from '@/components/email-renderer'

function getSenderInitial(sender?: string): string {
  const raw = (sender || '未知发件人').trim()
  const match = raw.match(/^([^<]+)</)
  const name = match ? match[1].trim().replace(/^["']|["']$/g, '') : raw
  return (name || raw).charAt(0).toUpperCase() || '?'
}

export interface EmailCopyMenuProps {
  id?: string
  sender?: string
  recipient?: string
  subject?: string
  bodyText?: string
  rawMessage?: string
}

export function EmailCopyMenu({
  id,
  sender,
  recipient,
  subject,
  bodyText,
  rawMessage,
}: EmailCopyMenuProps) {
  const { copy } = useCopyFeedback()
  const otp = React.useMemo(
    () => extractVerificationCode(subject, bodyText),
    [subject, bodyText]
  )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size='sm' variant='outline' className='h-7 gap-1 px-2 text-xs sm:px-2.5'>
          <Copy className='size-3.5' />
          <span>复制</span>
          <ChevronDown className='size-3 opacity-60' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-44'>
        {otp && (
          <>
            <DropdownMenuItem onClick={() => copy(otp, 'copy-otp', `验证码 ${otp} 已复制`)}>
              <KeyRound className='size-3.5' />
              复制验证码 ({otp})
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => copy(sender || '', 'copy-sender', '发件人已复制')}>
          <Copy className='size-3.5' />
          复制发件人
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => copy(subject || '', 'copy-subject', '邮件主题已复制')}>
          <Copy className='size-3.5' />
          复制邮件主题
        </DropdownMenuItem>
        {recipient && (
          <DropdownMenuItem onClick={() => copy(recipient, 'copy-recipient', '收件人地址已复制')}>
            <Copy className='size-3.5' />
            复制收件人
          </DropdownMenuItem>
        )}
        {bodyText && (
          <DropdownMenuItem onClick={() => copy(bodyText, 'copy-body', '纯文本正文已复制')}>
            <FileText className='size-3.5' />
            复制纯文本正文
          </DropdownMenuItem>
        )}
        {rawMessage && (
          <DropdownMenuItem onClick={() => copy(rawMessage, 'copy-raw', '原始报文已复制')}>
            <FileText className='size-3.5' />
            复制原始报文
          </DropdownMenuItem>
        )}
        {id && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => copy(id, 'copy-id', '邮件 ID 已复制')}>
              <Copy className='size-3.5' />
              复制邮件 ID
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export interface EmailDetailViewProps {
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

export function EmailDetailView({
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
}: EmailDetailViewProps) {
  return (
    <div className='mx-auto max-w-3xl space-y-5 p-4 sm:p-6'>
      <div className='space-y-3'>
        <h1 className='text-lg leading-snug font-semibold tracking-tight text-foreground sm:text-xl'>
          {subject || '(无主题)'}
        </h1>

        <div className='bg-muted/35 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5'>
          <div className='flex min-w-0 items-center gap-2.5'>
            <Avatar className='size-9 shrink-0 border'>
              <AvatarFallback className='bg-primary/10 text-primary text-xs font-semibold'>
                {getSenderInitial(sender)}
              </AvatarFallback>
            </Avatar>
            <div className='min-w-0'>
              <div className='truncate text-sm font-medium text-foreground'>
                {sender || '未知发件人'}
              </div>
              <div className='truncate text-xs text-muted-foreground'>
                收件人：
                <span className='font-mono text-foreground/80'>{recipient || '—'}</span>
              </div>
            </div>
          </div>
          {receivedAt && (
            <div className='ml-auto shrink-0 text-right text-xs text-muted-foreground'>
              <div>{formatDateTime(receivedAt)}</div>
              <div>{formatRelativeTime(receivedAt)}</div>
            </div>
          )}
        </div>
      </div>

      <EmailRenderer
        id={id}
        sender={sender}
        recipient={recipient}
        receivedAt={receivedAt}
        sizeBytes={sizeBytes}
        isStarred={isStarred}
        subject={subject}
        bodyHtml={bodyHtml}
        bodyText={bodyText}
        rawMessage={rawMessage}
      />
    </div>
  )
}
