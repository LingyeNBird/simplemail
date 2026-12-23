import * as React from 'react'
import { toast } from 'sonner'
import { copyToClipboard } from '@/lib/utils'

export function useCopyFeedback(durationMs = 1800) {
  const [copiedId, setCopiedId] = React.useState<string | null>(null)
  const timerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const copy = React.useCallback(
    async (text: string, idKey = text, toastMessage?: string): Promise<boolean> => {
      const ok = await copyToClipboard(text)
      if (ok) {
        setCopiedId(idKey)
        if (toastMessage) toast.success(toastMessage)
        if (timerRef.current !== null) window.clearTimeout(timerRef.current)
        timerRef.current = window.setTimeout(() => {
          setCopiedId((prev) => (prev === idKey ? null : prev))
        }, durationMs)
      }
      return ok
    },
    [durationMs]
  )

  return { copiedId, copy }
}
