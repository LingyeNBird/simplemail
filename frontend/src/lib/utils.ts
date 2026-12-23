import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        'text-page-title',
        'text-page-description',
        'text-section-title',
        'text-kpi-value',
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
    throw new Error('clipboard unavailable')
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', 'readonly')
      ta.style.position = 'fixed'
      ta.style.top = '-9999px'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.focus()
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatRelativeTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000)
  if (diffSec < 45) return '刚刚'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins} 分钟前`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} 小时前`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days} 天前`
  return formatDateTime(value)
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function getRemainingInfo(expiresAt?: string | null, createdAt?: string | null) {
  if (!expiresAt) {
    return { expired: false, label: '永不过期', minutesLeft: Infinity, urgent: false, warning: false, progress: 100 }
  }
  const nowMs = Date.now()
  const expiresMs = new Date(expiresAt).getTime()
  const diffMs = expiresMs - nowMs
  if (diffMs <= 0) {
    return { expired: true, label: '已过期', minutesLeft: 0, urgent: true, warning: false, progress: 0 }
  }

  const createdMs = createdAt ? new Date(createdAt).getTime() : NaN
  const createdSpan = Number.isFinite(createdMs) ? expiresMs - createdMs : 0
  const defaultRefMs =
    diffMs <= 30 * 60_000
      ? 30 * 60_000
      : diffMs <= 60 * 60_000
        ? 60 * 60_000
        : diffMs <= 180 * 60_000
          ? 180 * 60_000
          : diffMs <= 360 * 60_000
            ? 360 * 60_000
            : Math.max(diffMs, 24 * 60 * 60_000)
  const refMs =
    createdSpan > 0 && createdSpan <= defaultRefMs * 1.5
      ? Math.max(createdSpan, diffMs)
      : defaultRefMs
  const progress = Math.max(4, Math.min(100, Math.round((diffMs / refMs) * 100)))

  const mins = Math.ceil(diffMs / 60000)
  if (mins < 60) {
    return {
      expired: false,
      label: `剩余 ${mins} 分钟`,
      minutesLeft: mins,
      urgent: mins <= 5,
      warning: mins > 5 && mins <= 15,
      progress,
    }
  }
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  return {
    expired: false,
    label: remMins > 0 ? `剩余 ${hrs} 小时 ${remMins} 分` : `剩余 ${hrs} 小时`,
    minutesLeft: mins,
    urgent: false,
    warning: false,
    progress,
  }
}

/** Extract a 4-8 digit OTP / verification code from email subject or text body */
export function extractVerificationCode(subject?: string, bodyText?: string): string | null {
  const combined = `${subject || ''}\n${bodyText || ''}`
  const contextualPatterns = [
    /(?:验证码|校验码|动态码|安全码|code|otp|passcode|pin|token)[^\dA-Za-z]{0,16}(\d{4,8})\b/i,
    /\b(\d{6})\b(?=.{0,40}(?:分钟|有效|expires|valid|verify|验证|登录))/i,
  ]
  for (const re of contextualPatterns) {
    const m = combined.match(re)
    if (m?.[1]) return m[1]
  }
  return null
}
