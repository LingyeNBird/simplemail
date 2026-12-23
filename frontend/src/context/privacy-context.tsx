import * as React from 'react'
import { useAuth } from '@/context/auth-context'

export interface PrivacySettings {
  /** 默认拦截所有远程图片、1x1 追踪像素与外部样式表 */
  blockRemoteImages: boolean
  /** 净化邮件链接中的 utm_* / fbclid 等追踪参数并强制 no-referrer */
  stripTrackingParams: boolean
  /** 严格沙箱隔离：移除 iframe allow-same-origin 权限，禁止访问父级存储 */
  strictSandbox: boolean
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  blockRemoteImages: true,
  stripTrackingParams: true,
  strictSandbox: true,
}

interface PrivacyContextValue {
  privacy: PrivacySettings
}

const PrivacyContext = React.createContext<PrivacyContextValue | null>(null)

/**
 * Derives site-wide anti-tracking settings from server-persisted publicSettings,
 * so privacy policies remain consistent across browsers, devices, and accounts.
 */
export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const { publicSettings } = useAuth()

  const privacy = React.useMemo<PrivacySettings>(
    () => ({
      blockRemoteImages: publicSettings.privacy_block_remote_images ?? true,
      stripTrackingParams: publicSettings.privacy_strip_tracking_params ?? true,
      strictSandbox: publicSettings.privacy_strict_sandbox ?? true,
    }),
    [
      publicSettings.privacy_block_remote_images,
      publicSettings.privacy_strip_tracking_params,
      publicSettings.privacy_strict_sandbox,
    ]
  )

  return <PrivacyContext.Provider value={{ privacy }}>{children}</PrivacyContext.Provider>
}

export function usePrivacy() {
  const ctx = React.useContext(PrivacyContext)
  if (!ctx) throw new Error('usePrivacy must be used inside PrivacyProvider')
  return ctx
}
