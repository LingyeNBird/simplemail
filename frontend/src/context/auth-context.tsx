import * as React from 'react'
import { APP_NAME, resolveSiteTitle } from '@/config/navigation'
import { api, checkBackendAvailable, isDemoMode, setDemoMode } from '@/lib/api'
import { dataCache } from '@/lib/cache'
import type { Account, PublicSettings } from '@/types/api'

interface AuthContextValue {
  apiKey: string
  account: Account | null
  publicSettings: PublicSettings
  loading: boolean
  demo: boolean
  backendOnline: boolean
  loginWithKey: (key: string, options?: { demo?: boolean }) => Promise<Account>
  enterDemoMode: (role: 'admin' | 'user') => Promise<Account>
  logout: () => void
  refreshPublicSettings: () => Promise<void>
}

const DEFAULT_PUBLIC: PublicSettings = {
  registration_open: true,
  site_title: APP_NAME,
  smtp_server_ip: '',
  announcement: '',
  privacy_block_remote_images: true,
  privacy_strip_tracking_params: true,
  privacy_strict_sandbox: true,
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [apiKey, setApiKey] = React.useState<string>(() => localStorage.getItem('tm_apikey') || '')
  const [account, setAccount] = React.useState<Account | null>(() => {
    try {
      const raw = localStorage.getItem('tm_account')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })
  const [demo, setDemo] = React.useState<boolean>(() => isDemoMode())
  const [backendOnline, setBackendOnline] = React.useState<boolean>(true)
  const [publicSettings, setPublicSettings] = React.useState<PublicSettings>(DEFAULT_PUBLIC)
  const [loading, setLoading] = React.useState<boolean>(true)

  const refreshPublicSettings = React.useCallback(async () => {
    try {
      const settings = await api.publicSettings({ force: true })
      setPublicSettings(settings)
      document.title = `${resolveSiteTitle(settings.site_title)} — 临时邮箱工作台`
    } catch {
      // Ignore if backend is offline before entering demo mode
    }
  }, [])

  React.useEffect(() => {
    let active = true
    ;(async () => {
      const online = await checkBackendAvailable()
      if (!active) return
      setBackendOnline(online)

      // If previously in demo mode OR backend is online with saved apiKey, verify session
      const storedKey = localStorage.getItem('tm_apikey') || ''
      if (storedKey && (isDemoMode() || online)) {
        try {
          const acct = await api.me(storedKey)
          if (!active) return
          setAccount(acct)
          setApiKey(storedKey)
          localStorage.setItem('tm_account', JSON.stringify(acct))
        } catch {
          if (!active) return
          localStorage.removeItem('tm_apikey')
          localStorage.removeItem('tm_account')
          setApiKey('')
          setAccount(null)
        }
      } else if (!online && !isDemoMode()) {
        // Backend offline and not in demo mode: clear stale real session so user sees clean auth/demo choice
        setAccount(null)
      }

      if (online || isDemoMode()) {
        await refreshPublicSettings()
      }
      if (active) setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [refreshPublicSettings])

  const loginWithKey = React.useCallback(
    async (key: string, options?: { demo?: boolean }) => {
      const trimmed = key.trim()
      if (!trimmed) throw new Error('请输入 API Key')
      if (options?.demo !== undefined) {
        setDemoMode(options.demo)
        setDemo(options.demo)
      }
      const acct = await api.me(trimmed)
      dataCache.clear()
      localStorage.setItem('tm_apikey', trimmed)
      localStorage.setItem('tm_account', JSON.stringify(acct))
      setApiKey(trimmed)
      setAccount(acct)
      await refreshPublicSettings()
      return acct
    },
    [refreshPublicSettings]
  )

  const enterDemoMode = React.useCallback(
    async (role: 'admin' | 'user') => {
      const key =
        role === 'admin' ? 'tm_demo_admin_9f8e7d6c5b4a3210' : 'tm_demo_user_1a2b3c4d5e6f7890'
      return loginWithKey(key, { demo: true })
    },
    [loginWithKey]
  )

  const logout = React.useCallback(() => {
    dataCache.clear()
    localStorage.removeItem('tm_apikey')
    localStorage.removeItem('tm_account')
    setDemoMode(false)
    setDemo(false)
    setApiKey('')
    setAccount(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        apiKey,
        account,
        publicSettings,
        loading,
        demo,
        backendOnline,
        loginWithKey,
        enterDemoMode,
        logout,
        refreshPublicSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
