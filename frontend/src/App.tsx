import * as React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from '@/context/auth-context'
import { PrivacyProvider } from '@/context/privacy-context'
import { ThemeProvider, useTheme } from '@/context/theme-context'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { AuthPage } from '@/features/auth'

function FullPageLoader() {
  return (
    <div className='bg-background flex min-h-svh items-center justify-center'>
      <div className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Loader2 className='size-4 animate-spin' />
        <span>正在加载工作台...</span>
      </div>
    </div>
  )
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { account, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (!account) return <Navigate to='/auth' replace />
  return <>{children}</>
}

function AuthRoute() {
  const { account, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (account) return <Navigate to='/' replace />
  return <AuthPage />
}

function AppToaster() {
  const { resolvedTheme } = useTheme()
  return <Toaster richColors position='bottom-right' theme={resolvedTheme} />
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PrivacyProvider>
          <BrowserRouter>
            <Routes>
              <Route path='/auth' element={<AuthRoute />} />
              <Route
                path='/*'
                element={
                  <RequireAuth>
                    <AuthenticatedLayout />
                  </RequireAuth>
                }
              />
            </Routes>
          </BrowserRouter>
          <AppToaster />
        </PrivacyProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
