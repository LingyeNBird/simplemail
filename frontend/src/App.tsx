import * as React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from '@/context/auth-context'
import { PrivacyProvider } from '@/context/privacy-context'
import { ThemeProvider, useTheme } from '@/context/theme-context'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { AdminAccountsPage } from '@/features/admin/accounts'
import { AdminRetainedMailsPage } from '@/features/admin/retained-mails'
import { AdminSettingsPage } from '@/features/admin/settings'
import { ApiDocsPage } from '@/features/api-docs'
import { AuthPage } from '@/features/auth'
import { DomainsPage } from '@/features/domains'
import { OverviewPage } from '@/features/overview'
import { WorkspacePage } from '@/features/workspace'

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

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { account } = useAuth()
  if (!account?.is_admin) return <Navigate to='/' replace />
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
                element={
                  <RequireAuth>
                    <AuthenticatedLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<WorkspacePage />} />
                <Route path='/overview' element={<OverviewPage />} />
                <Route path='/domains' element={<DomainsPage />} />
                <Route path='/api-docs' element={<ApiDocsPage />} />
                <Route
                  path='/admin/accounts'
                  element={
                    <RequireAdmin>
                      <AdminAccountsPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path='/admin/retained-mails'
                  element={
                    <RequireAdmin>
                      <AdminRetainedMailsPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path='/admin/settings'
                  element={
                    <RequireAdmin>
                      <AdminSettingsPage />
                    </RequireAdmin>
                  }
                />
              </Route>
              <Route path='*' element={<Navigate to='/' replace />} />
            </Routes>
          </BrowserRouter>
          <AppToaster />
        </PrivacyProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
